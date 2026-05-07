from pydantic import BaseModel
from typing import Optional


class Card(BaseModel):
    id: str
    title: str
    details: str


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class BoardData(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]


class CreateCardRequest(BaseModel):
    columnId: str
    title: str
    details: str


class UpdateCardRequest(BaseModel):
    title: Optional[str] = None
    details: Optional[str] = None


class MoveCardRequest(BaseModel):
    targetColumnId: str
    position: int


class UpdateColumnRequest(BaseModel):
    title: str
