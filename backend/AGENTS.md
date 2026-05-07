# Backend Architecture

FastAPI backend for the Kanban PM application.

## Structure

```
backend/
├── main.py          # FastAPI app with all route handlers
├── auth.py          # Authentication and session management
├── database.py      # SQLite database operations
├── models.py        # Pydantic models for API requests/responses
├── ai_client.py     # OpenRouter AI integration
├── pyproject.toml   # Python dependencies (managed by uv)
└── static/          # Compiled Next.js frontend (from Docker build)
```

## Core Modules

### main.py
- FastAPI application initialization
- All API route handlers:
  - Health check and hello endpoints
  - Authentication routes (login, logout, me)
  - Board CRUD operations
  - Card CRUD operations (create, update, delete, move)
  - Column operations (rename)
  - AI test endpoint
  - AI chat endpoint (full board integration)
- Dependency injection for authentication
- Static file serving for frontend
- Chat endpoint orchestrates:
  - Board state retrieval
  - Conversation history loading
  - AI interaction with structured outputs
  - Board update processing (add/update/delete/move/rename)
  - Message history persistence

### auth.py
- Hardcoded credential validation (`user`/`password`)
- In-memory session store using `secrets.token_urlsafe()`
- Token generation and validation
- Session management (create, validate, invalidate)

### database.py
- SQLite connection management with context manager
- Database initialization (creates tables if not exist)
- Board data operations (get, save/upsert)
- Chat message operations (save, retrieve history)
- JSON blob storage approach for board data

### models.py
- Pydantic models for type safety and validation:
  - `Card`, `Column`, `BoardData` - Core domain models
  - Request models for all operations (CreateCardRequest, UpdateCardRequest, etc.)
  - AI models for structured outputs:
    - `AIResponse` - Contains message and optional board updates
    - `BoardUpdates` - Collection of all possible board changes
    - `CardToAdd`, `CardToUpdate`, `CardToMove`, `ColumnToRename` - Operation models
  - `ChatRequest`, `ChatResponse` - Chat endpoint models

### ai_client.py
- OpenRouter API client wrapper
- Async HTTP requests using httpx
- Model: `openai/gpt-oss-120b:free`
- Two completion modes:
  - `get_completion()` - Plain text responses
  - `get_json_completion()` - Structured JSON responses with conversation history
- Error handling with custom `AIClientError`
- 30-second timeout for AI requests
- Logging for debugging

### prompts.py
- System prompt for AI assistant
- Defines AI's role as Kanban board helper
- Specifies response format (JSON with message and board_updates)
- Includes examples of good responses
- Instructions for when to make changes vs. just respond

## Database Schema

### users table
```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
)
```
Note: Currently using hardcoded auth, table supports future expansion.

### boards table
```sql
CREATE TABLE boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    board_data TEXT NOT NULL,  -- JSON blob with columns and cards
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
)
```

### chat_messages table
```sql
CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,        -- 'user' or 'assistant'
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
)
```

## Authentication Flow

1. Client sends POST to `/api/auth/login` with username/password
2. Backend validates credentials (hardcoded check)
3. Backend generates secure token with `secrets.token_urlsafe()`
4. Backend stores session in memory: `sessions[token] = (user_id, timestamp)`
5. Client stores token in sessionStorage
6. Client includes `Authorization: Bearer <token>` header in subsequent requests
7. Backend validates token via `get_current_user()` dependency
8. On logout, token is removed from session store

## Board Data Structure

Stored as JSON blob in `boards.board_data`:

```json
{
  "columns": [
    {
      "id": "col-backlog",
      "title": "Backlog",
      "cardIds": ["card-1", "card-2"]
    }
  ],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Task title",
      "details": "Task details"
    }
  }
}
```

## AI Integration

### Current Implementation (Parts 8-9)
- Test endpoint: `POST /api/ai/test` - Simple AI connectivity test
- Chat endpoint: `POST /api/chat` - Full board integration
- Structured JSON outputs with board updates
- Conversation history tracking (last 20 messages)
- Multi-operation support:
  - Add cards to any column
  - Update card titles and details
  - Delete cards
  - Move cards between columns
  - Rename columns
- Natural language interface for all board operations
- Read-only queries supported (no unwanted changes)
- Uses OpenRouter API with `openai/gpt-oss-120b:free` model
- API key loaded from environment variable `OPENROUTER_API_KEY`

See `docs/AI_INTEGRATION.md` for detailed documentation.

## Dependencies

Core dependencies (from pyproject.toml):
- `fastapi>=0.115.0` - Web framework
- `uvicorn[standard]>=0.32.0` - ASGI server
- `httpx>=0.27.0` - Async HTTP client for AI calls

Auto-installed by FastAPI/uvicorn:
- `pydantic` - Data validation and models
- `starlette` - ASGI toolkit (FastAPI's foundation)

## Development

Local development (without Docker):
```bash
cd backend
uv pip install -r pyproject.toml
uvicorn main:app --reload
```

Production (Docker):
```bash
# From project root
scripts/start.bat  # Windows
scripts/start.sh   # Mac/Linux
```

## API Documentation

Interactive API docs available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Design Decisions

1. **JSON Blob for Board Data**: Simpler than normalized tables for MVP, easy to sync with frontend state
2. **In-Memory Sessions**: Fast, simple, sufficient for MVP (lost on restart)
3. **Hardcoded Auth**: Minimal security layer for MVP, database supports future user management
4. **Async AI Client**: Non-blocking AI requests, better scalability
5. **Pydantic Models**: Type safety, automatic validation, clear API contracts
6. **Single main.py**: Simple structure for MVP, can be split into routers if needed
