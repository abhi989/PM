"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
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
import { BoardSwitcher } from "@/components/BoardSwitcher";
import { CardEditModal } from "@/components/CardEditModal";
import { AddColumnTile } from "@/components/AddColumnTile";
import { BoardFilters } from "@/components/BoardFilters";
import { moveCard, type BoardData, type CardMeta } from "@/lib/kanban";
import {
  emptyFilters,
  collectAssignees,
  visibleCardIds,
  type CardFilters,
} from "@/lib/filters";
import * as api from "@/lib/api";

type KanbanBoardProps = {
  onLogout?: () => void;
};

export const KanbanBoard = ({ onLogout }: KanbanBoardProps) => {
  const [boards, setBoards] = useState<api.BoardSummary[]>([]);
  const [currentBoardId, setCurrentBoardId] = useState<number | null>(null);
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [filters, setFilters] = useState<CardFilters>(emptyFilters);
  const username = typeof window !== "undefined" ? api.getCurrentUsername() : null;

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof Error && err.message.includes("401")) {
        onLogout?.();
        return true;
      }
      return false;
    },
    [onLogout]
  );

  const refreshBoards = useCallback(async () => {
    try {
      const list = await api.getBoards();
      setBoards(list);
      return list;
    } catch (err) {
      handleAuthError(err);
      return [];
    }
  }, [handleAuthError]);

  useEffect(() => {
    const init = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const list = await api.getBoards();
        setBoards(list);
        if (list.length > 0) {
          setCurrentBoardId(list[0].id);
        } else {
          setIsLoading(false);
        }
      } catch (err) {
        if (!handleAuthError(err)) {
          setError(err instanceof Error ? err.message : "Failed to load boards");
        }
        setIsLoading(false);
      }
    };
    init();
  }, [handleAuthError]);

  useEffect(() => {
    if (currentBoardId === null) return;
    let cancelled = false;
    const load = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const boardData = await api.getBoard(currentBoardId);
        if (!cancelled) setBoard(boardData);
      } catch (err) {
        if (!cancelled && !handleAuthError(err)) {
          setError(err instanceof Error ? err.message : "Failed to load board");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [currentBoardId, handleAuthError]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const cardsById = useMemo(() => board?.cards || {}, [board?.cards]);

  const handleSelectBoard = (boardId: number) => {
    if (boardId !== currentBoardId) {
      setCurrentBoardId(boardId);
    }
  };

  const handleCreateBoard = async (name: string) => {
    try {
      const created = await api.createBoard(name);
      await refreshBoards();
      setCurrentBoardId(created.id);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err instanceof Error ? err.message : "Failed to create board");
      }
    }
  };

  const handleRenameBoard = async (boardId: number, name: string) => {
    try {
      await api.renameBoard(boardId, name);
      await refreshBoards();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err instanceof Error ? err.message : "Failed to rename board");
      }
    }
  };

  const handleDeleteBoard = async (boardId: number) => {
    try {
      await api.deleteBoard(boardId);
      const list = await refreshBoards();
      if (boardId === currentBoardId) {
        setCurrentBoardId(list.length > 0 ? list[0].id : null);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err instanceof Error ? err.message : "Failed to delete board");
      }
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id || !board || currentBoardId === null) {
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
        const newBoard = await api.moveCard(
          currentBoardId,
          activeId,
          targetColumn.id,
          position
        );
        setBoard(newBoard);
      }
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to move card");
    }
  };

  const handleRenameColumn = async (columnId: string, title: string) => {
    if (!board || currentBoardId === null) return;

    const previousBoard = board;
    setBoard({
      ...board,
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    });

    try {
      const newBoard = await api.updateColumnTitle(currentBoardId, columnId, title);
      setBoard(newBoard);
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to update column");
    }
  };

  const handleAddCard = async (
    columnId: string,
    title: string,
    details: string,
    meta: CardMeta
  ) => {
    if (currentBoardId === null) return;
    try {
      const newBoard = await api.createCard(
        currentBoardId,
        columnId,
        title,
        details || "No details yet.",
        meta
      );
      setBoard(newBoard);
      refreshBoards();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create card");
    }
  };

  const handleDeleteCard = async (columnId: string, cardId: string) => {
    if (!board || currentBoardId === null) return;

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
      const newBoard = await api.deleteCard(currentBoardId, cardId);
      setBoard(newBoard);
      refreshBoards();
    } catch (err) {
      setBoard(previousBoard);
      setError(err instanceof Error ? err.message : "Failed to delete card");
    }
  };

  const handleCreateColumn = async (title: string) => {
    if (currentBoardId === null) return;
    try {
      const newBoard = await api.createColumn(currentBoardId, title);
      setBoard(newBoard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add column");
    }
  };

  const handleSetWipLimit = async (columnId: string, wipLimit: number | null) => {
    if (currentBoardId === null) return;
    try {
      const newBoard = await api.setColumnWipLimit(currentBoardId, columnId, wipLimit);
      setBoard(newBoard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set WIP limit");
    }
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!board || currentBoardId === null) return;
    const column = board.columns.find((c) => c.id === columnId);
    const count = column?.cardIds.length ?? 0;
    const message =
      count > 0
        ? `Delete this column and its ${count} card${count === 1 ? "" : "s"}?`
        : "Delete this column?";
    if (!window.confirm(message)) return;
    try {
      const newBoard = await api.deleteColumn(currentBoardId, columnId);
      setBoard(newBoard);
      refreshBoards();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete column");
    }
  };

  const handleUpdateCard = async (
    cardId: string,
    updates: { title: string; details: string } & CardMeta
  ) => {
    if (currentBoardId === null) return;
    const newBoard = await api.updateCard(currentBoardId, cardId, updates);
    setBoard(newBoard);
  };

  const handleBoardUpdate = (updatedBoard: api.BoardData) => {
    setBoard(updatedBoard);
    refreshBoards();
  };

  const activeCard = activeCardId ? cardsById[activeCardId] : null;
  const editingCard = editingCardId ? cardsById[editingCardId] ?? null : null;

  const assignees = useMemo(
    () => (board ? collectAssignees(board) : []),
    [board]
  );
  const filteredColumns = useMemo(() => {
    if (!board) return [];
    return board.columns.map((column) => ({
      column,
      cards: visibleCardIds(board, column.cardIds, filters).map(
        (id) => board.cards[id]
      ),
    }));
  }, [board, filters]);
  const totalCount = board ? Object.keys(board.cards).length : 0;
  const matchCount = filteredColumns.reduce((sum, c) => sum + c.cards.length, 0);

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
              onClick={() => {
                if (currentBoardId !== null) {
                  setCurrentBoardId(currentBoardId);
                }
                setError(null);
                refreshBoards();
              }}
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
            <div className="ml-2">
              <BoardSwitcher
                boards={boards}
                currentBoardId={currentBoardId}
                onSelect={handleSelectBoard}
                onCreate={handleCreateBoard}
                onRename={handleRenameBoard}
                onDelete={handleDeleteBoard}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {username && (
              <span className="hidden text-sm text-[var(--gray-text)] sm:inline">
                Signed in as <span className="font-semibold text-[var(--navy-dark)]">{username}</span>
              </span>
            )}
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

        <BoardFilters
          filters={filters}
          assignees={assignees}
          onChange={setFilters}
          matchCount={matchCount}
          totalCount={totalCount}
        />

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {filteredColumns.map(({ column, cards }) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={cards}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onDeleteCard={handleDeleteCard}
                onEditCard={setEditingCardId}
                onDeleteColumn={handleDeleteColumn}
                onSetWipLimit={handleSetWipLimit}
                canDeleteColumn={board.columns.length > 1}
              />
            ))}
            <AddColumnTile onAdd={handleCreateColumn} />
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
        boardId={currentBoardId}
      />

      <CardEditModal
        card={editingCard}
        onClose={() => setEditingCardId(null)}
        onSave={handleUpdateCard}
      />
    </div>
  );
};
