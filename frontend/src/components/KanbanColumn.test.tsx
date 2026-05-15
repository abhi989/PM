import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DndContext } from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import type { Card, Column } from "@/lib/kanban";

const cards: Card[] = [
  { id: "c1", title: "One", details: "" },
  { id: "c2", title: "Two", details: "" },
];

const baseColumn: Column = {
  id: "col-1",
  title: "In Progress",
  cardIds: ["c1", "c2"],
};

const setup = (column: Column = baseColumn) => {
  const props = {
    column,
    cards,
    onRename: vi.fn(),
    onAddCard: vi.fn(),
    onDeleteCard: vi.fn(),
    onEditCard: vi.fn(),
    onDeleteColumn: vi.fn(),
    onSetWipLimit: vi.fn(),
    canDeleteColumn: true,
  };
  render(
    <DndContext>
      <KanbanColumn {...props} />
    </DndContext>
  );
  return props;
};

describe("KanbanColumn WIP limits", () => {
  it("shows a plain card count when no WIP limit is set", () => {
    setup();
    expect(screen.getByTestId("wip-badge-col-1")).toHaveTextContent("2");
  });

  it("shows count over limit and flags when exceeded", () => {
    setup({ ...baseColumn, wipLimit: 1 });
    const badge = screen.getByTestId("wip-badge-col-1");
    expect(badge).toHaveTextContent("2/1");
    expect(badge).toHaveClass("bg-red-100");
  });

  it("does not flag when within the limit", () => {
    setup({ ...baseColumn, wipLimit: 5 });
    const badge = screen.getByTestId("wip-badge-col-1");
    expect(badge).toHaveTextContent("2/5");
    expect(badge).not.toHaveClass("bg-red-100");
  });

  it("sets a WIP limit through the editor", async () => {
    const props = setup();
    await userEvent.click(screen.getByTestId("wip-badge-col-1"));
    await userEvent.type(screen.getByLabelText(/^WIP limit for In Progress$/), "3");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(props.onSetWipLimit).toHaveBeenCalledWith("col-1", 3);
  });

  it("clears the WIP limit when the editor is emptied", async () => {
    const props = setup({ ...baseColumn, wipLimit: 4 });
    await userEvent.click(screen.getByTestId("wip-badge-col-1"));
    const input = screen.getByLabelText(/^WIP limit for In Progress$/);
    await userEvent.clear(input);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(props.onSetWipLimit).toHaveBeenCalledWith("col-1", null);
  });
});
