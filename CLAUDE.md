# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Kanban Studio is a project management application: multi-board Kanban with AI chat. It runs in a single Docker container serving a Next.js static frontend from a Python FastAPI backend.

Users register their own accounts (passwords stored as salted PBKDF2 hashes); a default `user` / `password` account is seeded for local development. Each user can own multiple named boards. SQLite database at `data/kanban.db`.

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

Each board's columns/cards are stored as a **single JSON blob** in SQLite (`boards.board_data`), one row per board. All board mutations (create/update/delete/move card, add/rename/delete column, set WIP limit) fetch the full blob, modify it in memory, and write it back. Ownership is enforced on every board-scoped route via `_owned_board()`.

### Backend (`backend/`)

- `main.py` — FastAPI app with all API routes. Auth is via `Authorization: Bearer <token>` header checked by `get_current_user()`. Shared board-mutation helpers (`_add_card`, `_delete_card`, `_move_card`) are reused by both REST routes and the AI chat handler. Board-scoped routes live under `/api/boards/{board_id}/...`; legacy single-board routes are retained and proxy to the user's default board.
- `auth.py` — PBKDF2 password hashing (`hash_password` / `verify_password`) and an in-memory token→user_id session store.
- `database.py` — SQLite helpers: user CRUD, board CRUD (`create_board`, `list_boards`, `get_board`, `save_board`, `rename_board`, `delete_board`, `get_or_create_default_board`), per-board chat history, and `init_db()` which also migrates pre-multi-board databases.
- `models.py` — Pydantic request/response models. `Card` carries optional `priority`/`assignee`/`dueDate`; `Column` carries an optional `wipLimit`. `AIResponse` / `BoardUpdates` structure the AI output.
- `ai_client.py` — OpenRouter wrapper. `get_completion()` and `get_json_completion()`. Uses `openai/gpt-oss-120b:free`. API key from `OPENROUTER_API_KEY` env var.
- `prompts.py` — System prompt for the AI Kanban assistant.

### AI Chat Flow

1. `POST /api/boards/{board_id}/chat` receives a user message (legacy `POST /api/chat` targets the default board).
2. Backend fetches current board state + last 20 chat messages for that board.
3. Sends to OpenRouter in JSON mode with `SYSTEM_PROMPT` from `prompts.py`.
4. AI responds with `{ message, board_updates }` (structured via Pydantic `AIResponse`).
5. Board updates are applied in order: add → update → delete → move → rename.
6. Updated board saved to SQLite. Both messages saved to `chat_messages` (keyed by `board_id`).
7. Returns `{ message, board }` to frontend.

### Frontend (`frontend/src/`)

- `app/` — Next.js app router. `page.tsx` is the entry point; shows `LoginForm` (sign in / register) if not authenticated, otherwise `KanbanBoard`.
- `components/KanbanBoard.tsx` — Main component. Loads the board list + selected board, manages drag-and-drop via `@dnd-kit`, and dispatches API calls with optimistic updates + rollback. Owns board/card/column/filter state.
- `components/BoardSwitcher.tsx` — Board selector dropdown with create/rename/delete.
- `components/KanbanColumn.tsx` / `KanbanCard.tsx` / `KanbanCardPreview.tsx` — Column and card rendering, including WIP-limit badge and card metadata badges.
- `components/CardBadges.tsx` — Priority/assignee/due-date badges (with overdue highlighting).
- `components/CardEditModal.tsx` — Edit a card's title, details, and metadata.
- `components/NewCardForm.tsx` / `AddColumnTile.tsx` — Inline creation of cards and columns.
- `components/BoardFilters.tsx` — Search / priority / assignee filter toolbar.
- `components/ChatSidebar.tsx` + `ChatMessage.tsx` — AI chat UI, scoped to the current board.
- `lib/api.ts` — API client. All API calls go through here. Auth token + username stored in `sessionStorage`.
- `lib/kanban.ts` — Pure board-manipulation helpers (`moveCard`) and shared types (`Card`, `Column`, `BoardData`, `Priority`, `CardMeta`).
- `lib/filters.ts` — Pure card-filtering logic (`cardMatchesFilters`, `visibleCardIds`, `collectAssignees`).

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
