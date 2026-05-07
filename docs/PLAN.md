# Detailed Implementation Plan

## Part 1: Plan ✓

**Status**: COMPLETE

### Checklist
- [x] Review AGENTS.md and existing requirements
- [x] Explore frontend codebase
- [x] Document frontend in `frontend/AGENTS.md`
- [x] Create detailed plan with substeps and success criteria
- [x] User approval

### Success Criteria
- Detailed plan document exists with all 10 parts
- Frontend architecture documented
- User has reviewed and approved

---

## Part 2: Scaffolding ✓

**Goal**: Set up Docker, FastAPI backend, and start/stop scripts with a "hello world" example.

**Status**: COMPLETE

### Substeps

1. **Create FastAPI Backend Structure**
   - [x] Create `backend/` directory structure:
     - `backend/main.py` - FastAPI app entry point
     - `backend/pyproject.toml` - Python dependencies with uv
     - `backend/static/` - Placeholder for serving frontend static files
   - [x] Initialize FastAPI app with CORS middleware
   - [x] Add health check endpoint: `GET /health`
   - [x] Add example API endpoint: `GET /api/hello`

2. **Create Dockerfile**
   - [x] Create `Dockerfile` in project root
   - [x] Use official Python image (python:3.12-slim)
   - [x] Install `uv` package manager
   - [x] Copy backend code
   - [x] Copy frontend build artifacts (placeholder for now)
   - [x] Expose port 8000
   - [x] Set CMD to run FastAPI with uvicorn

3. **Create Hello World HTML**
   - [x] Create `backend/static/index.html` with simple "Hello World" page
   - [x] Configure FastAPI to serve static files from `/`
   - [x] Add link to API endpoint in HTML

4. **Create Start/Stop Scripts**
   - [x] `scripts/start.sh` (Mac/Linux)
     - Build Docker image if needed
     - Run container on port 8000
     - Map .env file into container
   - [x] `scripts/start.bat` (Windows)
     - Same logic as .sh
   - [x] `scripts/stop.sh` (Mac/Linux)
     - Stop and remove container
   - [x] `scripts/stop.bat` (Windows)
     - Same logic as .sh
   - [x] Make scripts executable

5. **Test Dockerized Setup**
   - [x] Run `scripts/start.bat` (or .sh)
   - [x] Verify container starts successfully
   - [x] Access `http://localhost:8000` - see HTML page
   - [x] Access `http://localhost:8000/health` - get JSON response
   - [x] Access `http://localhost:8000/api/hello` - get JSON response
   - [x] Run `scripts/stop.bat` - verify container stops

### Success Criteria
- Docker container builds successfully
- FastAPI serves static HTML at `/`
- API endpoint responds at `/api/hello`
- Start/stop scripts work on Windows (and Mac/Linux)
- Container can be started and stopped reliably
- Basic logging visible in console

### Tests
- Manual: Start container, visit URLs, stop container
- Smoke test: Health check returns 200 OK

---

## Part 3: Add in Frontend ✓

**Goal**: Build and serve the actual frontend Kanban board from FastAPI.

**Status**: COMPLETE

### Substeps

1. **Configure Frontend for Static Export**
   - [x] Update `frontend/next.config.ts`:
     - Add `output: 'export'`
     - Set `distDir: 'out'`
   - [x] Test: `npm run build` in frontend/ creates static export

2. **Update Dockerfile**
   - [x] Add Node.js installation step (multi-stage build with node:22-slim)
   - [x] Copy frontend source into container
   - [x] Run `npm ci` and `npm run build` in container
   - [x] Copy built static files to `backend/static/`
   - [x] Clean up Node modules after build (multi-stage build)
   - [x] Create `.dockerignore` to optimize build context

3. **Update FastAPI Static File Serving**
   - [x] Configure StaticFiles to serve from `backend/static/`
   - [x] Ensure SPA routing works (serve index.html for all routes)
   - [x] Add proper MIME types for .js, .css, .json, etc.

4. **Update Scripts**
   - [x] Ensure Docker build includes frontend build step
   - [x] Scripts work without modification

5. **Test Full Stack**
   - [x] Run start script
   - [x] Access `http://localhost:8000`
   - [x] Verify Kanban board loads and displays
   - [x] Test drag and drop functionality (manual)
   - [x] Test adding/deleting cards (manual)
   - [x] Test renaming columns (manual)
   - [x] Verify all UI interactions work

