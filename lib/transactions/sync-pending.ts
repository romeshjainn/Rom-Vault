import { byId } from "@/lib/selectors";
import { nowIso } from "@/lib/format";
import { replayPending, type MoneyItem, type MoneyState } from "@/lib/transactions/balance";
import type { PendingQueue } from "@/lib/transactions/pending-store";
import type { MoneyCollection, Transaction } from "@/lib/types";

export type PendingSyncDeps = {
  queue: Pick<PendingQueue, "entries" | "remove">;
  pull: () => Promise<void>;
  state: () => MoneyState & { transactions: Transaction[] };
  save: (collection: MoneyCollection, item: MoneyItem) => void;
  saveLog: (entry: Transaction) => void;
  flush: () => Promise<void>;
  push: () => Promise<void>;
  now?: () => string;
};

export type PendingSyncResult = { synced: number; skipped: number };

export async function syncPendingTransactions(deps: PendingSyncDeps): Promise<PendingSyncResult> {
  const pending = [...deps.queue.entries()];
  if (!pending.length) return { synced: 0, skipped: 0 };
  await deps.pull();
  const now = deps.now ?? nowIso;
  const done: string[] = [];
  let synced = 0;
  let skipped = 0;
  for (const entry of pending) {
    const state = deps.state();
    const { collection, id } = entry.target;
    const base = byId<MoneyItem>(state[collection], id);
    if (!base || byId(state.transactions, entry.id)) {
      skipped++;
      done.push(entry.id);
      continue;
    }
    const { item, log } = replayPending(collection, base, entry, now());
    deps.save(collection, item);
    deps.saveLog(log);
    synced++;
    done.push(entry.id);
  }
  await deps.flush();
  await deps.queue.remove(done);
  await deps.push();
  return { synced, skipped };
}
