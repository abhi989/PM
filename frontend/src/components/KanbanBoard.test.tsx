import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import * as api from "@/lib/api";

vi.mock("@/lib/api");

const baseBoard: api.BoardData = {
  columns: [
    { id: "col-backlog", title: "Backlog", cardIds: [] },
    { id: "col-discovery", title: "Discovery", cardIds: [] },
    { id: "col-progress", title: "In Progress", cardIds: [] },
    { id: "col-review", title: "Review", cardIds: [] },
    { id: "col-done", title: "Done", cardIds: [] },
  ],
  cards: {},
};

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.mocked(api.getBoard).mockResolvedValue(baseBoard);
    vi.mocked(api.updateColumnTitle).mockImplementation(async (columnId, title) => ({
      ...baseBoard,
      columns: baseBoard.columns.map((col) =>
        col.id === columnId ? { ...col, title } : col
      ),
    }));
    vi.mocked(api.moveCard).mockResolvedValue(baseBoard);
  });

  it("renders five columns", async () => {
    render(<KanbanBoard />);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    render(<KanbanBoard />);
    const [column] = await screen.findAllByTestId(/column-/i);
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card", async () => {
    const boardWithCard: api.BoardData = {
      ...baseBoard,
      columns: [
        { id: "col-backlog", title: "Backlog", cardIds: ["card-new"] },
        ...baseBoard.columns.slice(1),
      ],
      cards: { "card-new": { id: "card-new", title: "New card", details: "Notes" } },
    };
    vi.mocked(api.createCard).mockResolvedValue(boardWithCard);
    vi.mocked(api.deleteCard).mockResolvedValue(baseBoard);

    render(<KanbanBoard />);
    const [column] = await screen.findAllByTestId(/column-/i);

    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(await within(column).findByText("New card")).toBeInTheDocument();

    await userEvent.click(within(column).getByRole("button", { name: /delete new card/i }));

    await waitFor(() =>
      expect(within(column).queryByText("New card")).not.toBeInTheDocument()
    );
  });
});
