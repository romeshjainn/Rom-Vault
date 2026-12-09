import Link from "next/link";
import { cn } from "@/lib/utils";
import { balancePercent, type MoneySummary } from "@/lib/money";
import { Amount } from "@/components/money/amount";

type MoneyKpisProps = {
  summary: Pick<MoneySummary, "total" | "net" | "outstanding" | "count" | "hasCards" | "hasDues">;
  show: boolean;
  className?: string;
};

const tileClass =
  "flex min-h-20 flex-col justify-between gap-1.5 rounded-xl border bg-card p-3 shadow-card outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring md:p-4";
const valueClass = "font-sans text-xl leading-none font-semibold tracking-tight md:text-2xl";

function meterTone(percent: number) {
  if (percent >= 50) return "fill-success";
  if (percent >= 20) return "fill-warning";
  return "fill-destructive";
}

export function MoneyKpis({ summary, show, className }: MoneyKpisProps) {
  const percent = balancePercent(summary);
  const clamped = percent === undefined ? undefined : Math.max(0, Math.min(100, percent));

  if (summary.count === 0) {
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
      <Link href="/money" className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">Total Money</span>
        <Amount value={summary.total} show={show} className={valueClass} />
        <span className="text-xs text-muted-foreground">Banks, wallets and investments</span>
      </Link>
      <Link href={summary.hasCards ? "/credit-cards" : "/money"} className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">After card dues</span>
        <Amount value={summary.net} show={show} className={cn(valueClass, summary.net < 0 && "text-destructive")} />
        {clamped === undefined || !summary.hasDues ? (
          <span className="text-xs text-muted-foreground">No card dues</span>
        ) : (
          <svg
            role="meter"
            aria-label="Money left after card dues"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
            aria-valuetext={`${clamped}% left after card dues`}
            className="block h-1.5 w-full overflow-hidden rounded-full"
          >
            <rect width="100%" height="100%" className="fill-muted" />
            <rect width={`${clamped}%`} height="100%" rx="3" className={meterTone(clamped)} />
          </svg>
        )}
      </Link>
    </section>
  );
}
