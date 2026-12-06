"use client";

import Link from "next/link";
import { CircleCheck, Eye, EyeOff, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { bankFace, bankInitials } from "@/lib/banks";
import { billUrgency, daysLeftLabel, type BillTone, type BillUrgency, type CardBill } from "@/lib/card-bills";
import { endingOf, formatShortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/money/amount";
import { DashboardSection } from "@/components/dashboard/dashboard-section";

type BillAlertsProps = {
  bills: CardBill[];
  show: boolean;
  onToggleShow: () => void;
  onMarkPaid: (bill: CardBill) => void;
  onAddBill: (bill: CardBill) => void;
};

const URGENCY_RANK: Record<BillUrgency, number> = { overdue: 0, warning: 1, normal: 2 };
const NO_DATE = Number.MAX_SAFE_INTEGER;

const red = { card: "border-destructive/35 bg-destructive/10", pill: "bg-destructive text-background" };
const amber = { card: "border-warning/40 bg-warning/12", pill: "bg-warning text-background" };
const plain = { card: "bg-card", pill: "bg-foreground text-background" };

const tone: Record<BillTone, { card: string; pill: string }> = {
  overdue: red,
  urgent: red,
  soon: amber,
  generated: plain,
  upcoming: plain,
  autopay: plain,
  paid: plain,
  idle: plain,
};

function sortAlerts(bills: CardBill[]) {
  return [...bills].sort(
    (a, b) => URGENCY_RANK[billUrgency(a)] - URGENCY_RANK[billUrgency(b)] || (a.daysLeft ?? NO_DATE) - (b.daysLeft ?? NO_DATE)
  );
}

export function BillAlerts({ bills, show, onToggleShow, onMarkPaid, onAddBill }: BillAlertsProps) {
  const sorted = sortAlerts(bills);
  const overdue = sorted.filter((bill) => billUrgency(bill) === "overdue").length;
  const soon = sorted.filter((bill) => billUrgency(bill) === "warning").length;
  const summary = [overdue > 0 && `${overdue} overdue`, soon > 0 && `${soon} due soon`].filter(Boolean).join(", ");

  return (
    <DashboardSection
      id="home-bills"
      title="Credit card bills"
      count={sorted.length}
      description={summary || undefined}
      className="scroll-mt-20"
      action={
        sorted.some((bill) => bill.statement) && (
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 h-11 gap-1.5 text-[13px] text-muted-foreground md:h-8"
            aria-pressed={show}
            onClick={onToggleShow}
          >
            {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {show ? "Hide amounts" : "Show amounts"}
          </Button>
        )
      }
    >
      {sorted.length === 0 ? (
        <p className="flex min-h-14 items-center gap-2.5 rounded-xl border bg-card px-4 text-sm text-muted-foreground shadow-card">
          <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
          No card bills to pay
        </p>
      ) : (
        <ul className="-my-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] md:[scrollbar-width:thin]">
            {sorted.map((bill) => {
              const { card, dueDate } = bill;
              const actionClass =
                "absolute top-1 right-1 size-11 text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:size-9";
              const colors = tone[bill.tone];
              return (
                <li
                  key={bill.key}
                  className={cn("relative w-[85%] shrink-0 snap-start overflow-hidden rounded-2xl border shadow-card md:w-[45%] xl:w-[31%]", colors.card)}
                >
                  <Link
                    href={`/credit-cards?id=${card.id}`}
                    aria-label={`${card.nickname}, ${daysLeftLabel(bill)}`}
                    className="flex flex-col gap-2.5 rounded-2xl px-4 pt-3 pb-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="flex min-w-0 items-baseline gap-2 pr-10 md:pr-8">
                      <span className="truncate text-sm font-bold tracking-tight">{card.bankName}</span>
                      <span className="truncate text-xs text-muted-foreground">{card.nickname}</span>
                      <span className="ml-auto shrink-0 font-mono text-sm font-semibold tabular-nums">{endingOf(card.number, "••")}</span>
                    </span>
                    <span className="flex items-end justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden
                          className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-face-foreground", bankFace(card.bank, card.bankName))}
                        >
                          {bankInitials(card.bank, card.bankName)}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          {bill.amount !== undefined ? (
                            <Amount value={bill.amount} show={show} className="font-sans text-xl leading-tight font-bold tracking-tight" />
                          ) : (
                            <span className="text-sm leading-tight font-semibold text-muted-foreground">Amount not added</span>
                          )}
                          <span className="truncate text-xs text-muted-foreground">
                            {dueDate ? `Due ${formatShortDate(dueDate)}` : "Due date not added"}
                            {card.autopay && ", autopay on"}
                          </span>
                        </span>
                      </span>
                      <span className={cn("shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold whitespace-nowrap", colors.pill)}>
                        {daysLeftLabel(bill)}
                      </span>
                    </span>
                  </Link>
                  {bill.statement ? (
                    <Button variant="ghost" size="icon" className={actionClass} aria-label={`Mark ${card.nickname} as paid`} title="Mark paid" onClick={() => onMarkPaid(bill)}>
                      <CircleCheck aria-hidden />
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon" className={actionClass} aria-label={`Add bill for ${card.nickname}`} title="Add bill" onClick={() => onAddBill(bill)}>
                      <Plus aria-hidden />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
      )}
    </DashboardSection>
  );
}
