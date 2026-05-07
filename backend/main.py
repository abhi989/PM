from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
import os
import json
import secrets
import auth
import database
import ai_client
import prompts
from models import (
    BoardData, CreateCardRequest, UpdateCardRequest, MoveCardRequest, 
    UpdateColumnRequest, Card, ChatRequest, ChatResponse, AIResponse
)

app = FastAPI(title="Kanban PM API")

@app.on_event("startup")
def startup_event():
    database.init_db()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user_id: str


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


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "kanban-pm"}

@app.get("/api/hello")
def hello():
    return {"message": "Hello from FastAPI!", "version": "0.1.0"}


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
        return AITestResponse(
            prompt=request.prompt,
            response=ai_response,
            model=ai_client.MODEL
        )
    except ai_client.AIClientError as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    chat_history = database.get_chat_history(user_id, limit=20)
    
    conversation_history = [
        {"role": msg["role"], "content": msg["content"]} 
        for msg in chat_history
    ]
    
    board_json = json.dumps(board_data, indent=2)
    prompt = f"""Current board state:
{board_json}

User request: {request.message}

Please respond with a JSON object containing 'message' and optionally 'board_updates'."""
    
    try:
        ai_response_data = await ai_client.get_json_completion(
            prompt=prompt,
            system_prompt=prompts.SYSTEM_PROMPT,
            conversation_history=conversation_history
        )
        
        ai_response = AIResponse(**ai_response_data)
        
        database.add_chat_message(user_id, "user", request.message)
        database.add_chat_message(user_id, "assistant", ai_response.message)
        
        if ai_response.board_updates:
            updates = ai_response.board_updates
            
            for card_to_add in updates.cards_to_add:
                card_id = f"card-{secrets.token_hex(4)}"
                board_data["cards"][card_id] = {
                    "id": card_id,
                    "title": card_to_add.title,
                    "details": card_to_add.details
                }
                for column in board_data["columns"]:
                    if column["id"] == card_to_add.columnId:
                        column["cardIds"].append(card_id)
                        break
            
            for card_to_update in updates.cards_to_update:
                if card_to_update.cardId in board_data["cards"]:
                    if card_to_update.title is not None:
                        board_data["cards"][card_to_update.cardId]["title"] = card_to_update.title
                    if card_to_update.details is not None:
                        board_data["cards"][card_to_update.cardId]["details"] = card_to_update.details
            
            for card_id in updates.cards_to_delete:
                if card_id in board_data["cards"]:
                    del board_data["cards"][card_id]
                    for column in board_data["columns"]:
                        if card_id in column["cardIds"]:
                            column["cardIds"].remove(card_id)
            
            for card_to_move in updates.cards_to_move:
                card_id = card_to_move.cardId
                if card_id in board_data["cards"]:
                    for column in board_data["columns"]:
                        if card_id in column["cardIds"]:
                            column["cardIds"].remove(card_id)
                            break
                    
                    for column in board_data["columns"]:
                        if column["id"] == card_to_move.targetColumnId:
                            position = min(card_to_move.position, len(column["cardIds"]))
                            column["cardIds"].insert(position, card_id)
                            break
            
            for column_to_rename in updates.columns_to_rename:
                for column in board_data["columns"]:
                    if column["id"] == column_to_rename.columnId:
                        column["title"] = column_to_rename.title
                        break
            
            database.save_board(user_id, board_data)
        
        return ChatResponse(
            message=ai_response.message,
            board=BoardData(**board_data)
        )
        
    except ai_client.AIClientError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat processing failed: {str(e)}")


