import hashlib
import hmac
import secrets
from typing import Optional

# PBKDF2 parameters
_HASH_NAME = "sha256"
_ITERATIONS = 120_000

# In-memory session store (token -> user_id)
tokens: dict[str, str] = {}


def hash_password(password: str) -> str:
    """Return a salted PBKDF2 hash encoded as 'salt$hash'."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        _HASH_NAME, password.encode(), salt.encode(), _ITERATIONS
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    """Verify a password against a stored 'salt$hash' value."""
    if not stored or "$" not in stored:
        return False
    salt, digest = stored.split("$", 1)
    candidate = hashlib.pbkdf2_hmac(
        _HASH_NAME, password.encode(), salt.encode(), _ITERATIONS
    ).hex()
    return hmac.compare_digest(candidate, digest)


def create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    tokens[token] = str(user_id)
    return token


def get_user_from_token(token: str) -> Optional[str]:
    return tokens.get(token)


def invalidate_session(token: str) -> None:
    tokens.pop(token, None)
