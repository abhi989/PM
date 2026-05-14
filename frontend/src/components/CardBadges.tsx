import type { Card, Priority } from "@/lib/kanban";

const priorityStyles: Record<Priority, string> = {
  low: "bg-[var(--primary-blue)]/10 text-[var(--primary-blue)]",
  medium: "bg-[var(--accent-yellow)]/15 text-[#9a7400]",
  high: "bg-red-100 text-red-700",
};

function formatDueDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isOverdue(value: string): boolean {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date < today;
}

export const CardBadges = ({ card }: { card: Card }) => {
  if (!card.priority && !card.assignee && !card.dueDate) {
    return null;
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5" data-testid="card-badges">
      {card.priority && (
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${priorityStyles[card.priority]}`}
          data-testid="badge-priority"
        >
          {card.priority}
        </span>
      )}
      {card.dueDate && (
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isOverdue(card.dueDate)
              ? "bg-red-100 text-red-700"
              : "bg-[var(--surface)] text-[var(--gray-text)]"
          }`}
          data-testid="badge-due"
          title={isOverdue(card.dueDate) ? "Overdue" : "Due date"}
        >
          {formatDueDate(card.dueDate)}
        </span>
      )}
      {card.assignee && (
        <span
          className="ml-auto flex h-5 items-center gap-1 rounded-full bg-[var(--secondary-purple)]/10 px-2 text-[10px] font-semibold text-[var(--secondary-purple)]"
          data-testid="badge-assignee"
          title={`Assigned to ${card.assignee}`}
        >
          {card.assignee}
        </span>
      )}
    </div>
  );
};