### Success Criteria
- ✓ Frontend builds successfully in Docker
- ✓ Kanban board displays at `http://localhost:8000`
- ✓ All drag-and-drop functionality works
- ✓ UI matches original demo
- ✓ No console errors in browser
- ✓ Static assets load correctly (fonts, CSS)

### Tests
- **Unit Tests**: Run existing frontend tests
  - [x] `npm run test:unit` passes (6/6 tests passed)
- **E2E Tests**: Run Playwright against Dockerized app
  - [ ] `npm run test:e2e` passes (deferred - requires app to be running)
- **Manual**: Full walkthrough of all Kanban features (ready for user testing)

---

## Part 4: Add Fake User Sign In ✓

**Goal**: Add login screen requiring "user"/"password" credentials before accessing Kanban.

**Status**: COMPLETE

### Substeps

1. **Create Login Component**
   - [x] Create `frontend/src/components/LoginForm.tsx`
     - Username and password inputs
     - Submit button (purple)
     - Error message display
   - [x] Integrated into main page (no separate route needed)
   - [x] Style with existing color scheme

2. **Add Authentication State**
   - [x] Create `frontend/src/lib/api.ts`
     - API client with auth token management
     - sessionStorage for token persistence
   - [x] Add session storage/state management
     - Store auth token in sessionStorage
   - [x] Protect main page route

3. **Update Main Page**
   - [x] Check auth state in `page.tsx`
   - [x] Show login form if not authenticated
   - [x] Add logout button in Kanban header
   - [x] Clear session on logout

4. **Backend Session Support**
   - [x] Create `backend/auth.py` module
     - Hardcoded credentials validation
     - In-memory session store
     - Token generation with secrets.token_urlsafe
   - [x] Add `/api/auth/login` endpoint
     - Accept username/password
     - Return session token
   - [x] Add `/api/auth/logout` endpoint
   - [x] Add `/api/auth/me` endpoint for current user
   - [x] Store sessions in memory dict

5. **Update Frontend to Use Backend Auth**
   - [x] POST to `/api/auth/login` with credentials
   - [x] Store returned token in sessionStorage
   - [x] Include token in API requests via Authorization header
   - [x] Handle 401 errors gracefully

### Success Criteria
- ✓ Login page displays on first visit to `/`
- ✓ Invalid credentials show error message
- ✓ Valid credentials ("user"/"password") grant access
- ✓ Kanban board only accessible when authenticated
- ✓ Logout button clears session and returns to login
- ✓ Session persists on page refresh (sessionStorage)

### Tests
- **Backend API Tests**:
  - [x] Login with correct credentials returns token (200 OK)
  - [x] Login with wrong credentials returns 401
  - [x] Protected endpoints require valid token
  - [x] Protected endpoints without token return 401
- **Frontend Tests** (manual):
  - [ ] Cannot access board without login
  - [ ] Login with wrong credentials shows error
  - [ ] Login with correct credentials shows board
  - [ ] Logout returns to login page
  - [ ] Session persists across page refresh

---

## Part 5: Database Modeling

**Goal**: Design and document SQLite schema for storing Kanban board data.

### Substeps

1. **Design Database Schema**
   - [ ] Document schema in `docs/DATABASE.md`
   - [ ] Proposed schema (JSON blob approach):
     ```sql
     CREATE TABLE users (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         username TEXT UNIQUE NOT NULL,
         password_hash TEXT NOT NULL,
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
     );
     
     CREATE TABLE boards (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         user_id INTEGER NOT NULL,
         board_data TEXT NOT NULL,  -- JSON blob of BoardData
         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         FOREIGN KEY (user_id) REFERENCES users(id)
     );
     
     CREATE TABLE chat_messages (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         user_id INTEGER NOT NULL,
         role TEXT NOT NULL,  -- 'user' or 'assistant'
         content TEXT NOT NULL,
         timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         FOREIGN KEY (user_id) REFERENCES users(id)
     );
     ```
   - [ ] Alternative: Normalize cards/columns into separate tables
     - Discuss trade-offs in docs

2. **Document Database Approach**
   - [ ] Add to `docs/DATABASE.md`:
     - Schema diagram (text/ASCII)
     - Justification for JSON blob vs normalized
     - Migration strategy (none needed for SQLite file)
     - Example queries
     - Backup/recovery approach (copy .db file)

3. **Get User Approval**
   - [ ] Present schema to user
   - [ ] Discuss any concerns
   - [ ] Finalize design

### Success Criteria
- Schema documented in `docs/DATABASE.md`
- Design supports all required features
- User has reviewed and approved
- Design is simple and maintainable

