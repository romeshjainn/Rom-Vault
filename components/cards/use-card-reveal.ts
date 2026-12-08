"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useAutoHide } from "@/lib/use-auto-hide";
import { useVault } from "@/lib/vault-store";
import { stripTabId } from "@/components/common/selectable-strip";
import type { CardSecrets } from "@/components/cards/card-back";

type RevealedCard = CardSecrets & { id: string };

export function useCardReveal(collection: "debitCards" | "creditCards") {
  const { actions } = useVault();
  const [revealed, setRevealed] = useState<RevealedCard | undefined>();
  const pending = useRef<string | undefined>(undefined);

  const hide = useCallback(() => {
    pending.current = undefined;
    setRevealed(undefined);
  }, []);

  useAutoHide(revealed !== undefined, hide);

  function toggle(id: string) {
    if (revealed?.id === id || pending.current === id) return hide();
    pending.current = id;
    const failed = () => {
      if (pending.current !== id) return;
      pending.current = undefined;
      toast.error("Couldn't open the card details", { description: "Unlock your vault and try again." });
    };
    actions.reveal(collection, id).then((card) => {
      if (pending.current !== id) return;
      if (!card) return failed();
      pending.current = undefined;
      setRevealed({ id, number: card.number, expiry: card.expiry, cvv: card.cvv ?? "", pin: card.pin ?? "" });
    }, failed);
  }

  function flipBack(id: string) {
    document.getElementById(stripTabId(id))?.focus({ preventScroll: true });
    hide();
  }

  return { revealed, toggle, hide, flipBack };
}
