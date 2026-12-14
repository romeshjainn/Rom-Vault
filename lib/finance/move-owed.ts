import { nowIso } from "@/lib/format";
import { debtFromOwed, unmovedOwed, type DebtState } from "@/lib/finance/selectors";
import type { OwedEntry } from "@/lib/types";
import type { CommitSave } from "@/lib/vault-store-core";

export function pendingOwedEntries(state: DebtState): OwedEntry[] {
  return unmovedOwed(state);
}

export function planMoveOwed(state: DebtState, at = nowIso()): CommitSave[] {
  return unmovedOwed(state).map((entry) => ({ key: "debts", item: debtFromOwed(entry, at) }));
}
