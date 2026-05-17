import type { BoardData, Card, Priority } from "@/lib/kanban";

export type CardFilters = {
  search: string;
  priority: "all" | Priority;
  assignee: "all" | string;
};

export const emptyFilters: CardFilters = {
  search: "",
  priority: "all",
  assignee: "all",
};

export function filtersActive(filters: CardFilters): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.priority !== "all" ||
    filters.assignee !== "all"
  );
}

export function cardMatchesFilters(card: Card, filters: CardFilters): boolean {
  const search = filters.search.trim().toLowerCase();
  if (search && !`${card.title} ${card.details}`.toLowerCase().includes(search)) {
    return false;
  }
  if (filters.priority !== "all" && card.priority !== filters.priority) {
    return false;
  }
  if (filters.assignee !== "all" && (card.assignee ?? "") !== filters.assignee) {
    return false;
  }
  return true;
}

export function collectAssignees(board: BoardData): string[] {
  const set = new Set<string>();
  for (const card of Object.values(board.cards)) {
    if (card.assignee) set.add(card.assignee);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function visibleCardIds(
  board: BoardData,
  columnCardIds: string[],
  filters: CardFilters
): string[] {
  if (!filtersActive(filters)) return columnCardIds;
  return columnCardIds.filter((id) => {
    const card = board.cards[id];
    return card ? cardMatchesFilters(card, filters) : false;
  });
}
