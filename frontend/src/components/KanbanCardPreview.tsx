import type { Card } from "@/lib/kanban";
import { CardBadges } from "@/components/CardBadges";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="rounded-2xl border border-[var(--primary-blue)]/30 bg-white px-4 py-3.5 shadow-[0_18px_32px_rgba(3,33,71,0.18)]">
    <h4 className="truncate font-display text-[15px] font-semibold leading-snug text-[var(--navy-dark)]">
      {card.title}
    </h4>
    <p className="mt-1.5 line-clamp-3 text-[13px] leading-5 text-[var(--gray-text)]">
      {card.details}
    </p>
    <CardBadges card={card} />
  </article>
);
