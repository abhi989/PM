# Frontend Kanban Board - Existing Implementation

## Overview

This is a fully functional NextJS 16 frontend demo of a Kanban board with drag-and-drop functionality. It currently runs as a standalone client-side app with no backend integration.

## Tech Stack

- **Framework**: Next.js 16.1.6 (App Router)
- **React**: 19.2.3
- **TypeScript**: 5.x
- **Styling**: Tailwind CSS 4 with custom CSS variables
- **Drag & Drop**: @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities
- **Testing**: Vitest (unit) + Playwright (e2e)
- **Fonts**: Space Grotesk (display), Manrope (body)

## Architecture

### File Structure

```
src/
├── app/
│   ├── layout.tsx         # Root layout with fonts and metadata
│   ├── page.tsx          # Main page with auth and KanbanBoard
│   ├── globals.css       # CSS variables and Tailwind imports
│   └── favicon.ico
├── components/
│   ├── KanbanBoard.tsx          # Main board container with DnD logic
│   ├── KanbanColumn.tsx         # Individual column with droppable area
│   ├── KanbanCard.tsx           # Draggable card component
│   ├── KanbanCardPreview.tsx   # Preview shown while dragging
│   ├── NewCardForm.tsx          # Form to add new cards
│   ├── LoginForm.tsx            # Authentication form
│   ├── ChatSidebar.tsx          # AI chat interface (slide-in)
│   ├── ChatMessage.tsx          # Individual chat message bubble
│   └── KanbanBoard.test.tsx    # Unit tests
├── lib/
│   ├── kanban.ts         # Data types, initial data, business logic
│   ├── api.ts            # Backend API client with auth
│   └── kanban.test.ts    # Unit tests for business logic
└── test/
    ├── setup.ts          # Vitest setup with testing-library
    └── vitest.d.ts       # Type definitions for Vitest

tests/
└── (e2e tests placeholder)
```

### Data Model

Defined in `src/lib/kanban.ts`:

```typescript
Card = {
  id: string
  title: string
  details: string
}

Column = {
  id: string
  title: string
  cardIds: string[]  // References to cards
}

BoardData = {
  columns: Column[]
  cards: Record<string, Card>  // Map of card ID to Card
}
```

The board uses a normalized structure: columns store card IDs, and cards are stored in a flat map.

### Component Hierarchy

```
page.tsx (client component with auth guard)
├── LoginForm (shown when not authenticated)
└── KanbanBoard (shown when authenticated)
    ├── DndContext (drag-and-drop provider)
    │   ├── KanbanColumn (droppable area) × 5
    │   │   ├── SortableContext
    │   │   │   └── KanbanCard (draggable) × N
    │   │   └── NewCardForm
    │   └── DragOverlay
    │       └── KanbanCardPreview
    └── ChatSidebar (slide-in from right)
        ├── ChatMessage (user) × N
        └── ChatMessage (assistant) × N
```

### Key Features

1. **Authentication**
   - Login form with username/password
   - Session stored in sessionStorage
   - Automatic token management
   - Logout functionality

2. **Drag and Drop**
   - Cards can be dragged between columns
   - Cards can be reordered within a column
   - Drop zones highlight on hover
   - Smooth animations with CSS transitions
   - Optimistic updates with rollback on error

3. **Column Management**
   - 5 fixed columns: Backlog, Discovery, In Progress, Review, Done
   - Column titles are editable inline
   - Card counts displayed for each column
   - Persists to backend API

4. **Card Management**
   - Add new cards via form at bottom of each column
   - Delete cards with "Remove" button
   - All changes persist to backend
   - Optimistic updates for responsiveness

5. **AI Chat Assistant**
   - Slide-in sidebar from right (400px width)
   - Natural language interface
   - Real-time board updates from AI
   - Conversation history maintained
   - Loading indicator during AI processing
   - Error handling with retry
   - Keyboard shortcuts (Enter to send, Esc to close)
   - Auto-scroll to latest message
   - Empty state with helpful prompts
   - Cards display title and details
   - Each card has test ID for e2e testing

4. **UI/UX**
   - Modern glass-morphism design with backdrop blur
   - Gradient background accents (blue/purple radial gradients)
   - Responsive layout with CSS grid
   - Accessible (ARIA labels, keyboard support via @dnd-kit)
   - Custom color scheme via CSS variables

### Color Scheme (CSS Variables)

```css
--accent-yellow: #ecad0a      /* accent lines, highlights */
--primary-blue: #209dd7       /* links, key sections */
--secondary-purple: #753991   /* submit buttons */
--navy-dark: #032147          /* main headings */
--gray-text: #888888          /* supporting text */
--surface: #f7f8fb            /* page background */
--surface-strong: #ffffff     /* card/column backgrounds */
--stroke: rgba(3,33,71,0.08)  /* borders */
--shadow: 0 18px 40px...      /* elevation shadows */
```

### State Management

