import { pendingOwedEntries, planMoveOwed } from "@/lib/finance/move-owed";
import type { DataMigration } from "@/lib/migrations/runner";

export const MOVE_OWED_ID = "move-owed-to-debts";

export const DATA_MIGRATIONS: readonly DataMigration[] = [
  {
    id: MOVE_OWED_ID,
    title: "Move Money Owed into Debts",
    description: "Copies your Money Owed entries into the Debts list. The old entries are kept, and nothing is copied twice.",
    requiresSchema: /debts/i,
    requiresMessage: "The debts database update isn't applied yet.",
    detect: (state) => pendingOwedEntries(state).length > 0,
    plan: (state) => planMoveOwed(state),
  },
];
