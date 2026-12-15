"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, CreditCard as CardIcon, ExternalLink, Plus } from "lucide-react";
import type { BankAccount, DebitCard } from "@/lib/types";
import { byId, accountLabel } from "@/lib/selectors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CategoryTag } from "@/components/money/category-tag";

type DebitCardsSectionProps = { cards: DebitCard[]; accounts: BankAccount[] };

export function DebitCardsSection({ cards, accounts }: DebitCardsSectionProps) {
  const [open, setOpen] = useState(false);

  return (
    <section id="debit-cards" aria-labelledby="debit-cards-heading" className="scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4 md:pl-5">
        <h2 id="debit-cards-heading" className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="debit-cards-panel"
            onClick={() => setOpen(!open)}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-current/10 text-cat-card">
              <CardIcon className="size-4" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <span className="text-sm leading-tight font-semibold tracking-tight">Debit Cards</span>
              <CategoryTag type="info" />
            </span>
            <span className="font-mono text-sm text-muted-foreground tabular-nums">{cards.length}</span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
          </button>
        </h2>
        <Button variant="ghost" size="icon" className="size-11 text-muted-foreground md:size-9" aria-label="Add to Debit Cards" asChild>
          <Link href="/debit-cards?new=1">
            <Plus aria-hidden />
          </Link>
        </Button>
      </div>
      <div id="debit-cards-panel" hidden={!open}>
        {cards.length > 0 ? (
          <ul className="divide-y border-t">
            {cards.map((card) => {
              const account = byId(accounts, card.accountId);
              return (
                <li key={card.id}>
                  <Link
                    href={`/debit-cards?id=${card.id}`}
                    className="flex min-h-14 items-center gap-3 py-2.5 pr-4 pl-4 outline-none transition-colors duration-150 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:pl-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{card.nickname}</span>
                      <span className="block truncate text-xs text-muted-foreground">{account ? `Linked to ${accountLabel(account)}` : "Not linked to an account"}</span>
                    </span>
                    <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-t px-4 py-4 text-sm text-muted-foreground md:px-5">No debit cards yet.</p>
        )}
        <p className="border-t px-4 py-2 text-xs text-muted-foreground md:px-5">Spends from the linked bank account, so it isn&apos;t counted again in your total.</p>
      </div>
    </section>
  );
}
