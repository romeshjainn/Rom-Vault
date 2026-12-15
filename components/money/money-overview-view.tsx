"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownUp, Plus, Zap } from "lucide-react";
import type { MoneyCategoryId } from "@/lib/types";
import { formatRelative } from "@/lib/format";
import {
  DEFAULT_MONEY_ORDER,
  getFinancialSummary,
  getMoneyCategoryTotals,
  getMoneySummary,
  resolveMoneyOrder,
  sumMoney,
  type MoneyCategory,
  type SummaryCategoryId,
} from "@/lib/money";
import { cn } from "@/lib/utils";
import { daysLeftLabel, getOpenBills, summarizeBills } from "@/lib/card-bills";
import { useToday } from "@/lib/use-today";
import { nextSalary } from "@/lib/finance/selectors";
import { formatDate } from "@/lib/format";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/money/amount";
import { CATEGORY_META, CategoryOrderList } from "@/components/money/category-order-list";
import { CibilScoreCard } from "@/components/money/cibil-score-card";
import { CreditUtilization } from "@/components/money/credit-utilization";
import { DebitCardsSection } from "@/components/money/debit-cards-section";
import { MoneyControls } from "@/components/money/money-controls";
import { MoneyOwedSection } from "@/components/money/money-owed-section";
import { PfInvestmentsSection } from "@/components/money/pf-investments-section";
import { MoneySection } from "@/components/money/money-section";
import { SmsSyncStatus } from "@/components/money/sms-sync-status";
import { TransactionHistory } from "@/components/money/transaction-history";
import { useMoneyEditor } from "@/components/money/use-money-editor";
import { useShowAmounts } from "@/components/money/use-show-amounts";
import { AmountsToggle } from "@/components/money/amounts-toggle";

type MoneyOverviewViewProps = { startAdding?: boolean };

const emptyText: Record<SummaryCategoryId, string> = {
  bank: "No bank accounts yet.",
  wallets: "No wallets yet.",
  cash: "No cash added yet.",
  investments: "No mutual funds or stocks yet.",
  cards: "No credit cards yet.",
};

const sameOrder = (a: readonly MoneyCategoryId[], b: readonly MoneyCategoryId[]) => a.length === b.length && a.every((id, index) => id === b[index]);

