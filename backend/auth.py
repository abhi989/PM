import secrets
from typing import Optional

# Hardcoded credentials for MVP
VALID_USERNAME = "user"
VALID_PASSWORD = "password"

# In-memory session store (userid -> token)
sessions: dict[str, str] = {}
# Reverse lookup (token -> userid)
tokens: dict[str, str] = {}


def validate_credentials(username: str, password: str) -> bool:
    return username == VALID_USERNAME and password == VALID_PASSWORD


def create_session(username: str) -> str:
    token = secrets.token_urlsafe(32)
    user_id = "1"  # Hardcoded user ID for MVP
    sessions[user_id] = token
    tokens[token] = user_id
    return token


def get_user_from_token(token: str) -> Optional[str]:
    return tokens.get(token)


def invalidate_session(token: str) -> None:
    user_id = tokens.pop(token, None)
    if user_id:
        sessions.pop(user_id, None)