- Local React state in `KanbanBoard` component
- No global state management (no Redux/Zustand)
- State shape matches `BoardData` type from backend
- Board data loaded from backend API on mount
- Chat state managed in `ChatSidebar` component
- All mutations handled via event handlers:
  - `handleDragStart` / `handleDragEnd` - drag and drop
  - `handleRenameColumn` - column title changes
  - `handleAddCard` - new card creation
  - `handleDeleteCard` - card deletion
  - `handleBoardUpdate` - updates from AI chat

### Business Logic

In `src/lib/kanban.ts`:

- `moveCard(columns, activeId, overId)` - Pure function for drag-and-drop logic
  - Handles within-column reordering
  - Handles cross-column moves
  - Handles dropping on column vs dropping on card
  
- `createId(prefix)` - Generates unique IDs using Math.random() + Date.now()
  - Note: This caused SSR hydration issues (now fixed by client-only rendering)

### Testing

1. **Unit Tests** (Vitest + React Testing Library)
   - `src/components/KanbanBoard.test.tsx` - Component behavior
   - `src/lib/kanban.test.ts` - Business logic (moveCard function)
   - Run: `npm run test:unit`

2. **E2E Tests** (Playwright)
   - Configured to run dev server on port 3000
   - Run: `npm run test:e2e`
   - Config in `playwright.config.ts`

### Implementation Notes

1. **Hydration Fix**: `page.tsx` uses a client-only mount guard (`useState` + `useEffect`) to prevent SSR hydration mismatches from @dnd-kit's dynamic ARIA IDs.

2. **Backend Integration**: ✓ Complete
   - All data persists to SQLite via FastAPI backend
   - Board state synced with backend on every operation
   - Optimistic updates with rollback on error

3. **Authentication**: ✓ Complete
   - Login form with hardcoded credentials (MVP)
   - Session token stored in sessionStorage
   - Automatic token management in API client
   - Logout functionality

4. **AI Chat**: ✓ Complete
   - Slide-in sidebar with chat interface
   - Natural language board management
   - Real-time board updates from AI
   - Conversation history maintained

5. **ID Generation**: Server-side IDs generated by backend using `secrets.token_hex()`

## Backend Integration (Complete)

The frontend is fully integrated with the FastAPI backend:

1. **Data Loading**: ✓ Implemented
   - `GET /api/board` loads user's board on mount
   - Loading states with spinner
   - Error handling with retry button

2. **Card Operations**: ✓ Implemented
   - Add: `POST /api/cards`
   - Update: `PATCH /api/cards/{card_id}`
   - Delete: `DELETE /api/cards/{card_id}`
   - Move: `PATCH /api/cards/{card_id}/move`

3. **Column Operations**: ✓ Implemented
   - Rename: `PATCH /api/columns/{column_id}`

4. **Authentication**: ✓ Implemented
   - Login form with `POST /api/auth/login`
   - Logout with `POST /api/auth/logout`
   - Token stored in sessionStorage
   - Automatic token inclusion in all requests
   - 401 handling redirects to login

5. **AI Chat**: ✓ Implemented
   - ChatSidebar component with slide-in animation
   - `POST /api/chat` for natural language requests
   - Real-time board updates from AI responses
   - Conversation history maintained
   - Loading states and error handling

### API Client (`src/lib/api.ts`)

Complete TypeScript client with:
- `apiRequest<T>` - Generic request wrapper with auth
- `login()`, `logout()`, `getCurrentUser()`
- `getBoard()`, `updateBoard()`
- `createCard()`, `updateCard()`, `deleteCard()`, `moveCard()`
- `updateColumnTitle()`
- `sendChatMessage()`
- Error handling with `ApiError` class
- Automatic token management

## New Components (Parts 4-10)

### LoginForm.tsx
- Simple authentication form
- Username and password inputs
- Error message display
- Styled with color scheme (purple submit button)
- Controlled inputs with React state

### ChatSidebar.tsx
- Slide-in sidebar from right (400px wide)
- Fixed positioning with z-index layering
- Backdrop overlay with blur effect
- Message list with auto-scroll
- Input form at bottom
- Loading indicator (animated dots)
- Error display with inline messages
- Empty state with helpful prompt
- Keyboard shortcuts (Enter to send, Esc to close)
- Auto-focus on input when opened
- Props:
  - `isOpen: boolean` - Controls visibility
  - `onClose: () => void` - Close callback
  - `onBoardUpdate: (board: BoardData) => void` - Board update callback

### ChatMessage.tsx
- Message bubble component
- User messages: Right-aligned, purple background
- AI messages: Left-aligned, white background
- Rounded corners with asymmetric radius (speech bubble effect)
- Word wrapping for long messages
- Whitespace preservation for formatting
- Props:
  - `role: "user" | "assistant"` - Message sender
  - `content: string` - Message text

## Build Process

- **Development**: `npm run dev` (Next.js dev server on port 3000)
- **Production Build**: `npm run build` (generates static export in `out/`)
- **Static Export**: ✓ Configured with `output: 'export'` in `next.config.ts`
- **Docker Integration**: Frontend built in multi-stage Docker build and served by FastAPI
