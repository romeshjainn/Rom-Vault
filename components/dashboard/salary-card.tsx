"use client";

import Link from "next/link";
import { Banknote, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { IMPORTANT_DATES_HREF } from "@/lib/important-dates";
import { isSalaryInView } from "@/lib/finance/selectors";
import { Button } from "@/components/ui/button";
import { useReceiveSalary } from "@/components/important-dates/salary-received-sheet";
import { Amount } from "@/components/money/amount";

type SalaryCardProps = { show: boolean; className?: string };

export function SalaryCard({ show, className }: SalaryCardProps) {
  const { salary, receive, skip, overlay } = useReceiveSalary();
  if (!salary || !isSalaryInView(salary)) return null;

  const { config, account, dueOn, daysLeft } = salary;
  const late = daysLeft <= 0;
  const when = daysLeft < 0 ? `Expected ${formatDate(dueOn)}, overdue` : daysLeft === 0 ? "Expected today" : `Expected ${formatDate(dueOn)}`;

  return (
    <section aria-label="Upcoming salary" className={cn("rounded-xl border bg-card p-4 shadow-card", late && "border-warning/40", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-current/10 text-cat-bank">
          <Banknote className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <Link href={IMPORTANT_DATES_HREF} className="text-xs font-medium text-muted-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            Upcoming salary
          </Link>
          <p className="mt-1 text-xl leading-none font-semibold tracking-tight">
            <Amount value={config.amount} show={show} />
          </p>
          <p className={cn("mt-1.5 text-sm text-muted-foreground", late && "font-medium text-warning")}>{when}</p>
          {account && <p className="truncate text-xs text-muted-foreground">To {account.nickname || account.bankName}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="h-11 max-sm:flex-1 md:h-9" onClick={receive}>
          <Check aria-hidden />
          Mark as received
        </Button>
        <Button variant="ghost" className="h-11 text-muted-foreground max-sm:flex-1 md:h-9" onClick={skip}>
          Skip this month
        </Button>
      </div>
      {overlay}
    </section>
  );
}