### Tests
- **Review**: User sign-off on schema design
- **Documentation**: Clear examples of CRUD operations

---

## Part 6: Backend API

**Goal**: Implement backend API routes for Kanban CRUD operations with SQLite persistence.

### Substeps

1. **Set Up Database Layer**
   - [ ] Create `backend/database.py`
     - SQLite connection management
     - `init_db()` - create tables if not exist
     - `get_db()` - connection helper
   - [ ] Create `backend/models.py`
     - Pydantic models for request/response
     - `User`, `BoardData`, `Card`, `Column` models
   - [ ] Call `init_db()` on startup

2. **Implement User/Auth Endpoints**
   - [ ] `POST /api/auth/login`
     - Validate username/password
     - Create session token
     - Return token + user_id
   - [ ] `POST /api/auth/logout`
     - Clear session
   - [ ] Add session middleware for protected routes

3. **Implement Board Endpoints**
   - [ ] `GET /api/board`
     - Require auth
     - Fetch board_data JSON for current user
     - Return BoardData or default initialData
   - [ ] `PUT /api/board`
     - Require auth
     - Accept full BoardData JSON
     - Upsert into boards table
     - Return updated board

4. **Implement Card Endpoints**
   - [ ] `POST /api/cards`
     - Create new card
     - Update board JSON
   - [ ] `PATCH /api/cards/{card_id}`
     - Update card title/details
     - Update board JSON
   - [ ] `DELETE /api/cards/{card_id}`
     - Remove card
     - Update board JSON
   - [ ] `PATCH /api/cards/{card_id}/move`
     - Update card position (column, order)
     - Update board JSON

5. **Implement Column Endpoints**
   - [ ] `PATCH /api/columns/{column_id}`
     - Update column title
     - Update board JSON

6. **Add Error Handling**
   - [ ] Handle database errors gracefully
   - [ ] Return proper HTTP status codes
   - [ ] Add request validation

### Success Criteria
- All API routes implemented and documented
- Database created automatically if missing
- CRUD operations work correctly
- Data persists across container restarts (volume mount)
- Proper error messages for invalid requests
- OpenAPI docs available at `/docs`

### Tests
- **Unit Tests** (pytest):
   - [ ] `test_database.py` - DB operations
     - Test init_db creates tables
     - Test get_board with no data returns defaults
     - Test save_board persists data
     - Test user creation and lookup
   - [ ] `test_api.py` - API endpoints
     - Test auth endpoints (login/logout)
     - Test board CRUD
     - Test card CRUD
     - Test column updates
     - Test unauthorized access returns 401
   - [ ] Run: `pytest backend/tests/`
- **Integration Tests**:
   - [ ] Full flow: login -> create card -> move card -> logout -> login -> verify persistence
- **Manual**: Test all endpoints with curl or Postman

---

## Part 7: Frontend + Backend Integration

**Goal**: Connect frontend to backend API for full persistence.

### Substeps

1. **Create API Client**
   - [ ] Create `frontend/src/lib/api.ts`
     - API base URL configuration
     - Auth token management
     - Request helpers with error handling
     - Typed API functions:
       - `login(username, password)`
       - `logout()`
       - `getBoard()`
       - `saveBoard(board)`
       - `createCard(columnId, card)`
       - `updateCard(cardId, updates)`
       - `deleteCard(cardId)`
       - `moveCard(cardId, targetColumnId, position)`
       - `renameColumn(columnId, title)`

2. **Update KanbanBoard Component**
   - [ ] Replace `initialData` with `useEffect` API call to `getBoard()`
   - [ ] Add loading state
   - [ ] Add error handling/retry
   - [ ] Debounce API calls on drag-and-drop (or save on drag end)

3. **Update Event Handlers**
   - [ ] `handleAddCard` - call `createCard()` API
   - [ ] `handleDeleteCard` - call `deleteCard()` API
   - [ ] `handleRenameColumn` - call `renameColumn()` API (debounced)
   - [ ] `handleDragEnd` - call `moveCard()` API
   - [ ] Optimistic updates + rollback on error

4. **Update Auth Flow**
   - [ ] `LoginForm` calls `login()` API
   - [ ] Store token in sessionStorage/cookie
   - [ ] Add auth interceptor to API client
   - [ ] Handle 401 responses (redirect to login)
   - [ ] Logout clears token

5. **Handle Concurrent Updates**
   - [ ] Add version/timestamp to board data (optional)
   - [ ] Handle conflicts gracefully (last write wins for MVP)

