import sqlite3
import json
import os
from typing import Optional
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "kanban.db")


@contextmanager
def get_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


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
                board_data TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        """)
        
        cursor.execute("SELECT COUNT(*) FROM users WHERE username = ?", ("user",))
        if cursor.fetchone()[0] == 0:
            cursor.execute(
                "INSERT INTO users (username, password_hash) VALUES (?, ?)",
                ("user", "password")
            )


def get_board(user_id: str) -> Optional[dict]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT board_data FROM boards WHERE user_id = ?",
            (user_id,)
        )
        row = cursor.fetchone()
        if row:
            return json.loads(row["board_data"])
        return None


def save_board(user_id: str, board_data: dict) -> None:
    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT id FROM boards WHERE user_id = ?", (user_id,))
        existing = cursor.fetchone()
        
        board_json = json.dumps(board_data)
        
        if existing:
            cursor.execute(
                "UPDATE boards SET board_data = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
                (board_json, user_id)
            )
        else:
            cursor.execute(
                "INSERT INTO boards (user_id, board_data) VALUES (?, ?)",
                (user_id, board_json)
            )


def get_chat_history(user_id: str, limit: int = 50) -> list[dict]:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """SELECT role, content, timestamp 
               FROM chat_messages 
               WHERE user_id = ? 
               ORDER BY timestamp ASC 
               LIMIT ?""",
            (user_id, limit)
        )
        return [
            {"role": row["role"], "content": row["content"], "timestamp": row["timestamp"]}
            for row in cursor.fetchall()
        ]


def add_chat_message(user_id: str, role: str, content: str) -> None:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO chat_messages (user_id, role, content) VALUES (?, ?, ?)",
            (user_id, role, content)
        )
