"use client";

import { Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CreditCard } from "@/lib/types";
import { endingOf, formatShortDate } from "@/lib/format";
import { creditCardFace } from "@/lib/cards";
import { billToneClass, getCardBills } from "@/lib/card-bills";
import { useToday } from "@/lib/use-today";
import { PaymentCard } from "@/components/cards/payment-card";
import { CardBack, type CardSecrets } from "@/components/cards/card-back";
import { SelectableStrip } from "@/components/common/selectable-strip";

type CreditCardCarouselProps = {
  cards: CreditCard[];
  selectedId: string;
  revealed?: CardSecrets & { id: string };
  onSelect: (id: string) => void;
  onFlip: (id: string) => void;
  onFlipBack: (id: string) => void;
};

function captionFor(card: CreditCard, today: string) {
  const [bill] = getCardBills(card, today);
  if (bill.tone === "idle") return undefined;
  if (bill.tone === "paid") return { bill, text: bill.label };
  if (bill.tone === "overdue") return { bill, text: "Overdue" };
  if (bill.daysLeft !== undefined && bill.daysLeft < 0) return { bill, text: bill.label };
  return { bill, text: bill.dueDate ? `Due ${formatShortDate(bill.dueDate)}` : "Bill generated" };
}

export function CreditCardCarousel({ cards, selectedId, revealed, onSelect, onFlip, onFlipBack }: CreditCardCarouselProps) {
  const today = useToday();
  return (
    <SelectableStrip
      items={cards}
      selectedId={selectedId}
      onSelect={onSelect}
      onActivate={onFlip}
      getId={(card) => card.id}
      getLabel={(card) => `${card.nickname}, ${creditCardFace(card).bankName} card${endingOf(card.number, " ending ")}`}
      label="Your credit cards"
      noun="Card"
      renderItem={(card) => <PaymentCard card={creditCardFace(card)} kind="Credit" />}
      renderBack={(card) =>
        card.id === selectedId && card.id === revealed?.id ? (
          <CardBack face={creditCardFace(card)} details={revealed} onFlipBack={() => onFlipBack(card.id)} />
        ) : null
      }
      renderCaption={(card, selected) => {
        const caption = captionFor(card, today);
        return (
          <span className="mt-2.5 flex items-center justify-between gap-2 px-1 text-xs">
            <span className={cn("truncate font-medium", !selected && "text-muted-foreground")}>{card.nickname}</span>
            {caption && (
              <span className={cn("flex shrink-0 items-center gap-1", billToneClass[caption.bill.tone])}>
                {caption.bill.tone === "autopay" && <Repeat className="size-3.5" aria-hidden />}
                {caption.text}
              </span>
            )}
          </span>
        );
      }}
    />
  );
}
