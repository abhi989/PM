import { useState, type FormEvent } from "react";
import type { CardMeta, Priority } from "@/lib/kanban";

const initialFormState = {
  title: "",
  details: "",
  priority: "medium" as Priority,
  assignee: "",
  dueDate: "",
};

type NewCardFormProps = {
  onAdd: (title: string, details: string, meta: CardMeta) => void;
};

export const NewCardForm = ({ onAdd }: NewCardFormProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [formState, setFormState] = useState(initialFormState);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formState.title.trim()) {
      return;
    }
    const meta: CardMeta = {
      priority: formState.priority,
    };
    if (formState.assignee.trim()) meta.assignee = formState.assignee.trim();
    if (formState.dueDate) meta.dueDate = formState.dueDate;

    onAdd(formState.title.trim(), formState.details.trim(), meta);
    setFormState(initialFormState);
    setIsOpen(false);
  };

  const inputClass =
    "w-full rounded-lg border border-[var(--stroke)] bg-white px-2.5 py-1.5 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

  return (
    <div className="mt-3">
      {isOpen ? (
        <form onSubmit={handleSubmit} className="space-y-2 rounded-xl border border-[var(--stroke)] bg-[var(--surface)] p-2.5">
          <input
            value={formState.title}
            onChange={(event) =>
              setFormState((prev) => ({ ...prev, title: event.target.value }))
            }
            placeholder="Card title"
            className={`${inputClass} font-medium`}
            required
            autoFocus
          />
          <textarea
            value={formState.details}
            onChange={(event) =>
              setFormState((prev) => ({ ...prev, details: event.target.value }))
            }
            placeholder="Details"
            rows={2}
            className={`${inputClass} resize-none text-[var(--gray-text)]`}
          />
          <div className="flex gap-1.5">
            <label className="sr-only" htmlFor="new-card-priority">Priority</label>
            <select
              id="new-card-priority"
              aria-label="Priority"
              value={formState.priority}
              onChange={(event) =>
                setFormState((prev) => ({ ...prev, priority: event.target.value as Priority }))
              }
              className={`${inputClass} flex-1`}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <input
              type="date"
              aria-label="Due date"
              value={formState.dueDate}
              onChange={(event) =>
                setFormState((prev) => ({ ...prev, dueDate: event.target.value }))
              }
              className={`${inputClass} flex-1`}
            />
          </div>
          <input
            value={formState.assignee}
            onChange={(event) =>
              setFormState((prev) => ({ ...prev, assignee: event.target.value }))
            }
            placeholder="Assignee"
            aria-label="Assignee"
            className={inputClass}
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="rounded-lg bg-[var(--secondary-purple)] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Add card
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setFormState(initialFormState);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gray-text)] transition hover:bg-white hover:text-[var(--navy-dark)]"
              aria-label="Cancel adding card"
            >
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M15 5L5 15M5 5l10 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--stroke)] px-3 py-2 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--primary-blue)] hover:bg-[var(--primary-blue)]/5 hover:text-[var(--primary-blue)]"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add a card
        </button>
      )}
    </div>
  );
};
