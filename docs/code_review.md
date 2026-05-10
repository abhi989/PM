# Code Review — Kanban PM MVP

Comprehensive review of the repository as of branch `main` (commit `2e185e1`). Findings are graded against the project's own coding standards in `AGENTS.md` (simple, no over-engineering, no unnecessary defensive programming, no emojis, root-cause fixes).

Severity legend: **H** = high (fix before next iteration), **M** = medium (worth addressing), **L** = low (nice-to-have / observation).

---

## 1. Executive Summary

The MVP works end-to-end and the chosen architecture (single Docker container, JSON-blob board storage, structured AI outputs) is appropriate for the scope. The test suite passes (6 unit / 19 backend / 3 e2e) after the fixes made in this session. The remaining issues are mostly **dead code, doc/code drift, generic error handling that hides root cause, and a handful of real bugs** — most notably the chat endpoint's duplicate update logic and the per-keystroke API call when renaming a column. There are no critical security issues for the MVP scope, but a few items will become security issues the moment the app moves off `localhost`.

---

## 2. Strengths (keep these)

- Clean module boundaries: `auth.py`, `database.py`, `ai_client.py`, `prompts.py`, `models.py` each have a single responsibility.
- Pydantic models for the AI structured output (`AIResponse` / `BoardUpdates`) — the right shape for this problem.
- Optimistic updates with explicit rollback in `KanbanBoard.tsx` (`handleDragEnd`, `handleRenameColumn`, `handleDeleteCard`).
- Multi-stage Docker build with `.dockerignore` excluding test files and secrets — appropriate.
- `docs/BUGFIX_JSON_PARSING.md` captures *why* the markdown-stripping defensive code exists in `ai_client.py` — exactly the kind of comment the team principles call for.
- `kanban.ts` `moveCard` is a pure function with unit tests — good separation.

---

## 3. Bugs and Correctness

### 3.1 [H] Per-keystroke API call on column rename
**Where:** `frontend/src/components/KanbanColumn.tsx:44`
```tsx
onChange={(event) => onRename(column.id, event.target.value)}
```
Each keystroke calls `api.updateColumnTitle()` over HTTP. Typing "QA Testing" fires 10 requests with overlapping in-flight rollbacks — a guaranteed race that can clobber the user's input with a stale server echo. The first character also writes the empty string to the DB momentarily.

**Action:** Switch to local state inside `KanbanColumn` and commit `onBlur` (or on Enter). This is also more honest about what's happening — title editing is a discrete user intent, not a stream.

### 3.2 [H] Chat endpoint duplicates board-update logic
**Where:** `backend/main.py:128-172` reimplements the same loops that already exist in the dedicated card/column endpoints below it.
**Action:** Extract a `board_ops.py` module with `add_card(board, ...)`, `update_card(board, ...)`, `move_card(board, ...)`, `delete_card(board, ...)`, `rename_column(board, ...)` — each taking a board dict and returning the mutated dict. Have both `/api/chat` and the REST endpoints call those. Removes ~50 lines, eliminates one place to forget when changing the schema.

### 3.3 [H] `move_card` position handling is subtly wrong on same-column moves
**Where:** `backend/main.py:337-366` (and duplicated in the chat handler).
The endpoint removes the card from its source column, then inserts at `min(request.position, len(target_column["cardIds"]))`. For same-column moves the source list shrank by one before the index calc, so a "move card-1 from index 0 to index 2" silently lands at index 1 (or wherever `min(2, 1)` clamps to).

Client-side `lib/kanban.ts:moveCard` gets this right by splicing carefully — but the server doesn't.

**Action:** When `targetColumnId == source_column_id`, adjust position based on whether removing the card shifted the target index. Or just compute the final order client-side and `PUT /api/board` (the simpler MVP move). Add a test for "move within same column to a later position".

