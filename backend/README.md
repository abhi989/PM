# Kanban PM Backend

FastAPI backend serving the Kanban project management application.

## Local Development

```bash
cd backend
uv pip install -r pyproject.toml
uvicorn main:app --reload
```

## Docker (Production)

From project root:

```bash
# Windows
scripts\start.bat

# Mac/Linux
scripts/start.sh
```

Access at http://localhost:8000

## API Endpoints

### Public Endpoints
- `GET /health` - Health check
- `GET /docs` - OpenAPI documentation

### Authentication Endpoints
- `POST /api/auth/register` - Create an account
  - Body: `{"username": "...", "password": "..."}` (username >= 3 chars, password >= 6 chars)
  - Returns: `{"token": "...", "user_id": "...", "username": "..."}`
  - A new account is seeded with one default board
- `POST /api/auth/login` - Login with username/password
  - Body: `{"username": "...", "password": "..."}`
  - Returns: `{"token": "...", "user_id": "...", "username": "..."}`
- `POST /api/auth/logout` - Logout (requires authentication)
- `GET /api/auth/me` - Current user info (requires authentication)

### Board Management (Protected)
- `GET /api/boards` - List the user's boards (id, name, card_count, timestamps)
- `POST /api/boards` - Create a board
  - Body: `{"name": "..."}`
- `GET /api/boards/{board_id}` - Get a board's full data (columns + cards)
- `PUT /api/boards/{board_id}` - Replace a board's data
- `PATCH /api/boards/{board_id}` - Rename a board
  - Body: `{"name": "..."}`
- `DELETE /api/boards/{board_id}` - Delete a board (cannot delete your only board)

### Card Endpoints (Protected, board-scoped)
- `POST /api/boards/{board_id}/cards` - Create a card
  - Body: `{"columnId": "...", "title": "...", "details": "...", "priority"?, "assignee"?, "dueDate"?}`
  - `priority` is one of `low` / `medium` / `high`
- `PATCH /api/boards/{board_id}/cards/{card_id}` - Update a card (title, details, priority, assignee, dueDate - all optional)
- `DELETE /api/boards/{board_id}/cards/{card_id}` - Delete a card
- `PATCH /api/boards/{board_id}/cards/{card_id}/move` - Move a card
  - Body: `{"targetColumnId": "...", "position": 0}`

### Column Endpoints (Protected, board-scoped)
- `POST /api/boards/{board_id}/columns` - Create a column
  - Body: `{"title": "..."}`
- `PATCH /api/boards/{board_id}/columns/{column_id}` - Rename a column
  - Body: `{"title": "..."}`
- `PATCH /api/boards/{board_id}/columns/{column_id}/wip` - Set or clear a WIP limit
  - Body: `{"wipLimit": 3}` or `{"wipLimit": null}` to clear
- `DELETE /api/boards/{board_id}/columns/{column_id}` - Delete a column and its cards (cannot delete the only column)

### AI Endpoints (Protected)
- `POST /api/ai/test` - Test AI connectivity
  - Body: `{"prompt": "Your question here"}`
  - Uses OpenRouter with `openai/gpt-oss-120b:free` model
- `POST /api/boards/{board_id}/chat` - Chat with AI about a specific board
  - Body: `{"message": "Your natural language request"}`
  - Returns: `{"message": "AI response", "board": BoardData}`
  - AI can read board state and make updates (add/update/delete/move cards, rename columns)
  - Conversation history is maintained per board

### Legacy Single-Board Routes (Protected)
For backward compatibility, `GET/PUT /api/board`, `POST /api/cards`,
`PATCH/DELETE /api/cards/{card_id}`, `PATCH /api/cards/{card_id}/move`,
`PATCH /api/columns/{column_id}`, and `POST /api/chat` operate on the
user's first (default) board.

All protected endpoints require an `Authorization: Bearer <token>` header.

## Authentication

Users register their own accounts; passwords are stored as salted
PBKDF2-SHA256 hashes. A default account (`user` / `password`) is seeded
for local development. Sessions are stored in-memory and are lost on
server restart.

## Data Model

SQLite (`data/kanban.db`) with three tables:
- `users` - id, username, password_hash, created_at
- `boards` - id, user_id, name, board_data (JSON blob), timestamps
- `chat_messages` - id, board_id, role, content, timestamp

`init_db()` migrates databases created by earlier single-board versions
in place (adds `boards.name`, re-scopes `chat_messages` to `board_id`,
and upgrades any plaintext seed password to a hash).
