import { describe, it, expect } from "vitest";
import {
  emptyFilters,
  filtersActive,
  cardMatchesFilters,
  collectAssignees,
  visibleCardIds,
  type CardFilters,
} from "@/lib/filters";
import type { BoardData, Card } from "@/lib/kanban";

const card = (overrides: Partial<Card> & { id: string }): Card => ({
  title: "Title",
  details: "Details",
  ...overrides,
});

describe("filtersActive", () => {
  it("is false for empty filters", () => {
    expect(filtersActive(emptyFilters)).toBe(false);
  });

  it("is true when any filter is set", () => {
    expect(filtersActive({ ...emptyFilters, search: "x" })).toBe(true);
    expect(filtersActive({ ...emptyFilters, priority: "high" })).toBe(true);
    expect(filtersActive({ ...emptyFilters, assignee: "alice" })).toBe(true);
  });
});

describe("cardMatchesFilters", () => {
  const base = card({ id: "1", title: "Fix login", details: "auth bug", priority: "high", assignee: "alice" });

  it("matches a case-insensitive search on title and details", () => {
    expect(cardMatchesFilters(base, { ...emptyFilters, search: "LOGIN" })).toBe(true);
    expect(cardMatchesFilters(base, { ...emptyFilters, search: "auth" })).toBe(true);
    expect(cardMatchesFilters(base, { ...emptyFilters, search: "missing" })).toBe(false);
  });

  it("filters by priority", () => {
    expect(cardMatchesFilters(base, { ...emptyFilters, priority: "high" })).toBe(true);
    expect(cardMatchesFilters(base, { ...emptyFilters, priority: "low" })).toBe(false);
  });

  it("filters by assignee", () => {
    expect(cardMatchesFilters(base, { ...emptyFilters, assignee: "alice" })).toBe(true);
    expect(cardMatchesFilters(base, { ...emptyFilters, assignee: "bob" })).toBe(false);
  });

  it("combines filters with AND semantics", () => {
    const filters: CardFilters = { search: "login", priority: "high", assignee: "alice" };
    expect(cardMatchesFilters(base, filters)).toBe(true);
    expect(cardMatchesFilters(base, { ...filters, assignee: "bob" })).toBe(false);
  });
});

describe("collectAssignees", () => {
  it("returns distinct sorted assignees", () => {
    const board: BoardData = {
      columns: [],
      cards: {
        a: card({ id: "a", assignee: "carol" }),
        b: card({ id: "b", assignee: "alice" }),
        c: card({ id: "c", assignee: "alice" }),
        d: card({ id: "d" }),
      },
    };
    expect(collectAssignees(board)).toEqual(["alice", "carol"]);
  });
});

describe("visibleCardIds", () => {
  const board: BoardData = {
    columns: [{ id: "col", title: "Col", cardIds: ["a", "b"] }],
    cards: {
      a: card({ id: "a", title: "Alpha", priority: "high" }),
      b: card({ id: "b", title: "Beta", priority: "low" }),
    },
  };

  it("returns all ids when no filters are active", () => {
    expect(visibleCardIds(board, ["a", "b"], emptyFilters)).toEqual(["a", "b"]);
  });

  it("returns only matching ids when filters are active", () => {
    expect(visibleCardIds(board, ["a", "b"], { ...emptyFilters, priority: "high" })).toEqual(["a"]);
  });
});
