"use client";

import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { CREDIT_LIMIT_MAX } from "@/lib/credit-cards";
import { formatDateTime } from "@/lib/format";
import type { MoneyEntry } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/money/amount";
import { BalanceInput } from "@/components/money/balance-input";
import { useUpdateBalance } from "@/components/money/use-update-balance";

type EditableBalanceProps = { entry: MoneyEntry; label: string; show: boolean };

export function EditableBalance({ entry, label, show }: EditableBalanceProps) {
  const { updateBalance } = useUpdateBalance();
  const [editing, setEditing] = useState(false);

  return (
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      {editing ? (
        <div className="mt-1 flex items-start gap-2">
          <BalanceInput
            id={`balance-${entry.id}`}
            label={`${entry.title} ${label.toLowerCase()}`}
            value={entry.amount}
            max={entry.source.type === "card" ? CREDIT_LIMIT_MAX : undefined}
            show
            spend={entry.source.type === "card" ? "add" : "subtract"}
            autoFocus
            onCommit={(amount, edit) => updateBalance(entry, amount, edit)}
            onClose={() => setEditing(false)}
            className="max-w-64 flex-1"
          />
          <Button variant="outline" size="icon" className="size-11 shrink-0 md:size-9" aria-label="Save balance">
            <Check aria-hidden />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="-mx-2 flex min-h-11 max-w-full items-center gap-2 rounded-lg px-2 text-left outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="sr-only">Update</span>
          <Amount value={entry.amount} show={show} surplus={entry.source.type === "card"} className="truncate text-metric" />
          <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      )}
      <p className="mt-0.5 text-xs text-muted-foreground">
        {entry.updatedOn ? `Updated ${formatDateTime(entry.updatedOn)}` : "Tap to update any time"}
      </p>
    </div>
  );
}