@app.post("/api/auth/login", response_model=LoginResponse)
def login(request: LoginRequest):
    if not auth.validate_credentials(request.username, request.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    
    token = auth.create_session(request.username)
    return LoginResponse(token=token, user_id="1")

@app.post("/api/auth/logout")
def logout(user_id: str = Depends(get_current_user), authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.replace("Bearer ", "")
        auth.invalidate_session(token)
    return {"message": "Logged out successfully"}

@app.get("/api/auth/me")
def get_current_user_info(user_id: str = Depends(get_current_user)):
    return {"user_id": user_id, "username": "user"}


@app.get("/api/board", response_model=BoardData)
def get_board(user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        default_board = {
            "columns": [
                {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]},
                {"id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"]},
                {"id": "col-progress", "title": "In Progress", "cardIds": ["card-4", "card-5"]},
                {"id": "col-review", "title": "Review", "cardIds": ["card-6"]},
                {"id": "col-done", "title": "Done", "cardIds": ["card-7", "card-8"]},
            ],
            "cards": {
                "card-1": {
                    "id": "card-1",
                    "title": "Align roadmap themes",
                    "details": "Draft quarterly themes with impact statements and metrics.",
                },
                "card-2": {
                    "id": "card-2",
                    "title": "Gather customer signals",
                    "details": "Review support tags, sales notes, and churn feedback.",
                },
                "card-3": {
                    "id": "card-3",
                    "title": "Prototype analytics view",
                    "details": "Sketch initial dashboard layout and key drill-downs.",
                },
                "card-4": {
                    "id": "card-4",
                    "title": "Refine status language",
                    "details": "Standardize column labels and tone across the board.",
                },
                "card-5": {
                    "id": "card-5",
                    "title": "Design card layout",
                    "details": "Add hierarchy and spacing for scanning dense lists.",
                },
                "card-6": {
                    "id": "card-6",
                    "title": "QA micro-interactions",
                    "details": "Verify hover, focus, and loading states.",
                },
                "card-7": {
                    "id": "card-7",
                    "title": "Ship marketing page",
                    "details": "Final copy approved and asset pack delivered.",
                },
                "card-8": {
                    "id": "card-8",
                    "title": "Close onboarding sprint",
                    "details": "Document release notes and share internally.",
                },
            }
        }
        database.save_board(user_id, default_board)
        return default_board
    return board_data


@app.put("/api/board", response_model=BoardData)
def update_board(board: BoardData, user_id: str = Depends(get_current_user)):
    board_dict = board.model_dump()
    database.save_board(user_id, board_dict)
    return board


@app.post("/api/cards", response_model=BoardData)
def create_card(request: CreateCardRequest, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    import secrets
    card_id = f"card-{secrets.token_hex(4)}"
    
    board_data["cards"][card_id] = {
        "id": card_id,
        "title": request.title,
        "details": request.details
    }
    
    for column in board_data["columns"]:
        if column["id"] == request.columnId:
            column["cardIds"].append(card_id)
            break
    else:
        raise HTTPException(status_code=404, detail="Column not found")
    
    database.save_board(user_id, board_data)
    return board_data


@app.patch("/api/cards/{card_id}", response_model=BoardData)
def update_card(card_id: str, request: UpdateCardRequest, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    if card_id not in board_data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    
    if request.title is not None:
        board_data["cards"][card_id]["title"] = request.title
    if request.details is not None:
        board_data["cards"][card_id]["details"] = request.details
    
    database.save_board(user_id, board_data)
    return board_data


@app.delete("/api/cards/{card_id}", response_model=BoardData)
def delete_card(card_id: str, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    if card_id not in board_data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    
    del board_data["cards"][card_id]
    
    for column in board_data["columns"]:
        if card_id in column["cardIds"]:
            column["cardIds"].remove(card_id)
    
    database.save_board(user_id, board_data)
    return board_data


@app.patch("/api/cards/{card_id}/move", response_model=BoardData)
def move_card(card_id: str, request: MoveCardRequest, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    if card_id not in board_data["cards"]:
        raise HTTPException(status_code=404, detail="Card not found")
    
    source_column = None
    for column in board_data["columns"]:
        if card_id in column["cardIds"]:
            source_column = column
            column["cardIds"].remove(card_id)
            break
    
    target_column = None
    for column in board_data["columns"]:
        if column["id"] == request.targetColumnId:
            target_column = column
            break
    
    if not target_column:
        raise HTTPException(status_code=404, detail="Target column not found")
    
    position = min(request.position, len(target_column["cardIds"]))
    target_column["cardIds"].insert(position, card_id)
    
    database.save_board(user_id, board_data)
    return board_data


@app.patch("/api/columns/{column_id}", response_model=BoardData)
def update_column(column_id: str, request: UpdateColumnRequest, user_id: str = Depends(get_current_user)):
    board_data = database.get_board(user_id)
    if not board_data:
        raise HTTPException(status_code=404, detail="Board not found")
    
    for column in board_data["columns"]:
        if column["id"] == column_id:
            column["title"] = request.title
            break
    else:
        raise HTTPException(status_code=404, detail="Column not found")
    
    database.save_board(user_id, board_data)
    return board_data


static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
