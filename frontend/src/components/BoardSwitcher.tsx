"use client";

import { useState, useRef, useEffect } from "react";
import type { BoardSummary } from "@/lib/api";

type BoardSwitcherProps = {
  boards: BoardSummary[];
  currentBoardId: number | null;
  onSelect: (boardId: number) => void;
  onCreate: (name: string) => Promise<void>;
  onRename: (boardId: number, name: string) => Promise<void>;
  onDelete: (boardId: number) => Promise<void>;
};

export const BoardSwitcher = ({
  boards,
  currentBoardId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: BoardSwitcherProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renameValue, setRenameValue] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const current = boards.find((b) => b.id === currentBoardId) ?? null;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsRenaming(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      await onCreate(name);
      setNewName("");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    const name = renameValue.trim();
    if (!name || !current || busy) return;
    setBusy(true);
    try {
      await onRename(current.id, name);
      setIsRenaming(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!current || busy) return;
    if (!window.confirm(`Delete board "${current.name}"? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    try {
      await onDelete(current.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setIsOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg border border-[var(--stroke)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy-dark)] shadow-sm transition hover:border-[var(--primary-blue)]"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="18" rx="1.5" />
          <rect x="14" y="3" width="7" height="12" rx="1.5" />
        </svg>
        <span className="max-w-[180px] truncate">{current?.name ?? "Select board"}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && (
        <div
          className="absolute left-0 z-50 mt-2 w-72 rounded-xl border border-[var(--stroke)] bg-white p-2 shadow-[var(--shadow)]"
          role="listbox"
        >
          <div className="max-h-64 overflow-y-auto">
            {boards.map((board) => (
              <button
                key={board.id}
                role="option"
                aria-selected={board.id === currentBoardId}
                onClick={() => {
                  onSelect(board.id);
                  setIsOpen(false);
                  setIsRenaming(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[var(--surface)] ${
                  board.id === currentBoardId
                    ? "bg-[var(--surface)] font-semibold text-[var(--navy-dark)]"
                    : "text-[var(--gray-text)]"
                }`}
              >
                <span className="truncate">{board.name}</span>
                <span className="ml-2 shrink-0 text-xs text-[var(--gray-text)]">
                  {board.card_count} {board.card_count === 1 ? "card" : "cards"}
                </span>
              </button>
            ))}
          </div>

          <div className="my-2 border-t border-[var(--stroke)]" />

          {current && (
            <div className="px-1 pb-2">
              {isRenaming ? (
                <div className="flex gap-1">
                  <input
                    aria-label="Rename board"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleRename()}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--stroke)] px-2 py-1.5 text-sm outline-none focus:border-[var(--primary-blue)]"
                    autoFocus
                  />
                  <button
                    onClick={handleRename}
                    disabled={busy}
                    className="rounded-lg bg-[var(--primary-blue)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setRenameValue(current.name);
                      setIsRenaming(true);
                    }}
                    className="flex-1 rounded-lg border border-[var(--stroke)] px-3 py-1.5 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--navy-dark)] hover:text-[var(--navy-dark)]"
                  >
                    Rename
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={busy || boards.length <= 1}
                    title={boards.length <= 1 ? "Cannot delete your only board" : "Delete board"}
                    className="flex-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-40"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="my-2 border-t border-[var(--stroke)]" />

          <div className="flex gap-1 px-1 pb-1">
            <input
              aria-label="New board name"
              placeholder="New board name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              className="min-w-0 flex-1 rounded-lg border border-[var(--stroke)] px-2 py-1.5 text-sm outline-none focus:border-[var(--primary-blue)]"
            />
            <button
              onClick={handleCreate}
              disabled={busy || !newName.trim()}
              className="rounded-lg bg-[var(--secondary-purple)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              Create
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