### 3.4 [M] No test for `/api/chat` or `ai_client.py`
The bug history (`docs/BUGFIX_JSON_PARSING.md`) shows we already paid for missing tests here — the markdown-stripping fix has no regression test.
**Action:** Add `test_ai_client.py` that mocks `httpx.AsyncClient` and feeds in: (a) clean JSON, (b) markdown-wrapped JSON, (c) malformed JSON, (d) empty response. Then a single `test_chat.py` that mocks `ai_client.get_json_completion` and verifies each `BoardUpdates` operation type is applied correctly.

### 3.5 [M] Generic error messages hide root cause
**Where:** `frontend/src/components/KanbanBoard.tsx:93,113,122,150`
```tsx
setError("Failed to move card");
setError("Failed to update column");
setError("Failed to create card");
setError("Failed to delete card");
```
`AGENTS.md` line 48: *"always identify root cause before trying a fix"*. The UI silently swallows `err.message` (which the API populates with the FastAPI `detail`) and shows a generic string. When the AI quota runs out or the user's session expires mid-action, the user sees "Failed to move card" with no indication.

**Action:** Mirror the pattern already used in `loadBoard` (line 42) and `LoginForm` (line 23): `setError(err instanceof Error ? err.message : "Failed to ...")`.

### 3.6 [M] CORS configured for cross-origin but app is single-origin
**Where:** `backend/main.py:25-31`
```python
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, ...)
```
Frontend and backend are served from the same origin (`localhost:8000`), so CORS is never needed. The `allow_origins=["*"]` with `allow_credentials=True` combination is also invalid per the CORS spec (browsers reject it), so the middleware is doing nothing useful even if cross-origin requests existed.

**Action:** Remove the middleware. If you re-add cross-origin later (e.g., for `npm run dev` E2E testing), restrict to specific origins.

### 3.7 [M] `password_hash` column stores plaintext
**Where:** `backend/database.py:62-64`
```python
cursor.execute(
    "INSERT INTO users (username, password_hash) VALUES (?, ?)",
    ("user", "password")
)
```
The column is named `password_hash` but stores literal `"password"`. The `auth.py` validation doesn't read the DB at all (it compares against module-level constants), so this is dead data. It only matters insofar as anyone extending auth will see the column name and assume it contains a hash.

**Action:** Either store `bcrypt.hashpw(b"password", bcrypt.gensalt())` and have `auth.validate_credentials` actually check the DB, or rename the column to `password` and document that hashing is deferred to post-MVP. Pick one — the current state is misleading.

### 3.8 [M] `user_id` type mismatch
The `boards.user_id` column is `INTEGER NOT NULL` but `auth.create_session()` returns the string `"1"` and `database.save_board(user_id: str, ...)` keeps it as a string. SQLite is loose about types so it works, but the moment you migrate to Postgres (or add a foreign-key check), it breaks.
**Action:** Pick a type and stick with it. Recommend `int` end-to-end — `user_id: int` in auth, in dependencies, in DB functions.

### 3.9 [L] `setBoard(undefined)` on undefined API response
The optimistic-update handlers do `const newBoard = await api.X(...); setBoard(newBoard);`. If the API ever returns nothing, board becomes `undefined` and the next render hits the `!board` guard. The real API can't return undefined, so this only bites mock-based tests — but it's a latent fragility.
**Action:** Either narrow the API client return types (impossible-by-construction undefined) or `if (newBoard) setBoard(newBoard);`.

### 3.10 [L] `get_db()` creates the data directory on every call
**Where:** `backend/database.py:12`
```python
os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
```
Runs on every DB operation. The `exist_ok=True` makes it cheap, but it should be done once at startup.
**Action:** Move into `init_db()`.

### 3.11 [L] `chat_messages` table has no index on `user_id`
For ~one user this is irrelevant. Worth noting before any future "multiple users" scope expansion.

---

## 4. Dead Code

Each of these is a small line-count, but `AGENTS.md` says "NEVER over-engineer, ALWAYS simplify". Deleting them is the simplifying move.

