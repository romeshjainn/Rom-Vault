"use client";

import { useSyncExternalStore } from "react";
import { getShownAmountsOverride, setShownAmounts, shownAmounts, subscribeShownAmounts } from "@/lib/show-amounts";
import { useVault } from "@/lib/vault-store";

const noOverride = () => null;

export function useShowAmounts() {
  const masked = useVault().preferences.maskByDefault;
  const current = useSyncExternalStore(subscribeShownAmounts, getShownAmountsOverride, noOverride);
  const show = shownAmounts(masked, current);
  return [show, () => setShownAmounts(masked, !show)] as const;
}
