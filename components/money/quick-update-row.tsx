"use client";

import { useState } from "react";
import { Check, Undo2 } from "lucide-react";
import { sameAmount } from "@/lib/balances";
import { CREDIT_LIMIT_MAX } from "@/lib/credit-cards";
import { formatRelative } from "@/lib/format";
import type { MoneyEntry } from "@/lib/money";
import { Amount } from "@/components/money/amount";
import { BalanceInput } from "@/components/money/balance-input";
import { EntryMeta } from "@/components/money/entry-meta";
import { useUpdateBalance } from "@/components/money/use-update-balance";

type QuickUpdateRowProps = { entry: MoneyEntry; show: boolean; onEnter: (input: HTMLInputElement) => void };

export function QuickUpdateRow({ entry, show, onEnter }: QuickUpdateRowProps) {
  const { setBalance, restore } = useUpdateBalance();
  const [before, setBefore] = useState<MoneyEntry | undefined>();
  const changed = before !== undefined && !sameAmount(before.amount, entry.amount);
  const canUndo = changed && before.amount !== undefined;
  const metaId = `quick-${entry.id}-meta`;

  return (
    <li className="flex min-h-16 items-center gap-2 px-4 py-2 md:px-5">
      <div className="min-w-0 flex-1">
        <label htmlFor={`quick-${entry.id}`} className="block truncate text-sm font-medium">
          {entry.title}
        </label>
        <div id={metaId} className="min-w-0">
          {canUndo ? (
            <button
              type="button"
              aria-label={`Undo ${entry.title}`}
              onClick={() => restore(before.source)}
              className="relative flex max-w-full items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Check className="size-3.5 shrink-0 text-success" aria-hidden />
              <s className="truncate">
                <Amount value={before.amount} show={show} surplus={before.source.type === "card"} />
              </s>
              <Undo2 className="size-3.5 shrink-0" aria-hidden />
            </button>
          ) : changed ? (
            <span className="flex items-center gap-1 text-xs text-success">
              <Check className="size-3.5 shrink-0" aria-hidden />
              Saved
            </span>
          ) : entry.updatedOn ? (
            <span className="block truncate text-xs text-muted-foreground">Updated {formatRelative(entry.updatedOn)}</span>
          ) : (
            <EntryMeta entry={entry} show={show} />
          )}
        </div>
      </div>
      <span role="status" className="sr-only">
        {changed && `${entry.title} saved`}
      </span>
      <BalanceInput
        id={`quick-${entry.id}`}
        label={`${entry.title} balance`}
        aria-describedby={metaId}
        value={entry.amount}
        max={entry.source.type === "card" ? CREDIT_LIMIT_MAX : undefined}
        show={show}
        spend={entry.source.type === "card" ? "add" : "subtract"}
        enterKeyHint="next"
        onEnter={onEnter}
        onCommit={(amount, edit) => {
          if (!changed) setBefore(entry);
          setBalance(entry, amount, edit);
        }}
        className="w-44 shrink-0 sm:w-56"
      />
    </li>
  );
}
