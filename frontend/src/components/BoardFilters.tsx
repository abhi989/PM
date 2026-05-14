"use client";

import type { CardFilters } from "@/lib/filters";
import { filtersActive, emptyFilters } from "@/lib/filters";
import type { Priority } from "@/lib/kanban";

type BoardFiltersProps = {
  filters: CardFilters;
  assignees: string[];
  onChange: (filters: CardFilters) => void;
  matchCount: number;
  totalCount: number;
};

const controlClass =
  "rounded-lg border border-[var(--stroke)] bg-white px-3 py-1.5 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

export const BoardFilters = ({
  filters,
  assignees,
  onChange,
  matchCount,
  totalCount,
}: BoardFiltersProps) => {
  const active = filtersActive(filters);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--stroke)] bg-white/80 px-4 py-3 shadow-[var(--shadow)] backdrop-blur">
      <input
        type="search"
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
        placeholder="Search cards..."
        aria-label="Search cards"
        className={`${controlClass} min-w-[200px] flex-1`}
      />
      <label className="sr-only" htmlFor="filter-priority">Filter by priority</label>
      <select
        id="filter-priority"
        aria-label="Filter by priority"
        value={filters.priority}
        onChange={(e) =>
          onChange({ ...filters, priority: e.target.value as "all" | Priority })
        }
        className={controlClass}
      >
        <option value="all">All priorities</option>
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </select>
      <label className="sr-only" htmlFor="filter-assignee">Filter by assignee</label>
      <select
        id="filter-assignee"
        aria-label="Filter by assignee"
        value={filters.assignee}
        onChange={(e) => onChange({ ...filters, assignee: e.target.value })}
        className={controlClass}
        disabled={assignees.length === 0}
      >
        <option value="all">All assignees</option>
        {assignees.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      {active && (
        <>
          <span className="text-xs font-semibold text-[var(--gray-text)]" data-testid="filter-count">
            {matchCount} of {totalCount}
          </span>
          <button
            type="button"
            onClick={() => onChange(emptyFilters)}
            className="rounded-lg border border-[var(--stroke)] px-3 py-1.5 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--navy-dark)] hover:text-[var(--navy-dark)]"
          >
            Clear filters
          </button>
        </>
      )}
    </div>
  );
};
