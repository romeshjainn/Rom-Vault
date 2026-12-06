import Link from "next/link";
import { ChevronRight, HardDriveDownload, ShieldAlert, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SecurityScore } from "@/lib/security-score";
import { DashboardSection, dashboardPanelClass, dashboardRowClass } from "@/components/dashboard/dashboard-section";

function tone(score: number) {
  if (score < 50) return { text: "text-destructive", bar: "fill-destructive", chip: "bg-destructive/10 text-destructive" };
  if (score < 70) return { text: "text-warning", bar: "fill-warning", chip: "bg-warning/12 text-warning" };
  return { text: "text-success", bar: "fill-success", chip: "bg-success/10 text-success" };
}

export function SecurityPanel({ security, className }: { security: SecurityScore; className?: string }) {
  const { score, label, tips } = security;
  const colors = tone(score);
  const width = `${Math.min(Math.max(score, 0), 100)}%`;

  return (
    <DashboardSection title="Security" className={className}>
      <div className={dashboardPanelClass}>
        <Link href="/settings/security" className={cn(dashboardRowClass, "block space-y-3 py-3")}>
          <span className="flex items-center gap-3">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", colors.chip)}>
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-xl leading-tight font-semibold tabular-nums">
                {score}
                <span className="text-sm font-medium text-muted-foreground"> / 100</span>
              </span>
              <span className="text-xs text-muted-foreground">Vault security score</span>
            </span>
            <span className={cn("text-sm font-semibold", colors.text)}>{label}</span>
          </span>
          <span
            role="meter"
            aria-label="Security score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
            aria-valuetext={`${score} of 100, ${label}`}
            className="block h-2 overflow-hidden rounded-full bg-muted"
          >
            <svg className="block size-full" aria-hidden>
              <rect width={width} height="100%" rx="4" className={colors.bar} />
            </svg>
          </span>
        </Link>
        <ul className="mt-1 border-t pt-1">
          {tips.slice(0, 2).map((tip) => (
            <li key={tip.text}>
              <Link href={tip.href} className={cn(dashboardRowClass, "min-h-12 text-sm font-medium")}>
                <ShieldAlert className="size-4 shrink-0 text-warning" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{tip.text}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
              </Link>
            </li>
          ))}
          <li>
            <Link href="/settings/data" className={cn(dashboardRowClass, "min-h-12 text-sm font-medium")}>
              <HardDriveDownload className="size-4 shrink-0 text-cat-identity" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                Backup <span className="font-normal text-muted-foreground">· Export an encrypted copy</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
            </Link>
          </li>
        </ul>
      </div>
    </DashboardSection>
  );
}
