import Link from "next/link";
import { cn } from "@/lib/utils";
import { Amount } from "@/components/money/amount";

type MoneyKpisProps = {
  billsDue: number;
  billCount: number;
  moneyTotal: number;
  show: boolean;
  className?: string;
};

const tileClass =
  "flex min-h-20 flex-col justify-between gap-1.5 rounded-xl border bg-card p-3 shadow-card outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring md:p-4";

function leftTone(percent: number) {
  if (percent >= 50) return { text: "text-success", bar: "fill-success" };
  if (percent >= 20) return { text: "text-warning", bar: "fill-warning" };
  return { text: "text-destructive", bar: "fill-destructive" };
}

export function MoneyKpis({ billsDue, billCount, moneyTotal, show, className }: MoneyKpisProps) {
  const percent = moneyTotal > 0 ? Math.max(0, Math.min(100, Math.round(((moneyTotal - billsDue) / moneyTotal) * 100))) : undefined;
  const tone = percent === undefined ? undefined : leftTone(percent);

  return (
    <section aria-label="Money at a glance" className={cn("grid grid-cols-2 gap-2 md:gap-3", className)}>
      <Link href="/credit-cards" className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">Card bills pending</span>
        <Amount
          value={billsDue}
          show={show}
          className={cn("font-sans text-xl leading-none font-bold tracking-tight md:text-2xl", billsDue > 0 && "text-destructive")}
        />
        <span className="text-xs text-muted-foreground">
          {billCount === 0 ? "Nothing to pay" : `${billCount} ${billCount === 1 ? "bill" : "bills"} open`}
        </span>
      </Link>
      <Link href="/money" className={tileClass}>
        <span className="text-xs font-medium text-muted-foreground">Money left after bills</span>
        {percent === undefined || tone === undefined ? (
          <>
            <span className="text-sm leading-none font-semibold text-muted-foreground">No balances</span>
            <span className="text-xs text-muted-foreground">Add your balances</span>
          </>
        ) : (
          <>
            <span className={cn("text-xl leading-none font-bold tracking-tight tabular-nums md:text-2xl", tone.text)}>{percent}%</span>
            <svg
              role="meter"
              aria-label="Money left after bills"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="block h-1.5 w-full overflow-hidden rounded-full"
            >
              <rect width="100%" height="100%" className="fill-muted" />
              <rect width={`${percent}%`} height="100%" rx="3" className={tone.bar} />
            </svg>
          </>
        )}
      </Link>
    </section>
  );
}
