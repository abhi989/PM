from pydantic import BaseModel
from typing import Optional, Literal

Priority = Literal["low", "medium", "high"]


class Card(BaseModel):
    id: str
    title: str
    details: str
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    dueDate: Optional[str] = None


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]
    wipLimit: Optional[int] = None


class BoardData(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]


class CreateCardRequest(BaseModel):
    columnId: str
    title: str
    details: str
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    dueDate: Optional[str] = None


class UpdateCardRequest(BaseModel):
    title: Optional[str] = None
    details: Optional[str] = None
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    dueDate: Optional[str] = None


class MoveCardRequest(BaseModel):
    targetColumnId: str
    position: int


class UpdateColumnRequest(BaseModel):
    title: str


class CreateColumnRequest(BaseModel):
    title: str


class SetWipLimitRequest(BaseModel):
    wipLimit: Optional[int] = None


class CardToAdd(BaseModel):
    columnId: str
    title: str
    details: str
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    dueDate: Optional[str] = None


class CardToUpdate(BaseModel):
    cardId: str
    title: Optional[str] = None
    details: Optional[str] = None
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    dueDate: Optional[str] = None


class CardToMove(BaseModel):
    cardId: str
    targetColumnId: str
    position: int


class ColumnToRename(BaseModel):
    columnId: str
    title: str


class BoardUpdates(BaseModel):
    cards_to_add: list[CardToAdd] = []
    cards_to_update: list[CardToUpdate] = []
    cards_to_delete: list[str] = []
    cards_to_move: list[CardToMove] = []
    columns_to_rename: list[ColumnToRename] = []


class AIResponse(BaseModel):
    message: str
    board_updates: Optional[BoardUpdates] = None


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    message: str
    board: BoardData


class RegisterRequest(BaseModel):
    username: str
    password: str


class BoardSummary(BaseModel):
    id: int
    name: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
    card_count: int


class CreateBoardRequest(BaseModel):
    name: str


class RenameBoardRequest(BaseModel):
    name: str
