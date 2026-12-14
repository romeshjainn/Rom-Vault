"use client";

import { useRevealFlip } from "@/components/finance/use-reveal-flip";
import type { CardSecrets } from "@/components/cards/card-back";

export function useCardReveal(collection: "debitCards" | "creditCards") {
  return useRevealFlip(
    collection,
    (card): CardSecrets => ({ number: card.number, expiry: card.expiry, cvv: card.cvv ?? "", pin: card.pin ?? "" }),
    "card details"
  );
}
