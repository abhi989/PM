import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardSwitcher } from "@/components/BoardSwitcher";
import type { BoardSummary } from "@/lib/api";

const boards: BoardSummary[] = [
  { id: 1, name: "My Board", card_count: 2 },
  { id: 2, name: "Sprint", card_count: 0 },
];

const setup = (overrides: Partial<Parameters<typeof BoardSwitcher>[0]> = {}) => {
  const props = {
    boards,
    currentBoardId: 1,
    onSelect: vi.fn(),
    onCreate: vi.fn().mockResolvedValue(undefined),
    onRename: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(<BoardSwitcher {...props} />);
  return props;
};

describe("BoardSwitcher", () => {
  it("shows the current board name", () => {
    setup();
    expect(screen.getByRole("button", { name: /My Board/ })).toBeInTheDocument();
  });

  it("lists all boards when opened", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });

  it("calls onSelect when a board is picked", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    await userEvent.click(screen.getByRole("option", { name: /Sprint/ }));
    expect(props.onSelect).toHaveBeenCalledWith(2);
  });

  it("creates a board with the entered name", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    await userEvent.type(screen.getByLabelText("New board name"), "Roadmap");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(props.onCreate).toHaveBeenCalledWith("Roadmap");
  });

  it("renames the current board", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    const input = screen.getByLabelText("Rename board");
    await userEvent.clear(input);
    await userEvent.type(input, "Renamed Board");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(props.onRename).toHaveBeenCalledWith(1, "Renamed Board");
  });

  it("disables delete when only one board exists", async () => {
    setup({ boards: [boards[0]] });
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("deletes the current board after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: /My Board/ }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(props.onDelete).toHaveBeenCalledWith(1);
    confirmSpy.mockRestore();
  });
});
