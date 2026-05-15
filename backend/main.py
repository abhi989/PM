from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional
import logging
import os
import json
import secrets
import auth
import database
import ai_client
import prompts
from models import (
    BoardData, CreateCardRequest, UpdateCardRequest, MoveCardRequest,
    UpdateColumnRequest, CreateColumnRequest, SetWipLimitRequest,
    ChatRequest, ChatResponse, AIResponse,
    RegisterRequest, BoardSummary, CreateBoardRequest, RenameBoardRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    database.init_db()
    yield


app = FastAPI(title="Kanban PM API", lifespan=lifespan)


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user_id: str
    username: str


def get_current_user(authorization: Optional[str] = Header(None)) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Not authenticated")

    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authentication scheme")

    token = authorization.replace("Bearer ", "")
    user_id = auth.get_user_from_token(token)

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    return user_id


def _owned_board(board_id: str, user_id: str) -> dict:
    """Fetch a board, enforcing existence and ownership."""
    board = database.get_board(board_id)
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if board["user_id"] != str(user_id):
        raise HTTPException(status_code=403, detail="Not authorized for this board")
    return board


# --- Board mutation helpers (shared by REST + AI chat) ---

_CARD_META_FIELDS = ("priority", "assignee", "dueDate")


def _add_card(board_data: dict, column_id: str, title: str, details: str,
              meta: Optional[dict] = None) -> str:
    card_id = f"card-{secrets.token_hex(4)}"
    card = {"id": card_id, "title": title, "details": details}
    for field in _CARD_META_FIELDS:
        value = (meta or {}).get(field)
        if value is not None:
            card[field] = value
    board_data["cards"][card_id] = card
    for column in board_data["columns"]:
        if column["id"] == column_id:
            column["cardIds"].append(card_id)
            return card_id
    raise HTTPException(status_code=404, detail="Column not found")


def _delete_card(board_data: dict, card_id: str) -> None:
    del board_data["cards"][card_id]
    for column in board_data["columns"]:
        if card_id in column["cardIds"]:
            column["cardIds"].remove(card_id)


def _move_card(board_data: dict, card_id: str, target_column_id: str, position: int) -> None:
    for column in board_data["columns"]:
        if card_id in column["cardIds"]:
            column["cardIds"].remove(card_id)
            break
    for column in board_data["columns"]:
        if column["id"] == target_column_id:
            pos = min(position, len(column["cardIds"]))
            column["cardIds"].insert(pos, card_id)
            return
    raise HTTPException(status_code=404, detail="Target column not found")


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "kanban-pm"}


# --- Auth ---

