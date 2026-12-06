import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardSection } from "@/components/dashboard/dashboard-section";

export type OverviewStat = { label: string; value: number; href: string; icon: LucideIcon; color: string; tone?: "warning" | "destructive" };

const toneClass = { warning: "text-warning", destructive: "text-destructive" };

export function VaultOverview({ stats, className }: { stats: OverviewStat[]; className?: string }) {
  return (
    <DashboardSection title="Overview" className={className}>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
        {stats.map(({ label, value, href, icon: Icon, color, tone }) => (
          <li key={label} className="min-w-0">
            <Link
              href={href}
              className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-card outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", color)}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className={cn("text-xl leading-tight font-semibold tracking-tight tabular-nums", tone && toneClass[tone])}>{value}</span>
                <span className="truncate text-xs text-muted-foreground">{label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