| Item | Location | Action |
|---|---|---|
| `initialData` constant (8 demo cards) | `frontend/src/lib/kanban.ts:18-72` | Delete. Backend seeds the same data on first `GET /api/board`. |
| `createId(prefix)` helper | `frontend/src/lib/kanban.ts:164-168` | Delete. All IDs now come from the backend (`secrets.token_hex`). |
| `getCurrentUser()` API function | `frontend/src/lib/api.ts:73-75` | Delete. Never called. The `/api/auth/me` endpoint behind it is also unused — delete that too. |
| `GET /api/hello` | `backend/main.py:64-66` | Delete. Part 2 scaffolding, no production caller. |
| `backend/static/index.html` (Hello World placeholder) | committed to git, overwritten by Docker build | Delete from git and add `backend/static/` to `.gitignore`. The Next.js build replaces it during image construction, so the version in git is a confusing artifact. |
| Default Next.js public SVGs | `frontend/public/{file,globe,next,vercel,window}.svg` | Delete if not referenced (they aren't). |

---

## 5. Standards Violations (project-stated, in `AGENTS.md`)

### 5.1 [H] Emoji in UI and docs
`AGENTS.md:47`: *"IMPORTANT: no emojis ever"*.

Violations found:
- `frontend/src/components/KanbanBoard.tsx:229` — `💬 AI Chat` button label
- `frontend/src/components/ChatSidebar.tsx:114` — `💬` in the empty-state hero
- `docs/PROJECT_COMPLETE.md`, `docs/AI_INTEGRATION.md`, `docs/PLAN.md` — extensive `✓` checkmarks
- `docs/PROJECT_COMPLETE.md:3` — `🎉` in the status line

**Action:** Remove emojis from the UI (use a stroke icon or just text). For docs, either leave them as historical artifacts and stop adding new ones, or do one cleanup pass.

### 5.2 [M] Deprecation warning ignored
**Where:** `backend/main.py:21-23`
```
DeprecationWarning: on_event is deprecated, use lifespan event handlers instead.
```
This shows up on every test run.
**Action:** Migrate to `lifespan`:
```python
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    database.init_db()
    yield

app = FastAPI(title="Kanban PM API", lifespan=lifespan)
```

---

## 6. Test Suite

### 6.1 [M] Backend tests live in `.dockerignore` but the dev workflow requires running them in-container
`pyproject.toml` says `testpaths = ["tests"]`, but `.dockerignore` excludes `backend/tests`. So `pytest` only works if a developer (a) has Python installed locally with the dependencies, or (b) does `docker cp` to push tests into a running container (the dance done in this session). Neither is documented.

**Action:** Pick one workflow and document it. The simplest is: remove `backend/tests` from `.dockerignore` so `docker exec kanban-pm pytest tests/` just works. Tests are ~3 KB; image size is unaffected.

### 6.2 [M] Test isolation: `auth` module global state
`auth.py` keeps `sessions` and `tokens` as module-level dicts. The `temp_db` fixture in `tests/test_api.py` rebuilds the DB per test but does **not** clear the auth dicts. Right now tests pass because every test that needs a token calls `auth_token` (which logs in fresh), but the global state leaks across tests.
**Action:** Add a fixture that clears `auth.sessions` and `auth.tokens` between tests (or scope them to a request context — see also 8.3 below).

### 6.3 [M] No tests for several components
Missing: `LoginForm.test.tsx`, `ChatSidebar.test.tsx`, `ChatMessage.test.tsx`, `KanbanColumn.test.tsx`. `KanbanCard.test.tsx`.
**Action:** Prioritise `LoginForm` and `ChatSidebar` (most behavior). Skip the trivial presentational ones (`ChatMessage`, `KanbanCardPreview`).

### 6.4 [L] `test_update_card`, `test_delete_card`, `test_move_card` use the wrong card
After my earlier fix to `test_create_card`, the remaining card-related tests still do `card_id = list(data["cards"].keys())[0]` *after* `GET /api/board` seeds the 8-card demo and *after* creating a new card. That index returns `"card-1"` (a demo card), not the newly created card. The assertions happen to pass against `card-1`, but the tests aren't testing what they claim to.
**Action:** Apply the same fix (`PUT /api/board` with a clean board) used in `test_create_card`, then identify the new card by title rather than by dict-key index.

---

## 7. AI Integration

### 7.1 [M] Full board JSON sent on every chat request
**Where:** `backend/main.py:105-111`
```python
board_json = json.dumps(board_data, indent=2)
prompt = f"""Current board state:\n{board_json}\n..."""
```
At MVP scale this is fine. As soon as a board has 50+ cards with non-trivial details, you'll hit token limits or pay for it on every turn. Not urgent.
**Action:** Note for later — consider summarising or sending only the columns/IDs/titles, fetching full card detail only when the AI requests it. Out of scope for MVP.

### 7.2 [L] Prompt example has an off-by-one in `prompts.py`
**Where:** `backend/prompts.py:54-63`. The example response says *"I've moved all 3 cards"* but the `cards_to_move` array shows only 2.
**Action:** Either say "2 cards" or add a third entry. Tiny but it's the kind of thing an LLM will faithfully copy.

### 7.3 [L] `get_json_completion` and `get_completion` duplicate ~30 lines
Both share the same `httpx.AsyncClient` setup, header construction, and error-handler chain.
**Action:** Extract a private `_post_chat_completion(messages)` helper. Light refactor, no functional change.

---

## 8. Operational / Production-Readiness Concerns

These don't matter for the MVP-runs-locally scope, but flagging them in case the scope shifts.

### 8.1 [M] Sessions in memory die on container restart
Restart the container and every logged-in user gets a 401. The DB schema would support persisted sessions if needed.
**Action:** Acceptable for MVP; document it on the login page or in `README.md` so the next developer doesn't debug a "phantom logout" bug.

### 8.2 [M] Logging is not configured
`ai_client.py` uses `logger = logging.getLogger(__name__)` but `main.py` never calls `logging.basicConfig()`. By default Python's root logger has level WARNING and prints to stderr without a formatter. So the `logger.info(...)` calls in `ai_client.py` are silently dropped.
**Action:** Add `logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")` at the top of `main.py`.

### 8.3 [L] Session tokens never expire
`auth.py` has no TTL. A token from yesterday still works today (until the container restarts and wipes the dict).
**Action:** Out of scope for MVP. Add a `created_at` timestamp and an expiry check when you migrate to a real auth system.

### 8.4 [L] CORS + Bearer-in-header opens no CSRF risk now, but XSS would steal sessionStorage tokens
`sessionStorage` is accessible to any JS on the page. If an XSS bug ever lands (e.g., rendering unsanitized card details), tokens go with it. React's JSX rendering escapes content by default, so this is hypothetical — but worth knowing.

### 8.5 [L] No request body size limit
Default Uvicorn/Starlette settings allow large request bodies. Someone could `PUT /api/board` with a 100 MB JSON and SQLite will dutifully store it. Not exploitable from a fresh login but worth a limit later.

---

## 9. Documentation Drift

### 9.1 [M] Backend `AGENTS.md` schema descriptions don't match the code
**Where:** `backend/AGENTS.md:80-114`
- Says `chat_messages.created_at`; actual schema (`database.py:55`) uses `timestamp`.
- Says `boards.created_at`; actual schema has no such column (only `updated_at`).

**Action:** Update `AGENTS.md`, or — better — delete the schema duplication and point at `docs/DATABASE.md`.

### 9.2 [L] `frontend/AGENTS.md` references functions that don't exist or are unused
Lines 173-178 describe `createId(prefix)` as "Generates unique IDs using Math.random()" — now unused. Line 251 lists `getCurrentUser()` — unused.
**Action:** Aligns with §4 above — delete the dead code, then trim these doc sections.

### 9.3 [L] `docs/PROJECT_COMPLETE.md` is essentially a duplicate of `docs/PLAN.md`'s summary
Two near-identical "all done!" docs. They will drift. `PLAN.md` is the source of truth.
**Action:** Either delete `PROJECT_COMPLETE.md` or strip it down to a one-paragraph release-notes page.

---

## 10. Minor / Nits

- `frontend/src/components/ChatSidebar.tsx:75` returns `null` when closed — but it's mounted unconditionally inside `KanbanBoard`. The state is preserved across open/close which is good UX; just noting that you could also short-circuit `if (!isOpen) return null` and remount on open if you wanted a fresh chat each time.
- `frontend/src/lib/api.ts:43` — `await response.json().catch(...)` defaults `error.detail` to "Unknown error". If the backend returns plain text (e.g., from a proxy), the user sees "Unknown error". Edge case.
- `backend/main.py:280` does `import secrets` inside a function — works fine, but `secrets` is already imported at the top of the file (line 9). Remove the local import.
- `backend/models.py:8` — `Card.details: str` is required (not `Optional`). The frontend defaults empty details to `"No details yet."` (`KanbanBoard.tsx:119`), but the AI prompt's example shows `"details": ""`. Either allow empty strings (already do, since `str` accepts `""`) or make it `Optional[str] = ""`. Currently consistent enough; just be aware.
- `backend/pyproject.toml` declares `pytest` under `[project.optional-dependencies] dev`, but `uv pip install --system -r pyproject.toml` (Dockerfile line 23) doesn't install the dev extras, which is why `pip install pytest` was needed in this session. Document the test workflow or include pytest in the main deps with a comment.

---

## 11. Prioritized Action Checklist

Recommend tackling in this order. Each item is independently mergeable.

**Quick wins (under 30 min each):**
1. Remove emojis from `KanbanBoard.tsx` and `ChatSidebar.tsx` (§5.1).
2. Surface real error messages in the 4 `setError("Failed to ...")` calls (§3.5).
3. Remove `allow_origins=["*"]` CORS middleware (§3.6).
4. Migrate `@app.on_event("startup")` → `lifespan` (§5.2).
5. Add `logging.basicConfig(...)` (§8.2).
6. Delete `backend/static/index.html`, `/api/hello`, `getCurrentUser`, `initialData`, `createId` (§4).
7. Remove inline `import secrets` (§10).
8. Fix the `prompts.py` "2 cards vs 3 cards" inconsistency (§7.2).

**Real fixes (1-3 hr each):**
9. Debounce / `onBlur` the column rename (§3.1).
10. Extract `board_ops.py` and DRY the chat / REST endpoints (§3.2).
11. Fix `move_card` same-column position math + add a test (§3.3).
12. Add `test_ai_client.py` and `test_chat.py` (§3.4).
13. Decide on `password_hash` vs `password` and align (§3.7).
14. Normalize `user_id` type to `int` (§3.8).
15. Remove `backend/tests` from `.dockerignore` and document the in-container test workflow (§6.1).
16. Add a fixture clearing `auth.sessions`/`auth.tokens` between backend tests (§6.2).

**Future scope (not MVP):**
17. AI prompt token-budget strategy (§7.1).
18. Session persistence + TTL (§8.1, §8.3).
19. Request body size limits (§8.5).
20. Real password hashing + multi-user (§3.7 + claim in `backend/AGENTS.md`).

---

## 12. What I Did Not Find

For balance — things that are *fine* despite first appearances:
- SQL injection: every query uses parameterised placeholders.
- The JSON-blob storage approach: appropriate for this scope, well-justified in `docs/DATABASE.md`.
- The `BUGFIX_JSON_PARSING.md` markdown-stripping defence in `ai_client.py`: this is the right kind of defensive code (root cause documented, narrowly scoped, with a fallback that doesn't crash the chat).
- The Docker multi-stage build: clean, small final image, no Node runtime in production.
- `.env` handling: properly gitignored, never committed (verified via `git ls-files`).
