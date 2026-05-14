import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardFilters } from "@/components/BoardFilters";
import { emptyFilters } from "@/lib/filters";

const setup = (overrides: Partial<Parameters<typeof BoardFilters>[0]> = {}) => {
  const props = {
    filters: emptyFilters,
    assignees: ["alice", "bob"],
    onChange: vi.fn(),
    matchCount: 5,
    totalCount: 10,
    ...overrides,
  };
  render(<BoardFilters {...props} />);
  return props;
};

describe("BoardFilters", () => {
  it("emits search changes", async () => {
    // Controlled component: props.filters never updates here, so each
    // keystroke produces a single-character change from the empty baseline.
    const props = setup();
    await userEvent.type(screen.getByLabelText("Search cards"), "b");
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ search: "b" })
    );
  });

  it("emits priority changes", async () => {
    const props = setup();
    await userEvent.selectOptions(screen.getByLabelText("Filter by priority"), "high");
    expect(props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ priority: "high" })
    );
  });

  it("lists assignees as options", () => {
    setup();
    const select = screen.getByLabelText("Filter by assignee");
    expect(select).toHaveTextContent("alice");
    expect(select).toHaveTextContent("bob");
  });

  it("hides the match count and clear button when no filter is active", () => {
    setup();
    expect(screen.queryByTestId("filter-count")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();
  });

  it("shows match count and clears filters when active", async () => {
    const props = setup({ filters: { ...emptyFilters, priority: "high" } });
    expect(screen.getByTestId("filter-count")).toHaveTextContent("5 of 10");
    await userEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(props.onChange).toHaveBeenCalledWith(emptyFilters);
  });
});