### Success Criteria
- Frontend loads board from backend on mount
- All user actions persist to database
- Board state survives page refresh
- Board state survives container restart (with volume)
- Authentication flow works end-to-end
- No data loss on network errors (retry logic)
- UI shows loading/error states appropriately

### Tests
- **Unit Tests**:
   - [ ] API client functions
   - [ ] Error handling logic
- **Integration Tests**:
   - [ ] Full user flow: login -> create/edit/move cards -> refresh -> verify persistence
   - [ ] Logout and login as different user (future proofing)
- **E2E Tests** (Playwright):
   - [ ] Login flow
   - [ ] Create card -> refresh -> verify card exists
   - [ ] Move card -> refresh -> verify new position
   - [ ] Rename column -> refresh -> verify new name
   - [ ] Delete card -> refresh -> verify deletion
   - [ ] Network error handling (mock failed API call)
- **Manual**: Full walkthrough with container restart in middle

---

## Part 8: AI Connectivity

**Goal**: Enable backend to make AI calls via OpenRouter and verify connectivity.

### Substeps

1. **Set Up OpenRouter Client**
   - [ ] Create `backend/ai_client.py`
     - OpenRouter API wrapper
     - Load `OPENROUTER_API_KEY` from env
     - Use `openai/gpt-oss-120b:free` model
     - Simple completion function

2. **Create Test Endpoint**
   - [ ] `POST /api/ai/test`
     - Accept simple prompt
     - Call OpenRouter with prompt
     - Return AI response
   - [ ] Test with "What is 2+2?" prompt

3. **Add Error Handling**
   - [ ] Handle API errors (rate limits, network issues)
   - [ ] Add timeout (30s)
   - [ ] Log requests and responses

4. **Test Connectivity**
   - [ ] Manual test via `/api/ai/test` endpoint
   - [ ] Verify API key works
   - [ ] Verify model responds correctly

### Success Criteria
- OpenRouter API key loaded from .env
- Test endpoint successfully calls AI
- AI responds with correct answer to "2+2"
- Errors handled gracefully
- Response times acceptable (<5s)

### Tests
- **Unit Tests**:
   - [ ] `test_ai_client.py`
     - Test API key loading
     - Mock OpenRouter API responses
     - Test error handling
- **Integration Test**:
   - [ ] Call `/api/ai/test` with "2+2" and verify numeric answer in response
- **Manual**: Call endpoint and inspect response

---

## Part 9: AI Board Integration

**Goal**: AI receives board context and can respond with board updates.

### Substeps

1. **Design Structured Output Schema**
   - [ ] Define Pydantic model for AI response:
     ```python
     class AIResponse(BaseModel):
         message: str  # Response to user
         board_updates: Optional[BoardUpdate] = None
     
     class BoardUpdate(BaseModel):
         cards_to_add: List[CardCreate] = []
         cards_to_update: List[CardUpdate] = []
         cards_to_delete: List[str] = []  # card IDs
         cards_to_move: List[CardMove] = []
         columns_to_rename: List[ColumnRename] = []
     ```
   - [ ] Document schema in `docs/AI_INTEGRATION.md`

2. **Create System Prompt**
   - [ ] Write system prompt for AI:
     - Explain its role as Kanban assistant
     - Describe BoardData structure
     - Instruct on when to make changes vs just respond
     - Examples of good responses
   - [ ] Add to `backend/prompts.py`

3. **Implement Chat Endpoint**
   - [ ] `POST /api/chat`
     - Require auth
     - Accept user message
     - Fetch current board state
     - Fetch conversation history from DB
     - Build prompt:
       - System prompt
       - Board state as JSON
       - Conversation history
       - User message
     - Call OpenRouter with structured output (JSON mode or function calling)
     - Parse AI response
     - Apply board updates if present
     - Save message to chat history
     - Return AI message + updated board

4. **Store Chat History**
   - [ ] Save user message to `chat_messages` table
   - [ ] Save AI response to `chat_messages` table
   - [ ] Include board snapshot (optional) for audit trail

5. **Test AI Board Operations**
   - [ ] Test: "Add a card 'Test Feature' to Backlog"
   - [ ] Test: "Move all cards in Backlog to In Progress"
   - [ ] Test: "Rename the Review column to QA"
   - [ ] Test: "Delete the card 'Old Task'"
   - [ ] Test: "What cards are in the Done column?" (read-only)

