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


# --- auth module ---

def test_hash_password_is_salted():
    h1 = auth.hash_password("secret")
    h2 = auth.hash_password("secret")
    assert h1 != h2  # different salts
    assert "$" in h1


def test_verify_password():
    h = auth.hash_password("correct horse")
    assert auth.verify_password("correct horse", h)
    assert not auth.verify_password("wrong", h)
    assert not auth.verify_password("anything", "not-a-valid-hash")


def test_session_lifecycle():
    token = auth.create_session("42")
    assert auth.get_user_from_token(token) == "42"
    auth.invalidate_session(token)
    assert auth.get_user_from_token(token) is None


# --- register endpoint ---

def test_register_success(client):
    response = client.post(
        "/api/auth/register",
        json={"username": "newuser", "password": "password123"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "token" in data
    assert data["username"] == "newuser"


def test_register_duplicate_username(client):
    client.post("/api/auth/register", json={"username": "dupe", "password": "password123"})
    response = client.post(
        "/api/auth/register", json={"username": "dupe", "password": "password123"}
    )
    assert response.status_code == 409


def test_register_short_username(client):
    response = client.post(
        "/api/auth/register", json={"username": "ab", "password": "password123"}
    )
    assert response.status_code == 400


def test_register_short_password(client):
    response = client.post(
        "/api/auth/register", json={"username": "validname", "password": "short"}
    )
    assert response.status_code == 400


def test_register_creates_default_board(client):
    response = client.post(
        "/api/auth/register", json={"username": "boarded", "password": "password123"}
    )
    token = response.json()["token"]
    boards = client.get("/api/boards", headers={"Authorization": f"Bearer {token}"})
    assert boards.status_code == 200
    assert len(boards.json()) == 1


# --- login endpoint ---

def test_login_default_user(client):
    response = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200
    assert response.json()["username"] == "user"


def test_login_registered_user(client):
    client.post("/api/auth/register", json={"username": "loginme", "password": "password123"})
    response = client.post(
        "/api/auth/login", json={"username": "loginme", "password": "password123"}
    )
    assert response.status_code == 200


def test_login_wrong_password(client):
    client.post("/api/auth/register", json={"username": "secured", "password": "password123"})
    response = client.post(
        "/api/auth/login", json={"username": "secured", "password": "wrongpass"}
    )
    assert response.status_code == 401


def test_login_unknown_user(client):
    response = client.post(
        "/api/auth/login", json={"username": "ghost", "password": "password123"}
    )
    assert response.status_code == 401


def test_logout_invalidates_token(client):
    token = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    ).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/api/boards", headers=headers).status_code == 200
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/boards", headers=headers).status_code == 401


def test_me_endpoint(client):
    token = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    ).json()["token"]
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["username"] == "user"
