import os
import tempfile
import pytest
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient
import database
from main import app


@pytest.fixture
def temp_db(monkeypatch):
    temp_dir = tempfile.mkdtemp()
    temp_db_path = os.path.join(temp_dir, "test_kanban.db")
    monkeypatch.setattr("database.DB_PATH", temp_db_path)
    database.init_db()
    yield temp_db_path
    if os.path.exists(temp_db_path):
        os.remove(temp_db_path)


@pytest.fixture
def client(temp_db):
    return TestClient(app)


@pytest.fixture
def auth_token(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"}
    )
    return response.json()["token"]


def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_login_success(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "token" in data
    assert data["user_id"] == "1"


def test_login_failure(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "wrong", "password": "wrong"}
    )
    assert response.status_code == 401


def test_get_board_unauthorized(client):
    response = client.get("/api/board")
    assert response.status_code == 401


def test_get_board_creates_default(client, auth_token):
    response = client.get(
        "/api/board",
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "columns" in data
    assert "cards" in data
    assert len(data["columns"]) == 5


def test_update_board(client, auth_token):
    board_data = {
        "columns": [{"id": "col-1", "title": "Test", "cardIds": []}],
        "cards": {}
    }
    
    response = client.put(
        "/api/board",
        json=board_data,
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    
    response = client.get(
        "/api/board",
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    data = response.json()
    assert len(data["columns"]) == 1
    assert data["columns"][0]["title"] == "Test"


def test_create_card(client, auth_token):
    client.put(
        "/api/board",
        json={"columns": [{"id": "col-backlog", "title": "Backlog", "cardIds": []}], "cards": {}},
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    response = client.post(
        "/api/cards",
        json={"columnId": "col-backlog", "title": "New Card", "details": "Details"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()

    assert len(data["cards"]) == 1
    card_id = list(data["cards"].keys())[0]
    assert data["cards"][card_id]["title"] == "New Card"
    assert card_id in data["columns"][0]["cardIds"]


def test_update_card(client, auth_token):
    client.get("/api/board", headers={"Authorization": f"Bearer {auth_token}"})
    
    response = client.post(
        "/api/cards",
        json={"columnId": "col-backlog", "title": "Card", "details": "Details"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    data = response.json()
    card_id = list(data["cards"].keys())[0]
    
    response = client.patch(
        f"/api/cards/{card_id}",
        json={"title": "Updated Title"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["cards"][card_id]["title"] == "Updated Title"


def test_delete_card(client, auth_token):
    client.get("/api/board", headers={"Authorization": f"Bearer {auth_token}"})
    
    response = client.post(
        "/api/cards",
        json={"columnId": "col-backlog", "title": "Card", "details": "Details"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    data = response.json()
    card_id = list(data["cards"].keys())[0]
    
    response = client.delete(
        f"/api/cards/{card_id}",
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert card_id not in data["cards"]
    assert card_id not in data["columns"][0]["cardIds"]


def test_move_card(client, auth_token):
    client.get("/api/board", headers={"Authorization": f"Bearer {auth_token}"})
    
    response = client.post(
        "/api/cards",
        json={"columnId": "col-backlog", "title": "Card", "details": "Details"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    data = response.json()
    card_id = list(data["cards"].keys())[0]
    
    response = client.patch(
        f"/api/cards/{card_id}/move",
        json={"targetColumnId": "col-done", "position": 0},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()
    
    assert card_id not in data["columns"][0]["cardIds"]
    assert card_id in data["columns"][4]["cardIds"]


def test_update_column(client, auth_token):
    client.get("/api/board", headers={"Authorization": f"Bearer {auth_token}"})
    
    response = client.patch(
        "/api/columns/col-backlog",
        json={"title": "My Backlog"},
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["columns"][0]["title"] == "My Backlog"


def test_unauthorized_requests(client):
    endpoints = [
        ("GET", "/api/board"),
        ("PUT", "/api/board"),
        ("POST", "/api/cards"),
        ("PATCH", "/api/cards/card-1"),
        ("DELETE", "/api/cards/card-1"),
        ("PATCH", "/api/cards/card-1/move"),
        ("PATCH", "/api/columns/col-1"),
    ]
    
    for method, url in endpoints:
        response = getattr(client, method.lower())(url)
        assert response.status_code == 401
