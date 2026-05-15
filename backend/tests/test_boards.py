import os
import tempfile
import pytest
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient
import auth
import database
from main import app


@pytest.fixture
def temp_db(monkeypatch):
    temp_dir = tempfile.mkdtemp()
    temp_db_path = os.path.join(temp_dir, "test_kanban.db")
    monkeypatch.setattr("database.DB_PATH", temp_db_path)
    auth.tokens.clear()
    database.init_db()
    yield temp_db_path
    if os.path.exists(temp_db_path):
        os.remove(temp_db_path)


@pytest.fixture
def client(temp_db):
    return TestClient(app)


def _register(client, username):
    response = client.post(
        "/api/auth/register", json={"username": username, "password": "password123"}
    )
    return response.json()["token"]


@pytest.fixture
def token(client):
    return _register(client, "owner")


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_list_boards_requires_auth(client):
    assert client.get("/api/boards").status_code == 401


def test_new_user_has_one_board(client, token):
    boards = client.get("/api/boards", headers=auth_headers(token)).json()
    assert len(boards) == 1
    assert boards[0]["name"] == "My Board"


def test_create_board(client, token):
    response = client.post(
        "/api/boards", json={"name": "Sprint 1"}, headers=auth_headers(token)
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Sprint 1"

    boards = client.get("/api/boards", headers=auth_headers(token)).json()
    assert len(boards) == 2


def test_create_board_blank_name(client, token):
    response = client.post(
        "/api/boards", json={"name": "   "}, headers=auth_headers(token)
    )
    assert response.status_code == 400


def test_get_board_by_id(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Detail"}, headers=auth_headers(token)
    ).json()["id"]

    response = client.get(f"/api/boards/{board_id}", headers=auth_headers(token))
    assert response.status_code == 200
    data = response.json()
    assert "columns" in data and "cards" in data


def test_rename_board(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.patch(
        f"/api/boards/{board_id}", json={"name": "Renamed"}, headers=auth_headers(token)
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Renamed"


def test_delete_board(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Disposable"}, headers=auth_headers(token)
    ).json()["id"]

    response = client.delete(f"/api/boards/{board_id}", headers=auth_headers(token))
    assert response.status_code == 200
    boards = client.get("/api/boards", headers=auth_headers(token)).json()
    assert len(boards) == 1


def test_cannot_delete_only_board(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.delete(f"/api/boards/{board_id}", headers=auth_headers(token))
    assert response.status_code == 400


def test_board_isolation_between_users(client):
    token_a = _register(client, "alice")
    token_b = _register(client, "bob")

    board_a = client.get("/api/boards", headers=auth_headers(token_a)).json()[0]["id"]

    # Bob cannot read Alice's board.
    response = client.get(f"/api/boards/{board_a}", headers=auth_headers(token_b))
    assert response.status_code == 403

    # Bob cannot delete or rename it either.
    assert client.patch(
        f"/api/boards/{board_a}", json={"name": "hacked"}, headers=auth_headers(token_b)
    ).status_code == 403
    assert client.delete(
        f"/api/boards/{board_a}", headers=auth_headers(token_b)
    ).status_code == 403


def test_get_missing_board(client, token):
    response = client.get("/api/boards/999999", headers=auth_headers(token))
    assert response.status_code == 404


def test_card_lifecycle_on_board(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Cards"}, headers=auth_headers(token)
    ).json()["id"]

    # create
    data = client.post(
        f"/api/boards/{board_id}/cards",
        json={"columnId": "col-backlog", "title": "Task", "details": "Do it"},
        headers=auth_headers(token),
    ).json()
    card_id = next(iter(data["cards"]))
    assert data["cards"][card_id]["title"] == "Task"

    # update
    data = client.patch(
        f"/api/boards/{board_id}/cards/{card_id}",
        json={"title": "Updated"},
        headers=auth_headers(token),
    ).json()
    assert data["cards"][card_id]["title"] == "Updated"

    # move
    data = client.patch(
        f"/api/boards/{board_id}/cards/{card_id}/move",
        json={"targetColumnId": "col-done", "position": 0},
        headers=auth_headers(token),
    ).json()
    done = next(c for c in data["columns"] if c["id"] == "col-done")
    assert card_id in done["cardIds"]

    # delete
    data = client.delete(
        f"/api/boards/{board_id}/cards/{card_id}", headers=auth_headers(token)
    ).json()
    assert card_id not in data["cards"]


def test_update_column_on_board(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    data = client.patch(
        f"/api/boards/{board_id}/columns/col-backlog",
        json={"title": "My Backlog"},
        headers=auth_headers(token),
    ).json()
    assert data["columns"][0]["title"] == "My Backlog"


def test_create_card_with_metadata(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Meta"}, headers=auth_headers(token)
    ).json()["id"]

    data = client.post(
        f"/api/boards/{board_id}/cards",
        json={
            "columnId": "col-backlog",
            "title": "Task",
            "details": "Do it",
            "priority": "high",
            "assignee": "alice",
            "dueDate": "2026-06-01",
        },
        headers=auth_headers(token),
    ).json()
    card_id = next(iter(data["cards"]))
    card = data["cards"][card_id]
    assert card["priority"] == "high"
    assert card["assignee"] == "alice"
    assert card["dueDate"] == "2026-06-01"


def test_update_card_metadata(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "MetaUpdate"}, headers=auth_headers(token)
    ).json()["id"]
    data = client.post(
        f"/api/boards/{board_id}/cards",
        json={"columnId": "col-backlog", "title": "Task", "details": "D"},
        headers=auth_headers(token),
    ).json()
    card_id = next(iter(data["cards"]))

    data = client.patch(
        f"/api/boards/{board_id}/cards/{card_id}",
        json={"priority": "low", "assignee": "bob"},
        headers=auth_headers(token),
    ).json()
    assert data["cards"][card_id]["priority"] == "low"
    assert data["cards"][card_id]["assignee"] == "bob"
    # Untouched fields remain.
    assert data["cards"][card_id]["title"] == "Task"


def test_create_card_rejects_invalid_priority(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.post(
        f"/api/boards/{board_id}/cards",
        json={"columnId": "col-backlog", "title": "T", "details": "D", "priority": "urgent"},
        headers=auth_headers(token),
    )
    assert response.status_code == 422


def test_create_column(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    before = len(
        client.get(f"/api/boards/{board_id}", headers=auth_headers(token)).json()["columns"]
    )
    data = client.post(
        f"/api/boards/{board_id}/columns",
        json={"title": "QA"},
        headers=auth_headers(token),
    ).json()
    assert len(data["columns"]) == before + 1
    assert data["columns"][-1]["title"] == "QA"
    assert data["columns"][-1]["cardIds"] == []


def test_create_column_blank_title(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.post(
        f"/api/boards/{board_id}/columns",
        json={"title": "  "},
        headers=auth_headers(token),
    )
    assert response.status_code == 400


def test_delete_column_removes_its_cards(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Columns"}, headers=auth_headers(token)
    ).json()["id"]
    data = client.post(
        f"/api/boards/{board_id}/cards",
        json={"columnId": "col-backlog", "title": "Doomed", "details": "D"},
        headers=auth_headers(token),
    ).json()
    card_id = next(iter(data["cards"]))

    data = client.delete(
        f"/api/boards/{board_id}/columns/col-backlog", headers=auth_headers(token)
    ).json()
    assert all(c["id"] != "col-backlog" for c in data["columns"])
    assert card_id not in data["cards"]


def test_cannot_delete_last_column(client, token):
    board_id = client.post(
        "/api/boards", json={"name": "Solo"}, headers=auth_headers(token)
    ).json()["id"]
    # A new board ships with five columns; delete down to one.
    for column_id in ("col-backlog", "col-discovery", "col-progress", "col-review"):
        client.delete(
            f"/api/boards/{board_id}/columns/{column_id}", headers=auth_headers(token)
        )
    response = client.delete(
        f"/api/boards/{board_id}/columns/col-done", headers=auth_headers(token)
    )
    assert response.status_code == 400


def test_set_and_clear_wip_limit(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]

    data = client.patch(
        f"/api/boards/{board_id}/columns/col-progress/wip",
        json={"wipLimit": 3},
        headers=auth_headers(token),
    ).json()
    col = next(c for c in data["columns"] if c["id"] == "col-progress")
    assert col["wipLimit"] == 3

    data = client.patch(
        f"/api/boards/{board_id}/columns/col-progress/wip",
        json={"wipLimit": None},
        headers=auth_headers(token),
    ).json()
    col = next(c for c in data["columns"] if c["id"] == "col-progress")
    assert col.get("wipLimit") is None


def test_wip_limit_rejects_zero(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.patch(
        f"/api/boards/{board_id}/columns/col-progress/wip",
        json={"wipLimit": 0},
        headers=auth_headers(token),
    )
    assert response.status_code == 400


def test_wip_limit_unknown_column(client, token):
    board_id = client.get("/api/boards", headers=auth_headers(token)).json()[0]["id"]
    response = client.patch(
        f"/api/boards/{board_id}/columns/col-nope/wip",
        json={"wipLimit": 2},
        headers=auth_headers(token),
    )
    assert response.status_code == 404


def test_column_ops_require_ownership(client):
    token_a = _register(client, "colowner")
    token_b = _register(client, "colintruder")
    board_a = client.get("/api/boards", headers=auth_headers(token_a)).json()[0]["id"]

    assert client.post(
        f"/api/boards/{board_a}/columns",
        json={"title": "x"},
        headers=auth_headers(token_b),
    ).status_code == 403
    assert client.delete(
        f"/api/boards/{board_a}/columns/col-backlog", headers=auth_headers(token_b)
    ).status_code == 403


def test_cannot_modify_other_users_cards(client):
    token_a = _register(client, "alice2")
    token_b = _register(client, "bob2")
    board_a = client.get("/api/boards", headers=auth_headers(token_a)).json()[0]["id"]

    response = client.post(
        f"/api/boards/{board_a}/cards",
        json={"columnId": "col-backlog", "title": "x", "details": "y"},
        headers=auth_headers(token_b),
    )
    assert response.status_code == 403
