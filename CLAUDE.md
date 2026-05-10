# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Kanban Studio is a project management MVP: a Kanban board with AI chat. It runs in a single Docker container serving a Next.js static frontend from a Python FastAPI backend.

Login: `user` / `password` (hardcoded for MVP). One board per user. SQLite database at `data/kanban.db`.

## Running the App

```bash
# Windows
scripts\start.bat
scripts\stop.bat

# Mac/Linux
scripts/start.sh
scripts/stop.sh
```

App runs at `http://localhost:8000`. OpenAPI docs at `http://localhost:8000/docs`.

## Frontend Commands

All commands run from `frontend/`:

```bash
npm install
npm run dev          # local dev server (no backend required for UI work)
npm run build        # static export to frontend/out/
npm run test:unit    # Vitest unit tests
npm run test:e2e     # Playwright e2e tests (requires app running)
npm run lint
```

Run a single unit test file:
```bash
npx vitest run src/lib/kanban.test.ts
```

## Backend

The backend uses `uv` as package manager inside Docker. No local Python dev setup is documented; backend changes require rebuilding the Docker image via the start scripts.

Backend tests (run inside container or with local Python + uv):
```bash
cd backend
pytest tests/
```

## Architecture

### Data Flow

The board data is stored as a **single JSON blob** in SQLite (`boards.board_data`). All API mutations (create/update/delete/move card, rename column) fetch the full blob, modify it in memory, and write it back.

### Backend (`backend/`)

- `main.py` — FastAPI app with all API routes. Auth is via `Authorization: Bearer <token>` header checked by `get_current_user()` dependency.
- `auth.py` — In-memory session store. `create_session()` / `get_user_from_token()` / `invalidate_session()`.
- `database.py` — SQLite helpers. `init_db()`, `get_board()`, `save_board()`, `get_chat_history()`, `add_chat_message()`.
- `models.py` — Pydantic models for request/response validation, including `AIResponse` and `BoardUpdates` for structured AI output.
- `ai_client.py` — OpenRouter wrapper. `get_completion()` and `get_json_completion()`. Uses `openai/gpt-oss-120b:free`. API key from `OPENROUTER_API_KEY` env var.
- `prompts.py` — System prompt for the AI Kanban assistant.

### AI Chat Flow

1. `POST /api/chat` receives a user message.
2. Backend fetches current board state + last 20 chat messages.
3. Sends to OpenRouter in JSON mode with `SYSTEM_PROMPT` from `prompts.py`.
4. AI responds with `{ message, board_updates }` (structured via Pydantic `AIResponse`).
5. Board updates are applied in order: add → update → delete → move → rename.
6. Updated board saved to SQLite. Both messages saved to `chat_messages` table.
7. Returns `{ message, board }` to frontend.

### Frontend (`frontend/src/`)

- `app/` — Next.js app router. `page.tsx` is the entry point; shows `LoginForm` if not authenticated, otherwise `KanbanBoard`.
- `components/KanbanBoard.tsx` — Main board component. Fetches board from API on mount, manages drag-and-drop via `@dnd-kit`, dispatches API calls with optimistic updates + rollback.
- `components/ChatSidebar.tsx` + `ChatMessage.tsx` — AI chat UI. Toggled via "AI Chat" button in board header. Sends messages to `/api/chat`, applies returned board state immediately.
- `lib/api.ts` — API client. All API calls go through here. Auth token stored in `sessionStorage`.
- `lib/kanban.ts` — Pure functions for board data manipulation (`moveCard`, `createId`). Shared types: `Card`, `Column`, `BoardData`.

### Docker

Multi-stage build: `node:22-slim` builds the Next.js static export, then `python:3.12-slim` runs FastAPI and serves the static files from `backend/static/`. The `./data` directory is volume-mounted for SQLite persistence.

## Color Scheme

- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991`
- Dark Navy: `#032147`
- Gray Text: `#888888`

## Coding Standards

From `AGENTS.md`:
- Use latest library versions and idiomatic approaches.
- Keep it simple — never over-engineer, no unnecessary defensive programming.
- When hitting issues, identify root cause with evidence before fixing.
- No emojis ever.
