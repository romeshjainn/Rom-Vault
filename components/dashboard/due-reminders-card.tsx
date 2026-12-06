"use client";

import Link from "next/link";
import { CalendarClock, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import { expiryTextClass } from "@/lib/format";
import { upcomingReminders, IMPORTANT_DATES_HREF, reminderDistance, reminderHref, reminderTone, reminderWhen } from "@/lib/important-dates";
import type { ExpiringItem } from "@/lib/selectors";
import { useVault } from "@/lib/vault-store";
import { DashboardSection, dashboardLinkClass, dashboardPanelClass, dashboardRowClass } from "@/components/dashboard/dashboard-section";
import { useNow } from "@/components/important-dates/use-now";

const LIMIT = 3;
const EXPIRING_LIMIT = 3;
export const DUE_WINDOW_DAYS = 7;

type RowProps = { href: string; icon: React.ReactNode; iconClass: string; title: string; detail: string; mono?: boolean; status: string; statusClass: string };

function Row({ href, icon, iconClass, title, detail, mono, status, statusClass }: RowProps) {
  return (
    <li>
      <Link href={href} className={dashboardRowClass}>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", iconClass)}>{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{title}</span>
          <span className={cn("truncate text-xs text-muted-foreground", mono && "tabular-nums")}>{detail}</span>
        </span>
        <span className={cn("shrink-0 text-xs font-semibold", statusClass)}>{status}</span>
      </Link>
    </li>
  );
}

export function DueRemindersCard({ expiring, className }: { expiring: ExpiringItem[]; className?: string }) {
  const { reminders } = useVault();
  const now = useNow();
  const due = upcomingReminders(reminders, now, DUE_WINDOW_DAYS);
  const empty = due.length === 0 && expiring.length === 0;

  return (
    <DashboardSection
      id="home-dates"
      title="Coming up"
      className={cn("scroll-mt-20", className)}
      action={
        <Link href={IMPORTANT_DATES_HREF} className={cn(dashboardLinkClass, "-mr-2")}>
          {due.length > LIMIT ? `All ${due.length}` : "Calendar"}
        </Link>
      }
    >
      {empty ? (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">Nothing due in the next 7 days.</p>
      ) : (
        <ul className={dashboardPanelClass}>
          {due.slice(0, LIMIT).map((reminder) => {
            const Icon = reminder.bill ? ReceiptText : CalendarClock;
            return (
              <Row
                key={reminder.id}
                href={reminderHref(reminder.id)}
                icon={<Icon className="size-4" aria-hidden />}
                iconClass="bg-cat-bill/10 text-cat-bill"
                title={reminder.title}
                detail={reminderWhen(reminder)}
                mono
                status={reminderDistance(reminder, now)}
                statusClass={reminderTone(reminder, now)}
              />
            );
          })}
          {expiring.slice(0, EXPIRING_LIMIT).map((item) => {
            const Icon = item.icon;
            return (
              <Row
                key={item.id}
                href={item.href}
                icon={<Icon className="size-4" aria-hidden />}
                iconClass="bg-cat-document/10 text-cat-document"
                title={item.title}
                detail={item.subtitle}
                status={item.status.label}
                statusClass={expiryTextClass[item.status.tone]}
              />
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}
