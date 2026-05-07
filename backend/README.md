# Kanban PM Backend

FastAPI backend serving the Kanban board application.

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
- `GET /api/hello` - Test endpoint
- `GET /docs` - OpenAPI documentation

### Authentication Endpoints
- `POST /api/auth/login` - Login with username/password
  - Body: `{"username": "user", "password": "password"}`
  - Returns: `{"token": "...", "user_id": "1"}`
- `POST /api/auth/logout` - Logout (requires authentication)
- `GET /api/auth/me` - Get current user info (requires authentication)

### Board Endpoints (Protected)
- `GET /api/board` - Get user's Kanban board
  - Returns: BoardData with columns and cards
  - Creates default empty board if none exists
- `PUT /api/board` - Update entire board
  - Body: Full BoardData JSON
  - Returns: Updated BoardData

### Card Endpoints (Protected)
- `POST /api/cards` - Create new card
  - Body: `{"columnId": "col-id", "title": "...", "details": "..."}`
  - Returns: Updated BoardData
- `PATCH /api/cards/{card_id}` - Update card
  - Body: `{"title": "...", "details": "..."}` (both optional)
  - Returns: Updated BoardData
- `DELETE /api/cards/{card_id}` - Delete card
  - Returns: Updated BoardData
- `PATCH /api/cards/{card_id}/move` - Move card
  - Body: `{"targetColumnId": "col-id", "position": 0}`
  - Returns: Updated BoardData

### Column Endpoints (Protected)
- `PATCH /api/columns/{column_id}` - Update column title
  - Body: `{"title": "New Title"}`
  - Returns: Updated BoardData

### AI Endpoints (Protected)
- `POST /api/ai/test` - Test AI connectivity
  - Body: `{"prompt": "Your question here"}`
  - Returns: `{"prompt": "...", "response": "...", "model": "..."}`
  - Uses OpenRouter with `openai/gpt-oss-120b:free` model
- `POST /api/chat` - Chat with AI about the board
  - Body: `{"message": "Your natural language request"}`
  - Returns: `{"message": "AI response", "board": BoardData}`
  - AI can read board state and make updates (add/update/delete/move cards, rename columns)
  - Conversation history maintained in database

All protected endpoints require an `Authorization: Bearer <token>` header.

## Authentication

The MVP uses hardcoded credentials:
- Username: `user`
- Password: `password`

Sessions are stored in-memory and will be lost on server restart.