@app.post("/api/auth/register", response_model=LoginResponse)
def register(request: RegisterRequest):
    username = request.username.strip()
    if len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if len(request.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    user_id = database.create_user(username, request.password)
    if user_id is None:
        raise HTTPException(status_code=409, detail="Username already taken")

    database.create_board(user_id, "My Board", database.default_board_data())
    token = auth.create_session(user_id)
    return LoginResponse(token=token, user_id=str(user_id), username=username)


@app.post("/api/auth/login", response_model=LoginResponse)
def login(request: LoginRequest):
    user = database.get_user_by_username(request.username)
    if not user or not auth.verify_password(request.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    token = auth.create_session(user["id"])
    return LoginResponse(token=token, user_id=str(user["id"]), username=user["username"])


@app.post("/api/auth/logout")
def logout(user_id: str = Depends(get_current_user), authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.replace("Bearer ", "")
        auth.invalidate_session(token)
    return {"message": "Logged out successfully"}


@app.get("/api/auth/me")
def me(user_id: str = Depends(get_current_user)):
    user = database.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


# --- Boards ---

@app.get("/api/boards", response_model=list[BoardSummary])
def list_boards(user_id: str = Depends(get_current_user)):
    boards = database.list_boards(user_id)
    if not boards:
        # Ensure every user always has at least one board.
        database.get_or_create_default_board(user_id)
        boards = database.list_boards(user_id)
    return boards


@app.post("/api/boards", response_model=BoardSummary)
def create_board(request: CreateBoardRequest, user_id: str = Depends(get_current_user)):
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Board name is required")
    board_id = database.create_board(user_id, name, database.empty_board_data())
    for board in database.list_boards(user_id):
        if board["id"] == board_id:
            return board
    raise HTTPException(status_code=500, detail="Board creation failed")


@app.get("/api/boards/{board_id}", response_model=BoardData)
def get_board_by_id(board_id: int, user_id: str = Depends(get_current_user)):
    return _owned_board(board_id, user_id)["data"]


@app.put("/api/boards/{board_id}", response_model=BoardData)
def update_board_by_id(board_id: int, board: BoardData, user_id: str = Depends(get_current_user)):
    _owned_board(board_id, user_id)
    board_dict = board.model_dump()
    database.save_board(board_id, board_dict)
    return board_dict


@app.patch("/api/boards/{board_id}", response_model=BoardSummary)
def rename_board(board_id: int, request: RenameBoardRequest, user_id: str = Depends(get_current_user)):
    _owned_board(board_id, user_id)
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Board name is required")
    database.rename_board(board_id, name)
    for board in database.list_boards(user_id):
        if board["id"] == board_id:
            return board
    raise HTTPException(status_code=404, detail="Board not found")


@app.delete("/api/boards/{board_id}")
def delete_board(board_id: int, user_id: str = Depends(get_current_user)):
    _owned_board(board_id, user_id)
    if len(database.list_boards(user_id)) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete your only board")
    database.delete_board(board_id)
    return {"message": "Board deleted"}


# --- Board-scoped cards & columns ---

@app.post("/api/boards/{board_id}/cards", response_model=BoardData)
def create_card_on_board(board_id: int, request: CreateCardRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    _add_card(data, request.columnId, request.title, request.details, meta={
        "priority": request.priority,
        "assignee": request.assignee,
        "dueDate": request.dueDate,
    })
    database.save_board(board_id, data)
    return data


@app.patch("/api/boards/{board_id}/cards/{card_id}", response_model=BoardData)
def update_card_on_board(board_id: int, card_id: str, request: UpdateCardRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    if card_id not in data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    if request.title is not None:
        data["cards"][card_id]["title"] = request.title
    if request.details is not None:
        data["cards"][card_id]["details"] = request.details
    for field in _CARD_META_FIELDS:
        value = getattr(request, field)
        if value is not None:
            data["cards"][card_id][field] = value
    database.save_board(board_id, data)
    return data


@app.delete("/api/boards/{board_id}/cards/{card_id}", response_model=BoardData)
def delete_card_on_board(board_id: int, card_id: str, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    if card_id not in data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    _delete_card(data, card_id)
    database.save_board(board_id, data)
    return data


@app.patch("/api/boards/{board_id}/cards/{card_id}/move", response_model=BoardData)
def move_card_on_board(board_id: int, card_id: str, request: MoveCardRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    if card_id not in data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    _move_card(data, card_id, request.targetColumnId, request.position)
    database.save_board(board_id, data)
    return data


@app.patch("/api/boards/{board_id}/columns/{column_id}", response_model=BoardData)
def update_column_on_board(board_id: int, column_id: str, request: UpdateColumnRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    for column in data["columns"]:
        if column["id"] == column_id:
            column["title"] = request.title
            break
    else:
        raise HTTPException(status_code=404, detail="Column not found")
    database.save_board(board_id, data)
    return data


@app.post("/api/boards/{board_id}/columns", response_model=BoardData)
def create_column_on_board(board_id: int, request: CreateColumnRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    title = request.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Column title is required")
    data = board["data"]
    column_id = f"col-{secrets.token_hex(4)}"
    data["columns"].append({"id": column_id, "title": title, "cardIds": []})
    database.save_board(board_id, data)
    return data


@app.patch("/api/boards/{board_id}/columns/{column_id}/wip", response_model=BoardData)
def set_column_wip_limit(board_id: int, column_id: str, request: SetWipLimitRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    if request.wipLimit is not None and request.wipLimit < 1:
        raise HTTPException(status_code=400, detail="WIP limit must be at least 1")
    for column in data["columns"]:
        if column["id"] == column_id:
            if request.wipLimit is None:
                column.pop("wipLimit", None)
            else:
                column["wipLimit"] = request.wipLimit
            break
    else:
        raise HTTPException(status_code=404, detail="Column not found")
    database.save_board(board_id, data)
    return data


@app.delete("/api/boards/{board_id}/columns/{column_id}", response_model=BoardData)
def delete_column_on_board(board_id: int, column_id: str, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    data = board["data"]
    column = next((c for c in data["columns"] if c["id"] == column_id), None)
    if column is None:
        raise HTTPException(status_code=404, detail="Column not found")
    if len(data["columns"]) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the only column")
    for card_id in column["cardIds"]:
        data["cards"].pop(card_id, None)
    data["columns"] = [c for c in data["columns"] if c["id"] != column_id]
    database.save_board(board_id, data)
    return data


# --- AI chat (board-scoped) ---

async def _run_chat(board_id: int, board_data: dict, message: str) -> ChatResponse:
    chat_history = database.get_chat_history(board_id, limit=20)
    conversation_history = [
        {"role": msg["role"], "content": msg["content"]} for msg in chat_history
    ]

    board_json = json.dumps(board_data, indent=2)
    prompt = f"""Current board state:
{board_json}

User request: {message}

Please respond with a JSON object containing 'message' and optionally 'board_updates'."""

    try:
        ai_response_data = await ai_client.get_json_completion(
            prompt=prompt,
            system_prompt=prompts.SYSTEM_PROMPT,
            conversation_history=conversation_history,
        )
        ai_response = AIResponse(**ai_response_data)

        database.add_chat_message(board_id, "user", message)
        database.add_chat_message(board_id, "assistant", ai_response.message)

        if ai_response.board_updates:
            updates = ai_response.board_updates

            for card_to_add in updates.cards_to_add:
                try:
                    _add_card(board_data, card_to_add.columnId, card_to_add.title,
                              card_to_add.details, meta={
                                  "priority": card_to_add.priority,
                                  "assignee": card_to_add.assignee,
                                  "dueDate": card_to_add.dueDate,
                              })
                except HTTPException:
                    pass

            for card_to_update in updates.cards_to_update:
                if card_to_update.cardId in board_data["cards"]:
                    target = board_data["cards"][card_to_update.cardId]
                    if card_to_update.title is not None:
                        target["title"] = card_to_update.title
                    if card_to_update.details is not None:
                        target["details"] = card_to_update.details
                    for field in _CARD_META_FIELDS:
                        value = getattr(card_to_update, field)
                        if value is not None:
                            target[field] = value

            for card_id in updates.cards_to_delete:
                if card_id in board_data["cards"]:
                    _delete_card(board_data, card_id)

            for card_to_move in updates.cards_to_move:
                if card_to_move.cardId in board_data["cards"]:
                    try:
                        _move_card(board_data, card_to_move.cardId,
                                   card_to_move.targetColumnId, card_to_move.position)
                    except HTTPException:
                        pass

            for column_to_rename in updates.columns_to_rename:
                for column in board_data["columns"]:
                    if column["id"] == column_to_rename.columnId:
                        column["title"] = column_to_rename.title
                        break

            database.save_board(board_id, board_data)

        return ChatResponse(message=ai_response.message, board=BoardData(**board_data))

    except ai_client.AIClientError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat processing failed: {str(e)}")


@app.post("/api/boards/{board_id}/chat", response_model=ChatResponse)
async def chat_on_board(board_id: int, request: ChatRequest, user_id: str = Depends(get_current_user)):
    board = _owned_board(board_id, user_id)
    return await _run_chat(board_id, board["data"], request.message)


# --- AI test ---

class AITestRequest(BaseModel):
    prompt: str


class AITestResponse(BaseModel):
    prompt: str
    response: str
    model: str


@app.post("/api/ai/test", response_model=AITestResponse)
async def test_ai(request: AITestRequest, user_id: str = Depends(get_current_user)):
    try:
        ai_response = await ai_client.get_completion(request.prompt)
        return AITestResponse(prompt=request.prompt, response=ai_response, model=ai_client.MODEL)
    except ai_client.AIClientError as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Legacy single-board routes (operate on the user's default board) ---

@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return await _run_chat(board["id"], board["data"], request.message)


@app.get("/api/board", response_model=BoardData)
def get_board(user_id: str = Depends(get_current_user)):
    return database.get_or_create_default_board(user_id)["data"]


@app.put("/api/board", response_model=BoardData)
def update_board(board: BoardData, user_id: str = Depends(get_current_user)):
    default = database.get_or_create_default_board(user_id)
    board_dict = board.model_dump()
    database.save_board(default["id"], board_dict)
    return board_dict


@app.post("/api/cards", response_model=BoardData)
def create_card(request: CreateCardRequest, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return create_card_on_board(board["id"], request, user_id)


@app.patch("/api/cards/{card_id}", response_model=BoardData)
def update_card(card_id: str, request: UpdateCardRequest, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return update_card_on_board(board["id"], card_id, request, user_id)


@app.delete("/api/cards/{card_id}", response_model=BoardData)
def delete_card(card_id: str, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return delete_card_on_board(board["id"], card_id, user_id)


@app.patch("/api/cards/{card_id}/move", response_model=BoardData)
def move_card(card_id: str, request: MoveCardRequest, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return move_card_on_board(board["id"], card_id, request, user_id)


@app.patch("/api/columns/{column_id}", response_model=BoardData)
def update_column(column_id: str, request: UpdateColumnRequest, user_id: str = Depends(get_current_user)):
    board = database.get_or_create_default_board(user_id)
    return update_column_on_board(board["id"], column_id, request, user_id)


static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
