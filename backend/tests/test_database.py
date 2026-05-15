import os
import sqlite3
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


@pytest.fixture
def legacy_db_path(monkeypatch):
    """A database in the original single-board schema, before init_db runs."""
    temp_dir = tempfile.mkdtemp()
    path = os.path.join(temp_dir, "legacy_kanban.db")
    monkeypatch.setattr("database.DB_PATH", path)

    conn = sqlite3.connect(path)
    conn.executescript("""
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE boards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            board_data TEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        CREATE TABLE chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        INSERT INTO users (id, username, password_hash) VALUES (1, 'user', 'password');
        INSERT INTO boards (id, user_id, board_data) VALUES (1, 1, '{"columns": [], "cards": {}}');
        INSERT INTO chat_messages (user_id, role, content) VALUES (1, 'user', 'legacy hello');
    """)
    conn.commit()
    conn.close()

    yield path
    if os.path.exists(path):
        os.remove(path)


def test_init_db_creates_tables(temp_db):
    with database.get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {row[0] for row in cursor.fetchall()}
        assert "users" in tables
        assert "boards" in tables
        assert "chat_messages" in tables


def test_init_db_creates_default_user_with_hash(temp_db):
    user = database.get_user_by_username("user")
    assert user is not None
    assert user["username"] == "user"
    # Default password must be stored hashed, not in plaintext.
    assert "$" in user["password_hash"]
    assert user["password_hash"] != "password"


def test_create_user_and_lookup(temp_db):
    user_id = database.create_user("alice", "secret123")
    assert user_id is not None

    user = database.get_user_by_username("alice")
    assert user["id"] == user_id

    by_id = database.get_user_by_id(user_id)
    assert by_id["username"] == "alice"


def test_create_user_duplicate_returns_none(temp_db):
    assert database.create_user("bob", "secret123") is not None
    assert database.create_user("bob", "other123") is None


def test_create_and_list_boards(temp_db):
    user_id = database.create_user("carol", "secret123")
    b1 = database.create_board(user_id, "Roadmap")
    b2 = database.create_board(user_id, "Bugs")

    boards = database.list_boards(user_id)
    assert [b["id"] for b in boards] == [b1, b2]
    assert {b["name"] for b in boards} == {"Roadmap", "Bugs"}
    assert all(b["card_count"] == 0 for b in boards)


def test_boards_are_isolated_by_user(temp_db):
    u1 = database.create_user("u1", "secret123")
    u2 = database.create_user("u2", "secret123")
    database.create_board(u1, "U1 Board")

    assert len(database.list_boards(u1)) == 1
    assert len(database.list_boards(u2)) == 0


def test_get_board_returns_owner_and_data(temp_db):
    user_id = database.create_user("dave", "secret123")
    board_id = database.create_board(user_id, "Work", database.default_board_data())

    board = database.get_board(board_id)
    assert board["user_id"] == str(user_id)
    assert board["name"] == "Work"
    assert len(board["data"]["columns"]) == 5


def test_get_board_nonexistent(temp_db):
    assert database.get_board(99999) is None


def test_save_and_rename_board(temp_db):
    user_id = database.create_user("erin", "secret123")
    board_id = database.create_board(user_id, "Initial")

    new_data = {
        "columns": [{"id": "col-1", "title": "Test", "cardIds": ["card-1"]}],
        "cards": {"card-1": {"id": "card-1", "title": "Card", "details": "D"}},
    }
    database.save_board(board_id, new_data)
    database.rename_board(board_id, "Renamed")

    board = database.get_board(board_id)
    assert board["name"] == "Renamed"
    assert board["data"] == new_data


def test_delete_board_removes_chat(temp_db):
    user_id = database.create_user("frank", "secret123")
    board_id = database.create_board(user_id, "Temp")
    database.add_chat_message(board_id, "user", "hello")

    database.delete_board(board_id)
    assert database.get_board(board_id) is None
    assert database.get_chat_history(board_id) == []


def test_get_or_create_default_board(temp_db):
    user_id = database.create_user("grace", "secret123")
    board = database.get_or_create_default_board(user_id)
    assert board["name"] == "My Board"
    # Calling again returns the same board, not a new one.
    again = database.get_or_create_default_board(user_id)
    assert again["id"] == board["id"]
    assert len(database.list_boards(user_id)) == 1


def test_chat_messages_scoped_to_board(temp_db):
    user_id = database.create_user("heidi", "secret123")
    b1 = database.create_board(user_id, "B1")
    b2 = database.create_board(user_id, "B2")

    database.add_chat_message(b1, "user", "Hello")
    database.add_chat_message(b1, "assistant", "Hi there")
    database.add_chat_message(b2, "user", "Other board")

    msgs1 = database.get_chat_history(b1)
    assert [m["content"] for m in msgs1] == ["Hello", "Hi there"]
    msgs2 = database.get_chat_history(b2)
    assert [m["content"] for m in msgs2] == ["Other board"]


def _chat_message_columns() -> set[str]:
    with database.get_db() as conn:
        return {row[1] for row in conn.execute("PRAGMA table_info(chat_messages)")}


def test_migration_rebuilds_legacy_chat_messages(legacy_db_path):
    """A legacy DB (chat_messages.user_id NOT NULL) must migrate cleanly."""
    database.init_db()

    cols = _chat_message_columns()
    assert "board_id" in cols
    assert "user_id" not in cols

    # Legacy message was remapped onto the user's first board.
    history = database.get_chat_history(1)
    assert len(history) == 1
    assert history[0]["content"] == "legacy hello"

    # New board-scoped inserts succeed (this is the bug that was reported).
    database.add_chat_message(1, "assistant", "post-migration reply")
    history = database.get_chat_history(1)
    assert [m["content"] for m in history] == ["legacy hello", "post-migration reply"]


def test_migration_handles_partial_chat_messages(legacy_db_path):
    """A partially-migrated DB (both user_id and board_id present) is repaired."""
    # Simulate the broken intermediate state: board_id added, user_id kept.
    conn = sqlite3.connect(legacy_db_path)
    conn.execute("ALTER TABLE chat_messages ADD COLUMN board_id INTEGER")
    conn.execute("UPDATE chat_messages SET board_id = 1")
    conn.commit()
    conn.close()

    database.init_db()

    assert "user_id" not in _chat_message_columns()
    database.add_chat_message(1, "user", "works now")
    assert database.get_chat_history(1)[-1]["content"] == "works now"


def test_get_chat_history_limit(temp_db):
    user_id = database.create_user("ivan", "secret123")
    board_id = database.create_board(user_id, "B")
    for i in range(10):
        database.add_chat_message(board_id, "user", f"Message {i}")

    messages = database.get_chat_history(board_id, limit=5)
    assert len(messages) == 5
    assert messages[0]["content"] == "Message 0"
