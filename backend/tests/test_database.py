import os
import tempfile
import pytest
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import database


@pytest.fixture
def temp_db(monkeypatch):
    temp_dir = tempfile.mkdtemp()
    temp_db_path = os.path.join(temp_dir, "test_kanban.db")
    monkeypatch.setattr("database.DB_PATH", temp_db_path)
    database.init_db()
    yield temp_db_path
    if os.path.exists(temp_db_path):
        os.remove(temp_db_path)


def test_init_db_creates_tables(temp_db):
    with database.get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {row[0] for row in cursor.fetchall()}
        
        assert "users" in tables
        assert "boards" in tables
        assert "chat_messages" in tables


def test_init_db_creates_default_user(temp_db):
    with database.get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT username FROM users WHERE username = ?", ("user",))
        user = cursor.fetchone()
        
        assert user is not None
        assert user[0] == "user"


def test_get_board_nonexistent(temp_db):
    result = database.get_board("999")
    assert result is None


def test_save_and_get_board(temp_db):
    board_data = {
        "columns": [{"id": "col-1", "title": "Test", "cardIds": []}],
        "cards": {}
    }
    
    database.save_board("1", board_data)
    
    result = database.get_board("1")
    assert result == board_data


def test_update_existing_board(temp_db):
    board_data = {
        "columns": [{"id": "col-1", "title": "Test", "cardIds": []}],
        "cards": {}
    }
    
    database.save_board("1", board_data)
    
    updated_board = {
        "columns": [{"id": "col-1", "title": "Updated", "cardIds": ["card-1"]}],
        "cards": {"card-1": {"id": "card-1", "title": "Card", "details": "Details"}}
    }
    
    database.save_board("1", updated_board)
    
    result = database.get_board("1")
    assert result == updated_board
    assert result["columns"][0]["title"] == "Updated"


def test_add_and_get_chat_messages(temp_db):
    database.add_chat_message("1", "user", "Hello")
    database.add_chat_message("1", "assistant", "Hi there")
    
    messages = database.get_chat_history("1")
    
    assert len(messages) == 2
    assert messages[0]["role"] == "user"
    assert messages[0]["content"] == "Hello"
    assert messages[1]["role"] == "assistant"
    assert messages[1]["content"] == "Hi there"


def test_get_chat_history_limit(temp_db):
    for i in range(10):
        database.add_chat_message("1", "user", f"Message {i}")
    
    messages = database.get_chat_history("1", limit=5)
    
    assert len(messages) == 5
    assert messages[0]["content"] == "Message 0"
