export type Priority = "low" | "medium" | "high";

export type Card = {
  id: string;
  title: string;
  details: string;
  priority?: Priority;
  assignee?: string;
  dueDate?: string;
};

export type CardMeta = {
  priority?: Priority;
  assignee?: string;
  dueDate?: string;
};

export type Column = {
  id: string;
  title: string;
  cardIds: string[];
  wipLimit?: number;
};

export type BoardData = {
  columns: Column[];
  cards: Record<string, Card>;
};

function findColumnId(columns: Column[], id: string): string | undefined {
  return columns.find((c) => c.id === id || c.cardIds.includes(id))?.id;
}

export function moveCard(
  columns: Column[],
  activeId: string,
  overId: string
): Column[] {
  const activeColumnId = findColumnId(columns, activeId);
  const overColumnId = findColumnId(columns, overId);
  if (!activeColumnId || !overColumnId) return columns;

  const overIsColumn = columns.some((c) => c.id === overId);
  const next = columns.map((c) => ({ ...c, cardIds: [...c.cardIds] }));
  const activeColumn = next.find((c) => c.id === activeColumnId)!;
  const overColumn = next.find((c) => c.id === overColumnId)!;

  const activeIndex = activeColumn.cardIds.indexOf(activeId);
  if (activeIndex === -1) return columns;
  activeColumn.cardIds.splice(activeIndex, 1);

  if (overIsColumn) {
    overColumn.cardIds.push(activeId);
  } else {
    const overIndex = overColumn.cardIds.indexOf(overId);
    const insertIndex = overIndex === -1 ? overColumn.cardIds.length : overIndex;
    overColumn.cardIds.splice(insertIndex, 0, activeId);
  }

  if (activeColumnId === overColumnId) {
    const originalIds = columns.find((c) => c.id === activeColumnId)!.cardIds;
    if (
      activeColumn.cardIds.length === originalIds.length &&
      activeColumn.cardIds.every((id, i) => id === originalIds[i])
    ) {
      return columns;
    }
  }

  return next;
}