export function MoneyOverviewView({ startAdding = false }: MoneyOverviewViewProps) {
  const state = useVault();
  const { actions, preferences } = state;
  const [show] = useShowAmounts();
  const [reordering, setReordering] = useState(false);
  const editor = useMoneyEditor(startAdding);
  const { categories, surplus, net, excluded, updatedOn, count, hasDues } = getMoneySummary(state);
  const { totalMoney: total, cardLiabilities: outstanding, personalDebts: owed, receivables, pf, byCategory } = getFinancialSummary(state);
  const today = useToday();
  const bills = getOpenBills(state.creditCards, today);
  const dues = summarizeBills(bills).due;
  const nextBill = bills[0];
  const salary = nextSalary(state, today);
  const cardAmount = dues || outstanding || surplus;
  const cardState = dues > 0 ? "Due" : outstanding > 0 ? "Owed" : surplus > 0 ? "Extra" : "Nothing to pay";
  const order = resolveMoneyOrder(preferences.moneyOrder);
  const totals = getMoneyCategoryTotals(state);
  const hasCash = state.holdings.some((holding) => holding.kind === "cash");

  const byId = (id: SummaryCategoryId) => categories.find((item) => item.id === id)!;
  const summaryByCategory: Partial<Record<MoneyCategoryId, MoneyCategory>> = {
    "bank-accounts": byId("bank"),
    wallets: { ...byId("wallets"), label: CATEGORY_META.wallets.label, entries: [...byId("wallets").entries, ...byId("cash").entries] },
    "credit-cards": byId("cards"),
  };
  const addKinds: Partial<Record<MoneyCategoryId, MoneyCategory["kinds"]>> = {
    wallets: hasCash ? ["wallet"] : ["wallet", "cash"],
  };
  const sectionIds: Partial<Record<MoneyCategoryId, SummaryCategoryId>> = {
    "bank-accounts": "bank",
    wallets: "wallets",
    "credit-cards": "cards",
  };

  function renderCategory(id: MoneyCategoryId) {
    if (id === "money-owed") return <MoneyOwedSection key={id} show={show} />;
    if (id === "pf-investments")
      return (
        <PfInvestmentsSection
          key={id}
          entries={byId("investments").entries}
          show={show}
          onAddInvestment={() => editor.add(["mutual-fund", "stock"])}
          onEdit={editor.edit}
          onDelete={editor.requestDelete}
        />
      );
    if (id === "debit-cards") return <DebitCardsSection key={id} cards={state.debitCards} accounts={state.bankAccounts} />;
    const category = summaryByCategory[id]!;
    const sectionId = sectionIds[id]!;
    const label = CATEGORY_META[id].label;
    return (
      <MoneySection
        key={id}
        id={sectionId}
        label={label}
        icon={category.icon}
        tint={category.tint}
        tag={CATEGORY_META[id].tag}
        entries={category.entries}
        emptyText={id === "wallets" ? "No wallets or cash yet." : emptyText[sectionId]}
        show={show}
        onEdit={editor.edit}
        onDelete={editor.requestDelete}
        footer={
          id === "credit-cards" && state.creditCards.length > 0 ? (
            <div className="border-t px-4 pt-2 pb-3 md:px-5">
              <CreditUtilization cards={state.creditCards} show={show} />
            </div>
          ) : undefined
        }
      >
        <Button
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground md:size-9"
          aria-label={`Add to ${label}`}
          onClick={() => editor.add(addKinds[id] ?? category.kinds)}
        >
          <Plus aria-hidden />
        </Button>
      </MoneySection>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <section aria-label="Total money" className="rounded-2xl border border-cat-bank/20 bg-cat-bank/10 p-4 shadow-card md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm text-muted-foreground">{hasDues ? "Left after paying your dues" : "Total money"}</h2>
            <p className="mt-1 text-3xl font-bold tracking-tight wrap-anywhere md:text-4xl">
              <Amount value={hasDues ? net : total} show={show} />
            </p>
          </div>
          <AmountsToggle className="-mt-2 -mr-2" />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2">
          {state.creditCards.length > 0 && (
            <div className="col-span-2 rounded-xl border bg-card px-3 py-2">
              <dt className="text-xs text-muted-foreground">Credit cards</dt>
              <dd className="mt-0.5">
                <p className={cn("flex flex-wrap items-baseline gap-x-1.5 text-xl font-semibold wrap-anywhere", (dues > 0 || outstanding > 0) && "text-destructive", cardState === "Extra" && "text-cat-bank")}>
                  <span className="text-sm">{cardState}</span>
                  {cardAmount > 0 && <Amount value={cardAmount} show={show} />}
                  {surplus > 0 && cardState !== "Extra" && (
                    <span className="ml-auto text-sm text-cat-bank">
                      Extra <Amount value={surplus} show={show} />
                    </span>
                  )}
                </p>
                <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {nextBill ? <span>{daysLeftLabel(nextBill)}</span> : outstanding > 0 && <span>No bill due</span>}
                  {dues > 0 && outstanding > 0 && (
                    <span>
                      Total owed <Amount value={outstanding} show={show} />
                    </span>
                  )}
                </p>
              </dd>
            </div>
          )}
          {[
            { label: "Total money", value: total, sign: "", shown: true },
            { label: "Money you owe", value: owed, sign: "−", shown: owed > 0 },
            { label: "Wallet balance", value: sumMoney([byCategory.wallets, byCategory.cash]), sign: "", shown: true },
            {
              label: "Salary",
              value: salary?.config.amount,
              sign: "",
              shown: true,
              note: salary ? `Expected ${formatDate(salary.dueOn)}` : "Not set up",
            },
            { label: "Investments", value: sumMoney([byCategory.investments, -pf]), sign: "", shown: true },
            { label: "PF", value: pf, sign: "", shown: true },
          ]
            .filter((row) => row.shown)
            .map((row) => (
              <div key={row.label} className="rounded-xl border bg-card px-3 py-2">
                <dt className="text-xs text-muted-foreground">{row.label}</dt>
                <dd className={cn("mt-0.5 text-base font-semibold wrap-anywhere", row.sign === "−" && "text-destructive", row.sign === "+" && "text-cat-bank")}>
                  {row.sign && (
                    <span aria-hidden className="mr-1">
                      {row.sign}
                    </span>
                  )}
                  {row.value !== undefined && <Amount value={row.value} show={show} />}
                  {row.note && <span className="block text-xs font-normal text-muted-foreground">{row.note}</span>}
                </dd>
              </div>
            ))}
        </dl>

        {receivables > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Owed to you <Amount value={receivables} show={show} className="font-medium text-foreground" />. Not counted in Total Money.
          </p>
        )}

        {excluded.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{excluded.length} categories not counted. See Controls below.</p>}

        {updatedOn && <p className="mt-3 text-xs text-muted-foreground">Last updated {formatRelative(updatedOn)}</p>}

        <div className="mt-3 flex gap-2">
          {count > 0 && (
            <Button className="h-11 flex-1 px-4 sm:flex-none md:h-9" asChild>
              <Link href="/money/update">
                <Zap aria-hidden />
                Quick update
              </Link>
            </Button>
          )}
          <Button
            variant={count > 0 ? "outline" : "default"}
            className="h-11 flex-1 px-4 sm:flex-none md:h-9"
            onClick={() => editor.add()}
          >
            <Plus aria-hidden />
            Add
          </Button>
        </div>
      </section>

      <SmsSyncStatus />

      {reordering ? (
        <CategoryOrderList
          order={order}
          totals={totals}
          show={show}
          isDefault={sameOrder(order, DEFAULT_MONEY_ORDER)}
          onChange={(next) => actions.setPreference("moneyOrder", next)}
          onRestore={() => actions.setPreference("moneyOrder", [...DEFAULT_MONEY_ORDER])}
          onDone={() => setReordering(false)}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight">Your money</h2>
            <Button variant="outline" className="h-11 gap-1.5 px-3 md:h-9" onClick={() => setReordering(true)}>
              <ArrowDownUp aria-hidden />
              Reorder
            </Button>
          </div>
          <div className="space-y-3 md:space-y-4">{order.map(renderCategory)}</div>
        </>
      )}

      <TransactionHistory show={show} />

      <MoneyControls />

      <CibilScoreCard />

      {editor.overlays}
    </div>
  );
}
