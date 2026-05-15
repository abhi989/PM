import { useMemo, useState } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, CardMeta, Column } from "@/lib/kanban";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  column: Column;
  cards: Card[];
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string, meta: CardMeta) => void;
  onDeleteCard: (columnId: string, cardId: string) => void;
  onEditCard: (cardId: string) => void;
  onDeleteColumn: (columnId: string) => void;
  onSetWipLimit: (columnId: string, wipLimit: number | null) => void;
  canDeleteColumn: boolean;
};

export const KanbanColumn = ({
  column,
  cards,
  onRename,
  onAddCard,
  onDeleteCard,
  onEditCard,
  onDeleteColumn,
  onSetWipLimit,
  canDeleteColumn,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [isEditingWip, setIsEditingWip] = useState(false);
  const [wipInput, setWipInput] = useState("");

  // Stable reference for SortableContext: deriving it inline would create a
  // new array every render, which disrupts dnd-kit's drag tracking.
  const cardIds = useMemo(() => cards.map((card) => card.id), [cards]);

  // The true column size — independent of any active card filters.
  const cardCount = column.cardIds.length;
  const hasWipLimit = column.wipLimit != null;
  const overLimit = hasWipLimit && cardCount > (column.wipLimit as number);

  const openWipEditor = () => {
    setWipInput(hasWipLimit ? String(column.wipLimit) : "");
    setIsEditingWip(true);
  };

  const submitWip = () => {
    const trimmed = wipInput.trim();
    const parsed = trimmed === "" ? null : Number(trimmed);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 1)) {
      return;
    }
    onSetWipLimit(column.id, parsed);
    setIsEditingWip(false);
  };

  return (
    <section
      ref={setNodeRef}
      className={clsx(
        "flex min-h-[560px] min-w-0 flex-col rounded-2xl border border-[var(--stroke)] bg-[var(--surface-strong)] p-3.5 shadow-[var(--shadow)] transition",
        isOver && "ring-2 ring-[var(--accent-yellow)] bg-[var(--accent-yellow)]/5",
        overLimit && "ring-2 ring-red-300"
      )}
      data-testid={`column-${column.id}`}
    >
      <header className="flex items-center gap-2 px-1">
        <span className="h-2 w-2 flex-shrink-0 rounded-full bg-[var(--accent-yellow)]" />
        <input
          value={column.title}
          onChange={(event) => onRename(column.id, event.target.value)}
          className="min-w-0 flex-1 bg-transparent font-display text-[15px] font-semibold text-[var(--navy-dark)] outline-none focus:text-[var(--primary-blue)]"
          aria-label="Column title"
        />
        <button
          type="button"
          onClick={openWipEditor}
          className={clsx(
            "flex h-6 min-w-[24px] flex-shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-semibold transition",
            overLimit
              ? "bg-red-100 text-red-700"
              : "bg-[var(--surface)] text-[var(--gray-text)] hover:text-[var(--navy-dark)]"
          )}
          aria-label={`Set WIP limit for ${column.title}`}
          title={
            hasWipLimit
              ? `${cardCount} of ${column.wipLimit} (WIP limit)`
              : `${cardCount} cards — click to set a WIP limit`
          }
          data-testid={`wip-badge-${column.id}`}
        >
          {hasWipLimit ? `${cardCount}/${column.wipLimit}` : cardCount}
        </button>
        {canDeleteColumn && (
          <button
            type="button"
            onClick={() => onDeleteColumn(column.id)}
            className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg text-[var(--gray-text)] transition hover:bg-red-50 hover:text-red-600"
            aria-label={`Delete column ${column.title}`}
            title="Delete column"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            </svg>
          </button>
        )}
      </header>

      {isEditingWip && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[var(--stroke)] bg-[var(--surface)] p-1.5">
          <input
            type="number"
            min={1}
            value={wipInput}
            onChange={(e) => setWipInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitWip()}
            placeholder="No limit"
            aria-label={`WIP limit for ${column.title}`}
            autoFocus
            className="min-w-0 flex-1 rounded-md border border-[var(--stroke)] bg-white px-2 py-1 text-xs outline-none focus:border-[var(--primary-blue)]"
          />
          <button
            type="button"
            onClick={submitWip}
            className="rounded-md bg-[var(--primary-blue)] px-2 py-1 text-[11px] font-semibold text-white"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setIsEditingWip(false)}
            className="rounded-md px-1.5 py-1 text-[11px] font-semibold text-[var(--gray-text)] hover:text-[var(--navy-dark)]"
            aria-label="Cancel WIP limit edit"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-1 flex-col gap-2.5">
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              onDelete={(cardId) => onDeleteCard(column.id, cardId)}
              onEdit={onEditCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--stroke)] px-3 py-8 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
            Drop a card here
          </div>
        )}
      </div>
      <NewCardForm
        onAdd={(title, details, meta) => onAddCard(column.id, title, details, meta)}
      />
    </section>
  );
};
