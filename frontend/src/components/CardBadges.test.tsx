import { render, screen } from "@testing-library/react";
import { CardBadges } from "@/components/CardBadges";
import type { Card } from "@/lib/kanban";

const baseCard: Card = { id: "card-1", title: "T", details: "D" };

describe("CardBadges", () => {
  it("renders nothing when no metadata is set", () => {
    const { container } = render(<CardBadges card={baseCard} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a priority badge", () => {
    render(<CardBadges card={{ ...baseCard, priority: "high" }} />);
    expect(screen.getByTestId("badge-priority")).toHaveTextContent("high");
  });

  it("renders an assignee badge", () => {
    render(<CardBadges card={{ ...baseCard, assignee: "alice" }} />);
    expect(screen.getByTestId("badge-assignee")).toHaveTextContent("alice");
  });

  it("renders a due date badge", () => {
    render(<CardBadges card={{ ...baseCard, dueDate: "2099-12-25" }} />);
    expect(screen.getByTestId("badge-due")).toBeInTheDocument();
  });

  it("flags an overdue date with the overdue title", () => {
    render(<CardBadges card={{ ...baseCard, dueDate: "2000-01-01" }} />);
    expect(screen.getByTestId("badge-due")).toHaveAttribute("title", "Overdue");
  });
});
