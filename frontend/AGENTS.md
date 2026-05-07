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
│   ├── page.tsx          # Main page (client component, mounts KanbanBoard)
│   ├── globals.css       # CSS variables and Tailwind imports
│   └── favicon.ico
├── components/
│   ├── KanbanBoard.tsx          # Main board container with DnD logic
│   ├── KanbanColumn.tsx         # Individual column with droppable area
│   ├── KanbanCard.tsx           # Draggable card component
│   ├── KanbanCardPreview.tsx   # Preview shown while dragging
│   ├── NewCardForm.tsx          # Form to add new cards
│   └── KanbanBoard.test.tsx    # Unit tests
├── lib/
│   ├── kanban.ts         # Data types, initial data, business logic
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
page.tsx (client component with mount guard)
└── KanbanBoard (client component)
    ├── DndContext (drag-and-drop provider)
    │   ├── KanbanColumn (droppable area) × 5
    │   │   ├── SortableContext
    │   │   │   └── KanbanCard (draggable) × N
    │   │   └── NewCardForm
    │   └── DragOverlay
    │       └── KanbanCardPreview
```

### Key Features

1. **Drag and Drop**
   - Cards can be dragged between columns
   - Cards can be reordered within a column
   - Drop zones highlight on hover
   - Smooth animations with CSS transitions

2. **Column Management**
   - 5 fixed columns: Backlog, Discovery, In Progress, Review, Done
   - Column titles are editable inline
   - Card counts displayed for each column

3. **Card Management**
   - Add new cards via form at bottom of each column
   - Delete cards with "Remove" button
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
- State shape matches `BoardData` type
- Uses `useState` with initialData
- All mutations handled via event handlers:
  - `handleDragStart` / `handleDragEnd` - drag and drop
  - `handleRenameColumn` - column title changes
  - `handleAddCard` - new card creation
  - `handleDeleteCard` - card deletion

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

### Known Issues / Notes

1. **Hydration Fix**: `page.tsx` uses a client-only mount guard (`useState` + `useEffect`) to prevent SSR hydration mismatches from @dnd-kit's dynamic ARIA IDs.

2. **No Backend**: All data is ephemeral (in-memory). Refreshing the page resets to `initialData`.

3. **No Authentication**: No login/logout flow yet.

4. **No AI Chat**: No AI sidebar yet.

5. **ID Generation**: Uses client-side random IDs. Will need server-side ID generation when connected to backend.

## Integration Points for Backend

When integrating with the FastAPI backend, these areas will need changes:

1. **Data Loading**: Replace `initialData` with API call to `GET /api/board/{user_id}`
2. **Card Operations**: 
   - Add: `POST /api/cards`
   - Update: `PATCH /api/cards/{card_id}`
   - Delete: `DELETE /api/cards/{card_id}`
3. **Column Operations**:
   - Rename: `PATCH /api/columns/{column_id}`
4. **Drag & Drop**: 
   - Update card position: `PATCH /api/cards/{card_id}/move`
5. **Authentication**:
   - Add login page/modal before showing board
   - Store user token/session
6. **AI Chat**:
   - Add sidebar component
   - WebSocket or polling for AI responses
   - API call to `POST /api/chat`

## Build Process

- **Development**: `npm run dev` (Next.js dev server on port 3000)
- **Production Build**: `npm run build` (generates static export in `.next/`)
- **Static Export**: Will need `output: 'export'` in `next.config.ts` to serve from FastAPI
