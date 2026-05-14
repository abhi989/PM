"use client";

import { useMemo, useState, useEffect } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { ChatSidebar } from "@/components/ChatSidebar";
import { moveCard, type BoardData } from "@/lib/kanban";
import * as api from "@/lib/api";

type KanbanBoardProps = {
  onLogout?: () => void;
};

export const KanbanBoard = ({ onLogout }: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);

  useEffect(() => {
    loadBoard();
  }, []);

  const loadBoard = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const boardData = await api.getBoard();
      setBoard(boardData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load board");
      if (err instanceof Error && err.message.includes("401")) {
        onLogout?.();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const cardsById = useMemo(() => board?.cards || {}, [board?.cards]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id || !board) {
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;

    const previousBoard = board;
    const updatedColumns = moveCard(board.columns, activeId, overId);
    
    setBoard({
      ...board,
      columns: updatedColumns,
    });

    try {
      const targetColumn = updatedColumns.find((col) =>
        col.cardIds.includes(activeId)
      );
      if (targetColumn) {
        const position = targetColumn.cardIds.indexOf(activeId);
        const newBoard = await api.moveCard(activeId, targetColumn.id, position);
        setBoard(newBoard);
      }
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to move card");
    }
  };

  const handleRenameColumn = async (columnId: string, title: string) => {
    if (!board) return;

    const previousBoard = board;
    setBoard({
      ...board,
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    });

    try {
      const newBoard = await api.updateColumnTitle(columnId, title);
      setBoard(newBoard);
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to update column");
    }
  };

  const handleAddCard = async (columnId: string, title: string, details: string) => {
    try {
      const newBoard = await api.createCard(columnId, title, details || "No details yet.");
      setBoard(newBoard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create card");
    }
  };

  const handleDeleteCard = async (columnId: string, cardId: string) => {
    if (!board) return;

    const previousBoard = board;
    setBoard({
      ...board,
      cards: Object.fromEntries(
        Object.entries(board.cards).filter(([id]) => id !== cardId)
      ),
      columns: board.columns.map((column) =>
        column.id === columnId
          ? {
              ...column,
              cardIds: column.cardIds.filter((id) => id !== cardId),
            }
          : column
      ),
    });

    try {
      const newBoard = await api.deleteCard(cardId);
      setBoard(newBoard);
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to delete card");
    }
  };

  const handleBoardUpdate = (updatedBoard: api.BoardData) => {
    setBoard(updatedBoard);
  };

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  if (isLoading) {
    return (
      <div className="relative min-h-screen overflow-hidden">
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-center">
            <div className="mb-4 inline-block h-12 w-12 animate-spin rounded-full border-4 border-[var(--primary-blue)] border-t-transparent"></div>
            <p className="text-sm text-[var(--gray-text)]">Loading board...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="relative min-h-screen overflow-hidden">
        <div className="flex min-h-screen items-center justify-center px-6">
          <div className="w-full max-w-md rounded-[32px] border border-red-200 bg-white/80 p-8 text-center shadow-[var(--shadow)] backdrop-blur">
            <p className="text-lg font-semibold text-red-600">Error</p>
            <p className="mt-2 text-sm text-[var(--gray-text)]">{error}</p>
            <button
              onClick={loadBoard}
              className="mt-4 rounded-full bg-[var(--secondary-purple)] px-6 py-2 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!board) {
    return null;
  }

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main className="relative mx-auto flex min-h-screen w-full max-w-[1800px] flex-col gap-6 px-6 pb-10 pt-6 2xl:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--stroke)] bg-white/80 px-6 py-4 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--primary-blue)] to-[var(--secondary-purple)] text-white shadow-md">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="18" rx="1.5" />
                <rect x="14" y="3" width="7" height="12" rx="1.5" />
              </svg>
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold leading-tight text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="text-xs text-[var(--gray-text)]">
                {board.columns.reduce((sum, c) => sum + c.cardIds.length, 0)} cards across {board.columns.length} columns
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsChatOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
              aria-label="Open AI chat"
              title="AI Assistant"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>AI Chat</span>
            </button>
            {onLogout && (
              <button
                onClick={onLogout}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--stroke)] bg-white text-[var(--gray-text)] transition hover:border-[var(--navy-dark)] hover:text-[var(--navy-dark)]"
                aria-label="Logout"
                title="Logout"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </button>
            )}
          </div>
        </header>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onDeleteCard={handleDeleteCard}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>

      <ChatSidebar
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        onBoardUpdate={handleBoardUpdate}
      />
    </div>
  );
};
