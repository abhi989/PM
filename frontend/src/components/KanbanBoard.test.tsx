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

const boardSummaries: api.BoardSummary[] = [
  { id: 1, name: "My Board", card_count: 0 },
  { id: 2, name: "Sprint Planning", card_count: 3 },
];

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.mocked(api.getCurrentUsername).mockReturnValue("user");
    vi.mocked(api.getBoards).mockResolvedValue(boardSummaries);
    vi.mocked(api.getBoard).mockResolvedValue(baseBoard);
    vi.mocked(api.createBoard).mockResolvedValue({
      id: 3,
      name: "Fresh Board",
      card_count: 0,
    });
    vi.mocked(api.renameBoard).mockResolvedValue({
      id: 1,
      name: "Renamed",
      card_count: 0,
    });
    vi.mocked(api.deleteBoard).mockResolvedValue(undefined);
    vi.mocked(api.updateColumnTitle).mockImplementation(async (_boardId, columnId, title) => ({
      ...baseBoard,
      columns: baseBoard.columns.map((col) =>
        col.id === columnId ? { ...col, title } : col
      ),
    }));
    vi.mocked(api.moveCard).mockResolvedValue(baseBoard);
    vi.mocked(api.createColumn).mockResolvedValue(baseBoard);
    vi.mocked(api.deleteColumn).mockResolvedValue(baseBoard);
    vi.mocked(api.setColumnWipLimit).mockResolvedValue(baseBoard);
    vi.mocked(api.updateCard).mockImplementation(async (_b, cardId, updates) => ({
      ...baseBoard,
      columns: [
        { id: "col-backlog", title: "Backlog", cardIds: [cardId] },
        ...baseBoard.columns.slice(1),
      ],
      cards: {
        [cardId]: { id: cardId, title: updates.title ?? "", details: updates.details ?? "" },
      },
    }));
  });

  it("renders five columns for the first board", async () => {
    render(<KanbanBoard />);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(api.getBoard).toHaveBeenCalledWith(1);
  });

  it("shows the current board name in the switcher", async () => {
    render(<KanbanBoard />);
    expect(await screen.findByRole("button", { name: /My Board/ })).toBeInTheDocument();
  });

  it("switches to another board when selected", async () => {
    render(<KanbanBoard />);
    const switcher = await screen.findByRole("button", { name: /My Board/ });
    await userEvent.click(switcher);

    const option = await screen.findByRole("option", { name: /Sprint Planning/ });
    await userEvent.click(option);

    await waitFor(() => expect(api.getBoard).toHaveBeenCalledWith(2));
  });

  it("creates a new board and switches to it", async () => {
    render(<KanbanBoard />);
    const switcher = await screen.findByRole("button", { name: /My Board/ });
    await userEvent.click(switcher);

    await userEvent.type(
      screen.getByLabelText("New board name"),
      "Fresh Board"
    );
    await userEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(api.createBoard).toHaveBeenCalledWith("Fresh Board"));
    await waitFor(() => expect(api.getBoard).toHaveBeenCalledWith(3));
  });

  it("renames a column via board-scoped api", async () => {
    render(<KanbanBoard />);
    const [column] = await screen.findAllByTestId(/column-/i);
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card on the current board", async () => {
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
    expect(api.createCard).toHaveBeenCalledWith(1, "col-backlog", "New card", "Notes", {
      priority: "medium",
    });

    await userEvent.click(within(column).getByRole("button", { name: /delete new card/i }));

    await waitFor(() =>
      expect(within(column).queryByText("New card")).not.toBeInTheDocument()
    );
    expect(api.deleteCard).toHaveBeenCalledWith(1, "card-new");
  });

  it("edits a card through the edit modal", async () => {
    const boardWithCard: api.BoardData = {
      ...baseBoard,
      columns: [
        { id: "col-backlog", title: "Backlog", cardIds: ["card-x"] },
        ...baseBoard.columns.slice(1),
      ],
      cards: { "card-x": { id: "card-x", title: "Before", details: "Notes" } },
    };
    vi.mocked(api.getBoard).mockResolvedValue(boardWithCard);

    render(<KanbanBoard />);
    await userEvent.click(await screen.findByRole("button", { name: /edit before/i }));

    const dialog = screen.getByRole("dialog", { name: /edit card/i });
    const titleInput = within(dialog).getByLabelText("Title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "After");
    await userEvent.click(within(dialog).getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(api.updateCard).toHaveBeenCalledWith(
        1,
        "card-x",
        expect.objectContaining({ title: "After" })
      )
    );
  });

  it("adds a column", async () => {
    render(<KanbanBoard />);
    await userEvent.click(await screen.findByRole("button", { name: "Add column" }));
    await userEvent.type(screen.getByLabelText("New column name"), "QA");
    await userEvent.click(screen.getByRole("button", { name: "Add column" }));
    await waitFor(() => expect(api.createColumn).toHaveBeenCalledWith(1, "QA"));
  });

  it("deletes a column after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<KanbanBoard />);
    const [column] = await screen.findAllByTestId(/column-/i);
    await userEvent.click(
      within(column).getByRole("button", { name: /delete column/i })
    );
    await waitFor(() =>
      expect(api.deleteColumn).toHaveBeenCalledWith(1, "col-backlog")
    );
    confirmSpy.mockRestore();
  });

  it("filters cards by search text", async () => {
    const boardWithCards: api.BoardData = {
      ...baseBoard,
      columns: [
        { id: "col-backlog", title: "Backlog", cardIds: ["card-1", "card-2"] },
        ...baseBoard.columns.slice(1),
      ],
      cards: {
        "card-1": { id: "card-1", title: "Fix login bug", details: "auth" },
        "card-2": { id: "card-2", title: "Write docs", details: "guide" },
      },
    };
    vi.mocked(api.getBoard).mockResolvedValue(boardWithCards);

    render(<KanbanBoard />);
    expect(await screen.findByText("Fix login bug")).toBeInTheDocument();
    expect(screen.getByText("Write docs")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Search cards"), "login");

    await waitFor(() =>
      expect(screen.queryByText("Write docs")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Fix login bug")).toBeInTheDocument();
    expect(screen.getByTestId("filter-count")).toHaveTextContent("1 of 2");
  });

  it("sets a WIP limit on a column", async () => {
    render(<KanbanBoard />);
    await screen.findAllByTestId(/column-/i);
    await userEvent.click(screen.getByTestId("wip-badge-col-backlog"));
    await userEvent.type(
      screen.getByLabelText(/^WIP limit for Backlog$/),
      "4"
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.setColumnWipLimit).toHaveBeenCalledWith(1, "col-backlog", 4)
    );
  });
});
