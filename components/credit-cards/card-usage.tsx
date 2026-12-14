"use client";

import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CreditCard } from "@/lib/types";
import { cardEntry } from "@/lib/money";
import { CREDIT_LIMIT_MAX, amount, availableOf, utilizationOf, utilizationTone } from "@/lib/credit-cards";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Amount } from "@/components/money/amount";
import { BalanceInput } from "@/components/money/balance-input";
import { useUpdateBalance } from "@/components/money/use-update-balance";

type CardUsageProps = { card: CreditCard; show: boolean };

const toneBar = { low: "*:bg-primary", medium: "*:bg-warning", high: "*:bg-destructive" };

export function CardUsage({ card, show }: CardUsageProps) {
  const { updateBalance } = useUpdateBalance();
  const [editing, setEditing] = useState(false);
  const entry = cardEntry(card);
  const hasLimit = card.creditLimit > 0;
  const used = utilizationOf(card);
  const percent = Math.min(100, Math.max(0, used));

  return (
    <section aria-label={`${card.nickname} usage`} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        {editing ? (
          <div className="flex flex-1 items-start gap-2">
            <BalanceInput
              id={`balance-${entry.id}`}
              label={`${card.nickname} amount owed`}
              value={entry.amount}
              max={CREDIT_LIMIT_MAX}
              show
              autoFocus
              onCommit={(value, edit) => updateBalance(entry, value, edit)}
              onClose={() => setEditing(false)}
              className="max-w-56 flex-1"
            />
            <Button variant="outline" size="icon" className="size-11 shrink-0 md:size-9" aria-label="Save amount owed">
              <Check aria-hidden />
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="group -mx-1.5 flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-left text-sm outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring md:min-h-9"
          >
            <Amount value={card.outstanding} show={show} surplus className="font-medium whitespace-nowrap" />
            {card.outstanding >= 0 && <span className="text-muted-foreground">used</span>}
            <span className="sr-only">, update amount owed</span>
            <Pencil className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden />
          </button>
        )}
        {hasLimit && !editing && (
          <p className="text-sm whitespace-nowrap text-muted-foreground">
            <span className="font-mono tabular-nums">{amount(availableOf(card), show)}</span> available
          </p>
        )}
      </div>

      {hasLimit && (
        <Progress
          value={percent}
          aria-label={`${card.nickname} credit used`}
          getValueLabel={() => `${Math.round(used)}% of limit used`}
          className={cn(
            "h-1.5 *:rounded-full *:duration-250 *:ease-out-quart motion-reduce:*:transition-none",
            toneBar[utilizationTone(percent)]
          )}
        />
      )}

      {hasLimit && (
        <p className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Credit limit <span className="font-mono tabular-nums">{amount(card.creditLimit, show)}</span>
          </span>
          <span>
            <span className="font-mono tabular-nums">{Math.round(used)}%</span> utilised
          </span>
        </p>
      )}
    </section>
  );
}
