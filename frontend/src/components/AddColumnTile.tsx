"use client";

import { useState, type FormEvent } from "react";

type AddColumnTileProps = {
  onAdd: (title: string) => Promise<void>;
};

export const AddColumnTile = ({ onAdd }: AddColumnTileProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await onAdd(trimmed);
      setTitle("");
      setIsOpen(false);
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex min-h-[120px] min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--stroke)] bg-white/40 px-4 py-6 text-sm font-semibold text-[var(--gray-text)] transition hover:border-[var(--primary-blue)] hover:bg-[var(--primary-blue)]/5 hover:text-[var(--primary-blue)]"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add column
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-[120px] min-w-0 flex-col gap-2 rounded-2xl border border-[var(--stroke)] bg-[var(--surface-strong)] p-3.5 shadow-[var(--shadow)]"
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Column name"
        aria-label="New column name"
        autoFocus
        className="w-full rounded-lg border border-[var(--stroke)] bg-white px-2.5 py-1.5 text-sm font-medium text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
      />
      <div className="flex items-center gap-1.5">
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="rounded-lg bg-[var(--secondary-purple)] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
        >
          Add column
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setTitle("");
          }}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gray-text)] transition hover:bg-white hover:text-[var(--navy-dark)]"
          aria-label="Cancel adding column"
        >
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M15 5L5 15M5 5l10 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </form>
  );
};
