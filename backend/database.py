import sqlite3
import json
import os
from typing import Optional
from contextlib import contextmanager

import auth

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "kanban.db")


@contextmanager
def get_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    # FastAPI runs sync endpoints in a threadpool, so several requests can hit
    # SQLite at once. WAL + a busy timeout let writers queue instead of failing
    # with "database is locked".
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA busy_timeout = 10000")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def default_board_data() -> dict:
    return {
        "columns": [
            {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]},
            {"id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"]},
            {"id": "col-progress", "title": "In Progress", "cardIds": ["card-4", "card-5"]},
            {"id": "col-review", "title": "Review", "cardIds": ["card-6"]},
            {"id": "col-done", "title": "Done", "cardIds": ["card-7", "card-8"]},
        ],
        "cards": {
            "card-1": {"id": "card-1", "title": "Align roadmap themes",
                       "details": "Draft quarterly themes with impact statements and metrics."},
            "card-2": {"id": "card-2", "title": "Gather customer signals",
                       "details": "Review support tags, sales notes, and churn feedback."},
            "card-3": {"id": "card-3", "title": "Prototype analytics view",
                       "details": "Sketch initial dashboard layout and key drill-downs."},
            "card-4": {"id": "card-4", "title": "Refine status language",
                       "details": "Standardize column labels and tone across the board."},
            "card-5": {"id": "card-5", "title": "Design card layout",
                       "details": "Add hierarchy and spacing for scanning dense lists."},
            "card-6": {"id": "card-6", "title": "QA micro-interactions",
                       "details": "Verify hover, focus, and loading states."},
            "card-7": {"id": "card-7", "title": "Ship marketing page",
                       "details": "Final copy approved and asset pack delivered."},
            "card-8": {"id": "card-8", "title": "Close onboarding sprint",
                       "details": "Document release notes and share internally."},
        },
    }


def empty_board_data() -> dict:
    """A new board: the same columns as the default board, but with no cards."""
    return {
        "columns": [
            {"id": "col-backlog", "title": "Backlog", "cardIds": []},
            {"id": "col-discovery", "title": "Discovery", "cardIds": []},
            {"id": "col-progress", "title": "In Progress", "cardIds": []},
            {"id": "col-review", "title": "Review", "cardIds": []},
            {"id": "col-done", "title": "Done", "cardIds": []},
        ],
        "cards": {},
    }


def _column_names(conn, table: str) -> set[str]:
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}


