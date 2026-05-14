"use client";

import { useState, useEffect, type FormEvent } from "react";
import type { Card, CardMeta, Priority } from "@/lib/kanban";

type CardEditModalProps = {
  card: Card | null;
  onClose: () => void;
  onSave: (
    cardId: string,
    updates: { title: string; details: string } & CardMeta
  ) => Promise<void>;
};

export const CardEditModal = ({ card, onClose, onSave }: CardEditModalProps) => {
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (card) {
      setTitle(card.title);
      setDetails(card.details);
      setPriority(card.priority ?? "medium");
      setAssignee(card.assignee ?? "");
      setDueDate(card.dueDate ?? "");
      setError(null);
    }
  }, [card]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (card) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [card, onClose]);

  if (!card) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSave(card.id, {
        title: title.trim(),
        details: details.trim(),
        priority,
        assignee: assignee.trim(),
        dueDate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card");
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";
  const labelClass =
    "block text-xs font-semibold uppercase tracking-[0.15em] text-[var(--gray-text)]";

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
        data-testid="modal-overlay"
      />
      <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
        <div
          role="dialog"
          aria-label="Edit card"
          className="w-full max-w-md rounded-[24px] border border-[var(--stroke)] bg-white p-6 shadow-[var(--shadow)]"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[var(--navy-dark)]">
              Edit card
            </h2>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
              aria-label="Close"
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M15 5L5 15M5 5l10 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="edit-title" className={labelClass}>Title</label>
              <input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`mt-1 ${inputClass} font-medium`}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="edit-details" className={labelClass}>Details</label>
              <textarea
                id="edit-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                className={`mt-1 ${inputClass} resize-none`}
              />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label htmlFor="edit-priority" className={labelClass}>Priority</label>
                <select
                  id="edit-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className={`mt-1 ${inputClass}`}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="flex-1">
                <label htmlFor="edit-due" className={labelClass}>Due date</label>
                <input
                  id="edit-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`mt-1 ${inputClass}`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-assignee" className={labelClass}>Assignee</label>
              <input
                id="edit-assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="Unassigned"
                className={`mt-1 ${inputClass}`}
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[var(--stroke)] px-5 py-2 text-sm font-semibold text-[var(--gray-text)] transition hover:border-[var(--navy-dark)] hover:text-[var(--navy-dark)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-full bg-[var(--secondary-purple)] px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};
