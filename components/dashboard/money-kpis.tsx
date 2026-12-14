import Link from "next/link";
import { cn } from "@/lib/utils";
import type { FinancialSummary } from "@/lib/money";
import { Amount } from "@/components/money/amount";

type MoneyKpisProps = {
  summary: Pick<FinancialSummary, "totalMoney" | "cardLiabilities" | "personalDebts">;
  hasMoney: boolean;
  show: boolean;
  className?: string;
};

const tileClass =
  "flex min-h-20 flex-col justify-between gap-1.5 rounded-xl border bg-card p-3 shadow-card outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring md:p-4";
const valueClass = "font-sans text-xl leading-none font-semibold tracking-tight wrap-anywhere md:text-2xl";

export function MoneyKpis({ summary, hasMoney, show, className }: MoneyKpisProps) {
  if (!hasMoney) {
    return (
      <section aria-label="Money at a glance" className={className}>
        <Link href="/money?new=1" className={tileClass}>
          <span className="text-xs font-medium text-muted-foreground">Total Money</span>
          <span className="text-sm font-semibold">Add a balance</span>
          <span className="text-xs text-muted-foreground">Bank, wallet, cash or investments</span>
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Money at a glance" className={cn("grid grid-cols-2 gap-2 md:gap-3", className)}>
      <Link href="/money" className={cn(tileClass, "col-span-2")}>
        <span className="text-xs font-medium text-muted-foreground">Total Money</span>
        <Amount value={summary.totalMoney} show={show} className={valueClass} />
      </Link>
      <Link href="/credit-cards" className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">Credit Card Liabilities</span>
        <Amount value={summary.cardLiabilities} show={show} className={cn(valueClass, summary.cardLiabilities > 0 && "text-destructive")} />
      </Link>
      <Link href="/money#money-owed" className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">Money You Owe</span>
        <Amount value={summary.personalDebts} show={show} className={cn(valueClass, summary.personalDebts > 0 && "text-destructive")} />
      </Link>
    </section>
  );
}