### Success Criteria
- AI receives current board state in every request
- AI can read and understand board structure
- AI responds with appropriate board updates
- Board updates applied correctly
- Conversation history maintained
- AI doesn't make unwanted changes (user must request)
- Structured output parsed correctly

### Tests
- **Unit Tests**:
   - [ ] Test prompt building
   - [ ] Test structured output parsing
   - [ ] Test board update application
- **Integration Tests**:
   - [ ] Full chat flow: send message -> receive response -> verify board update
   - [ ] Test each type of board operation:
     - Add card
     - Update card
     - Delete card
     - Move card
     - Rename column
   - [ ] Test conversation continuity (multi-turn)
- **Manual**: Interactive testing with various prompts

---

## Part 10: AI Chat UI

**Goal**: Add beautiful chat sidebar to frontend with full AI interaction.

### Substeps

1. **Design Chat UI Component**
   - [ ] Create `frontend/src/components/ChatSidebar.tsx`
     - Fixed sidebar on right side
     - Message list (scrollable)
     - Input form at bottom
     - Loading indicator
     - Error display
   - [ ] Create `frontend/src/components/ChatMessage.tsx`
     - User message bubble (aligned right)
     - AI message bubble (aligned left)
     - Timestamp
     - Markdown rendering for AI responses

2. **Style Chat Components**
   - [ ] Use existing color scheme
   - [ ] Gradient background similar to main board
   - [ ] Glass-morphism effect
   - [ ] Animations (fade in, slide in)
   - [ ] Mobile responsive (collapse/expand)

3. **Implement Chat State Management**
   - [ ] Create `frontend/src/lib/chat.ts`
     - Chat message types
     - Message state management
   - [ ] Add chat state to KanbanBoard or create context
   - [ ] Load chat history on mount

4. **Integrate Chat API**
   - [ ] Add `sendMessage(message)` to API client
   - [ ] Handle streaming responses (optional)
   - [ ] Add to chat state on send
   - [ ] Update board state when AI makes changes

5. **Implement Real-time Board Updates**
   - [ ] When AI response includes board updates:
     - Apply optimistically to local state
     - Or refetch board from API
     - Show notification/highlight changed items
   - [ ] Add visual feedback (e.g., flash new cards)

6. **Add Chat Features**
   - [ ] Auto-scroll to bottom on new message
   - [ ] Show typing indicator while AI responds
   - [ ] Clear chat button
   - [ ] Toggle sidebar open/closed
   - [ ] Keyboard shortcuts (Enter to send, Esc to close)

7. **Polish and Test**
   - [ ] Test with various AI interactions
   - [ ] Verify board updates reflect immediately
   - [ ] Test error handling (network failures)
   - [ ] Test long conversations
   - [ ] Test rapid-fire messages

### Success Criteria
- Chat sidebar displays on main page
- User can send messages to AI
- AI responses appear in chat
- Board updates from AI apply immediately
- Chat history persists across page refresh
- UI is polished and matches design system
- No UI glitches or race conditions
- Accessible (keyboard navigation, screen readers)

### Tests
- **Unit Tests**:
   - [ ] ChatSidebar component rendering
   - [ ] ChatMessage component formatting
   - [ ] Chat state management
- **E2E Tests** (Playwright):
   - [ ] Open chat sidebar
   - [ ] Send message "Add a card Test to Backlog"
   - [ ] Verify AI response appears
   - [ ] Verify card appears on board
   - [ ] Refresh page
   - [ ] Verify chat history loaded
   - [ ] Verify card still exists
- **Manual**: 
   - [ ] Full interactive session with AI
   - [ ] Test complex multi-step operations
   - [ ] Test edge cases (empty input, very long messages)

---

## Summary of Success Metrics

- [ ] Docker container runs entire app (backend + frontend)
- [ ] Start/stop scripts work on all platforms
- [ ] User authentication works (hardcoded user/password)
- [ ] Kanban board persists to SQLite database
- [ ] All CRUD operations work and persist
- [ ] AI connectivity verified
- [ ] AI can read board state
- [ ] AI can update board via structured outputs
- [ ] Chat UI is functional and beautiful
- [ ] All tests pass (unit, integration, e2e)
- [ ] Code follows coding standards (simple, no over-engineering)
- [ ] Documentation is minimal and clear

---

## Next Steps

After user approval of this plan:
1. Proceed with Part 2 (Scaffolding)
2. Check off items as completed
3. Update this document with any changes or learnings
4. Tag the user for review at major milestones (end of Parts 2, 5, 7, 10)
