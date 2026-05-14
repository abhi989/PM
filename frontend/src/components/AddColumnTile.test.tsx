import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddColumnTile } from "@/components/AddColumnTile";

describe("AddColumnTile", () => {
  it("shows a trigger button initially", () => {
    render(<AddColumnTile onAdd={vi.fn().mockResolvedValue(undefined)} />);
    expect(screen.getByRole("button", { name: "Add column" })).toBeInTheDocument();
    expect(screen.queryByLabelText("New column name")).not.toBeInTheDocument();
  });

  it("opens a form and submits a new column name", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddColumnTile onAdd={onAdd} />);

    await userEvent.click(screen.getByRole("button", { name: "Add column" }));
    await userEvent.type(screen.getByLabelText("New column name"), "Review");
    await userEvent.click(screen.getByRole("button", { name: "Add column" }));

    expect(onAdd).toHaveBeenCalledWith("Review");
  });

  it("does not submit a blank name", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddColumnTile onAdd={onAdd} />);

    await userEvent.click(screen.getByRole("button", { name: "Add column" }));
    await userEvent.click(screen.getByRole("button", { name: "Add column" }));

    expect(onAdd).not.toHaveBeenCalled();
  });

  it("cancels back to the trigger button", async () => {
    render(<AddColumnTile onAdd={vi.fn().mockResolvedValue(undefined)} />);
    await userEvent.click(screen.getByRole("button", { name: "Add column" }));
    await userEvent.click(screen.getByRole("button", { name: /cancel adding column/i }));
    expect(screen.queryByLabelText("New column name")).not.toBeInTheDocument();
  });
});
