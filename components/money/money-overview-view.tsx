"use client";

import Link from "next/link";
import { Plus, Zap } from "lucide-react";
import { formatRelative } from "@/lib/format";
import { getMoneySummary, type MoneyCategory, type MoneyCategoryId } from "@/lib/money";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/money/amount";
import { MoneyControls } from "@/components/money/money-controls";
import { MoneyOwedSection } from "@/components/money/money-owed-section";
import { CibilScoreCard } from "@/components/money/cibil-score-card";
import { CreditUtilization } from "@/components/money/credit-utilization";
import { MoneySection } from "@/components/money/money-section";
import { SmsSyncStatus } from "@/components/money/sms-sync-status";
import { TransactionHistory } from "@/components/money/transaction-history";
import { useMoneyEditor } from "@/components/money/use-money-editor";
import { useShowAmounts } from "@/components/money/use-show-amounts";
import { AmountsToggle } from "@/components/money/amounts-toggle";

type MoneyOverviewViewProps = { startAdding?: boolean };

const emptyText: Record<MoneyCategoryId, string> = {
  bank: "No bank accounts yet.",
  wallets: "No wallets yet.",
  cash: "No cash added yet.",
  investments: "No mutual funds or stocks yet.",
  cards: "No credit cards yet.",
};

export function MoneyOverviewView({ startAdding = false }: MoneyOverviewViewProps) {
  const state = useVault();
  const [show] = useShowAmounts();
  const editor = useMoneyEditor(startAdding);
  const { categories, total, outstanding, surplus, net, owed, creditLimit, excluded, updatedOn, count, hasDues } = getMoneySummary(state);

  const section = ({ id, label, icon, tint, kinds, entries }: MoneyCategory) => (
    <MoneySection
      key={id}
      id={id}
      label={label}
      icon={icon}
      tint={tint}
      entries={entries}
      emptyText={emptyText[id]}
      show={show}
      onEdit={editor.edit}
      onDelete={editor.requestDelete}
    >
      {(id !== "cash" || entries.length === 0) && (
        <Button
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground md:size-9"
          aria-label={`Add to ${label}`}
          onClick={() => editor.add(kinds)}
        >
          <Plus aria-hidden />
        </Button>
      )}
    </MoneySection>
  );

  return (
    <div className="space-y-4 md:space-y-6">
      <section aria-label="Total money" className="rounded-xl border bg-card p-4 shadow-card md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm text-muted-foreground">{hasDues ? "Left after paying your dues" : "Total money"}</h2>
            <p className="mt-1 text-3xl font-semibold tracking-tight wrap-anywhere md:text-4xl">
              <Amount value={hasDues ? net : total} show={show} />
            </p>
          </div>
          <AmountsToggle className="-mt-2 -mr-2" />
        </div>

        {hasDues && (
          <dl className="mt-4 max-w-sm border-t pt-2">
            {[
              { label: "Total money", value: total, sign: "" },
              { label: "Surplus on cards", value: surplus, sign: "+" },
              { label: "You owe on cards", value: outstanding, sign: "−" },
              { label: "Money you owe", value: owed, sign: "−" },
            ]
              .filter((row) => (row.label !== "Money you owe" && row.label !== "Surplus on cards") || row.value > 0)
              .map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4 py-1">
                <dt className="text-sm">{row.label}</dt>
                <dd className="text-sm wrap-anywhere">
                  {row.sign && (
                    <span aria-hidden className="mr-1.5 text-muted-foreground">
                      {row.sign}
                    </span>
                  )}
                  <Amount value={row.value} show={show} />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {excluded.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{excluded.length} categories not counted. See Controls below.</p>}

        {updatedOn && <p className="mt-3 text-xs text-muted-foreground">Last updated {formatRelative(updatedOn)}</p>}

        <div className="mt-4 flex gap-2">
          {count > 0 && (
            <Button className="h-11 flex-1 px-4 sm:flex-none md:h-9" asChild>
              <Link href="/money/update">
                <Zap aria-hidden />
                Quick update
              </Link>
            </Button>
          )}
          <Button variant={count > 0 ? "outline" : "default"} className="h-11 flex-1 px-4 sm:flex-none md:h-9" onClick={() => editor.add()}>
            <Plus aria-hidden />
            Add
          </Button>
        </div>
      </section>

      <SmsSyncStatus />

      <section aria-labelledby="money-have" className="space-y-3">
        <h2 id="money-have" className="text-base font-semibold tracking-tight">
          What you have
        </h2>
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">{categories.filter((item) => item.id !== "cards").map(section)}</div>
      </section>

      <section aria-labelledby="money-owe" className="space-y-3">
        <div>
          <h2 id="money-owe" className="text-base font-semibold tracking-tight">
            What you owe
          </h2>
          {creditLimit > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              Total credit limit <Amount value={creditLimit} show={show} className="font-medium text-foreground" />
            </p>
          )}
          <CreditUtilization cards={state.creditCards} show={show} />
        </div>
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">{categories.filter((item) => item.id === "cards").map(section)}</div>
      </section>

      <MoneyOwedSection show={show} />

      <TransactionHistory show={show} />

      <MoneyControls />

      <CibilScoreCard />

      {editor.overlays}
    </div>
  );
}
