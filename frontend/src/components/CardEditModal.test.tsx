import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CardEditModal } from "@/components/CardEditModal";
import type { Card } from "@/lib/kanban";

const card: Card = {
  id: "card-1",
  title: "Original",
  details: "Original details",
  priority: "low",
  assignee: "alice",
  dueDate: "2026-06-01",
};

describe("CardEditModal", () => {
  it("renders nothing when no card is provided", () => {
    const { container } = render(
      <CardEditModal card={null} onClose={vi.fn()} onSave={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("pre-fills fields from the card", () => {
    render(<CardEditModal card={card} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByLabelText("Title")).toHaveValue("Original");
    expect(screen.getByLabelText("Assignee")).toHaveValue("alice");
    expect(screen.getByLabelText("Priority")).toHaveValue("low");
  });

  it("saves edited values", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<CardEditModal card={card} onClose={onClose} onSave={onSave} />);

    const titleInput = screen.getByLabelText("Title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    await userEvent.selectOptions(screen.getByLabelText("Priority"), "high");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));

    expect(onSave).toHaveBeenCalledWith("card-1", {
      title: "Updated title",
      details: "Original details",
      priority: "high",
      assignee: "alice",
      dueDate: "2026-06-01",
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("shows an error when the title is emptied", async () => {
    const onSave = vi.fn();
    render(<CardEditModal card={card} onClose={vi.fn()} onSave={onSave} />);
    await userEvent.clear(screen.getByLabelText("Title"));
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect(screen.getByText("Title is required")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("closes via the cancel button without saving", async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    render(<CardEditModal card={card} onClose={onClose} onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
