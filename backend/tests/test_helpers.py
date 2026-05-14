import os
import sys
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi import HTTPException
import main


def fresh_board():
    return {
        "columns": [
            {"id": "col-a", "title": "A", "cardIds": []},
            {"id": "col-b", "title": "B", "cardIds": []},
        ],
        "cards": {},
    }


def test_add_card_basic():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "Title", "Details")
    assert board["cards"][card_id] == {
        "id": card_id,
        "title": "Title",
        "details": "Details",
    }
    assert board["columns"][0]["cardIds"] == [card_id]


def test_add_card_with_metadata():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "T", "D", meta={
        "priority": "high",
        "assignee": "alice",
        "dueDate": "2026-06-01",
    })
    card = board["cards"][card_id]
    assert card["priority"] == "high"
    assert card["assignee"] == "alice"
    assert card["dueDate"] == "2026-06-01"


def test_add_card_omits_none_metadata():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "T", "D", meta={
        "priority": None,
        "assignee": None,
        "dueDate": None,
    })
    assert set(board["cards"][card_id].keys()) == {"id", "title", "details"}


def test_add_card_unknown_column_raises():
    board = fresh_board()
    with pytest.raises(HTTPException) as exc:
        main._add_card(board, "col-missing", "T", "D")
    assert exc.value.status_code == 404


def test_delete_card_removes_from_column():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "T", "D")
    main._delete_card(board, card_id)
    assert card_id not in board["cards"]
    assert board["columns"][0]["cardIds"] == []


def test_move_card_between_columns():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "T", "D")
    main._move_card(board, card_id, "col-b", 0)
    assert board["columns"][0]["cardIds"] == []
    assert board["columns"][1]["cardIds"] == [card_id]


def test_move_card_clamps_position():
    board = fresh_board()
    c1 = main._add_card(board, "col-b", "one", "D")
    c2 = main._add_card(board, "col-a", "two", "D")
    main._move_card(board, c2, "col-b", 99)
    assert board["columns"][1]["cardIds"] == [c1, c2]


def test_move_card_unknown_target_raises():
    board = fresh_board()
    card_id = main._add_card(board, "col-a", "T", "D")
    with pytest.raises(HTTPException) as exc:
        main._move_card(board, card_id, "col-missing", 0)
    assert exc.value.status_code == 404