def init_db():
    with get_db() as conn:
        cursor = conn.cursor()

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS boards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL DEFAULT 'My Board',
                board_data TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                board_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (board_id) REFERENCES boards(id)
            )
        """)

        # --- Migrations for databases created by earlier versions ---
        board_cols = _column_names(conn, "boards")
        if "name" not in board_cols:
            cursor.execute(
                "ALTER TABLE boards ADD COLUMN name TEXT NOT NULL DEFAULT 'My Board'"
            )
        if "created_at" not in board_cols:
            cursor.execute("ALTER TABLE boards ADD COLUMN created_at TIMESTAMP")

        # chat_messages: legacy databases scoped chat to a NOT NULL user_id
        # column. A partial earlier migration could add board_id but cannot
        # drop user_id (it is named in a foreign key), so board-scoped inserts
        # fail the old NOT NULL constraint. Rebuild the table cleanly whenever
        # the legacy user_id column is still present.
        chat_cols = _column_names(conn, "chat_messages")
        if "user_id" in chat_cols:
            if "board_id" not in chat_cols:
                cursor.execute("ALTER TABLE chat_messages ADD COLUMN board_id INTEGER")
                cursor.execute("""
                    UPDATE chat_messages
                    SET board_id = (
                        SELECT id FROM boards
                        WHERE boards.user_id = chat_messages.user_id
                        ORDER BY id LIMIT 1
                    )
                """)
            cursor.execute("""
                CREATE TABLE chat_messages_new (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    board_id INTEGER NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (board_id) REFERENCES boards(id)
                )
            """)
            cursor.execute("""
                INSERT INTO chat_messages_new (id, board_id, role, content, timestamp)
                SELECT id, board_id, role, content, timestamp
                FROM chat_messages
                WHERE board_id IS NOT NULL
            """)
            cursor.execute("DROP TABLE chat_messages")
            cursor.execute("ALTER TABLE chat_messages_new RENAME TO chat_messages")

        # Seed a default user for local/dev use.
        cursor.execute("SELECT id, password_hash FROM users WHERE username = ?", ("user",))
        row = cursor.fetchone()
        if row is None:
            cursor.execute(
                "INSERT INTO users (username, password_hash) VALUES (?, ?)",
                ("user", auth.hash_password("password")),
            )
        elif "$" not in (row["password_hash"] or ""):
            # Upgrade legacy plaintext password to a hash.
            cursor.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (auth.hash_password("password"), row["id"]),
            )


# --- Users ---

def create_user(username: str, password: str) -> Optional[int]:
    with get_db() as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(
                "INSERT INTO users (username, password_hash) VALUES (?, ?)",
                (username, auth.hash_password(password)),
            )
        except sqlite3.IntegrityError:
            return None
        return cursor.lastrowid


def get_user_by_username(username: str) -> Optional[dict]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, password_hash FROM users WHERE username = ?",
            (username,),
        ).fetchone()
        return dict(row) if row else None


def get_user_by_id(user_id: str) -> Optional[dict]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(row) if row else None


# --- Boards ---

def create_board(user_id: str, name: str, board_data: Optional[dict] = None) -> int:
    if board_data is None:
        board_data = empty_board_data()
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO boards (user_id, name, board_data) VALUES (?, ?, ?)",
            (user_id, name, json.dumps(board_data)),
        )
        return cursor.lastrowid


def list_boards(user_id: str) -> list[dict]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, name, created_at, updated_at, board_data "
            "FROM boards WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()
        boards = []
        for row in rows:
            data = json.loads(row["board_data"])
            boards.append({
                "id": row["id"],
                "name": row["name"],
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
                "card_count": len(data.get("cards", {})),
            })
        return boards


def get_board(board_id: str) -> Optional[dict]:
    """Return board metadata + data, or None if not found."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, user_id, name, board_data, created_at, updated_at "
            "FROM boards WHERE id = ?",
            (board_id,),
        ).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "user_id": str(row["user_id"]),
            "name": row["name"],
            "data": json.loads(row["board_data"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }


def save_board(board_id: str, board_data: dict) -> None:
    with get_db() as conn:
        conn.execute(
            "UPDATE boards SET board_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (json.dumps(board_data), board_id),
        )


def rename_board(board_id: str, name: str) -> None:
    with get_db() as conn:
        conn.execute(
            "UPDATE boards SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (name, board_id),
        )


def delete_board(board_id: str) -> None:
    with get_db() as conn:
        conn.execute("DELETE FROM chat_messages WHERE board_id = ?", (board_id,))
        conn.execute("DELETE FROM boards WHERE id = ?", (board_id,))


def get_or_create_default_board(user_id: str) -> dict:
    """Return the user's first board, creating a seeded one if none exist."""
    boards = list_boards(user_id)
    if boards:
        return get_board(boards[0]["id"])
    board_id = create_board(user_id, "My Board", default_board_data())
    return get_board(board_id)


# --- Chat ---

def get_chat_history(board_id: str, limit: int = 50) -> list[dict]:
    with get_db() as conn:
        rows = conn.execute(
            """SELECT role, content, timestamp
               FROM chat_messages
               WHERE board_id = ?
               ORDER BY id ASC
               LIMIT ?""",
            (board_id, limit),
        ).fetchall()
        return [
            {"role": r["role"], "content": r["content"], "timestamp": r["timestamp"]}
            for r in rows
        ]


def add_chat_message(board_id: str, role: str, content: str) -> None:
    with get_db() as conn:
        conn.execute(
            "INSERT INTO chat_messages (board_id, role, content) VALUES (?, ?, ?)",
            (board_id, role, content),
        )
