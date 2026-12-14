"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useAutoHide } from "@/lib/use-auto-hide";
import { useVault } from "@/lib/vault-store";
import type { ItemOf } from "@/lib/vault-store-core";
import { stripTabId } from "@/components/common/selectable-strip";
import type { AccountSecrets } from "@/components/finance/account-back";

type RevealCollection = "bankAccounts" | "debitCards" | "creditCards";

export function useRevealFlip<K extends RevealCollection, R extends object>(collection: K, toRevealed: (item: ItemOf<K>) => R, noun = "details") {
  const { actions } = useVault();
  const [revealed, setRevealed] = useState<(R & { id: string }) | undefined>();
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
      toast.error(`Couldn't open the ${noun}`, { description: "Unlock your vault and try again." });
    };
    actions.reveal(collection, id).then((item) => {
      if (pending.current !== id) return;
      if (!item) return failed();
      pending.current = undefined;
      if (document.visibilityState === "hidden") return;
      setRevealed({ ...toRevealed(item), id });
    }, failed);
  }

  function flipBack(id: string) {
    document.getElementById(stripTabId(id))?.focus({ preventScroll: true });
    hide();
  }

  return { revealed, toggle, hide, flipBack };
}

export function useAccountReveal() {
  return useRevealFlip(
    "bankAccounts",
    (account): AccountSecrets => ({ accountNumber: account.accountNumber, ifsc: account.ifsc, upiId: account.upiId ?? "" }),
    "account details"
  );
}
