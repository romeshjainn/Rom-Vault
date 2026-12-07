"use client";

import Link from "next/link";
import { CalendarClock, Check, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";
import { expiryTextClass } from "@/lib/format";
import type { Reminder } from "@/lib/types";
import { IMPORTANT_DATES_HREF, reminderDistance, reminderHref, reminderTone, reminderWhen } from "@/lib/important-dates";
import type { ExpiringItem } from "@/lib/selectors";
import { DashboardSection, dashboardLinkClass, dashboardPanelClass, dashboardRowClass } from "@/components/dashboard/dashboard-section";
import { EXPIRING_ANCHOR } from "@/components/important-dates/expiring-section";
import { useToggleReminder } from "@/components/important-dates/use-toggle-reminder";

const LIMIT = 3;
const EXPIRING_LIMIT = 3;
export const DUE_WINDOW_DAYS = 7;

type RowProps = {
  href: string;
  icon: React.ReactNode;
  iconClass: string;
  title: string;
  detail: string;
  mono?: boolean;
  status: string;
  statusClass: string;
  action?: React.ReactNode;
};

function Row({ href, icon, iconClass, title, detail, mono, status, statusClass, action }: RowProps) {
  return (
    <li className="flex items-center gap-1">
      <Link href={href} className={cn(dashboardRowClass, "min-w-0 flex-1")}>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", iconClass)}>{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{title}</span>
          <span className={cn("truncate text-xs text-muted-foreground", mono && "tabular-nums")}>{detail}</span>
        </span>
        <span className={cn("shrink-0 text-xs font-semibold", statusClass)}>{status}</span>
      </Link>
      {action}
    </li>
  );
}

function DoneButton({ reminder, onToggle }: { reminder: Reminder; onToggle: (reminder: Reminder) => void }) {
  const label = reminder.bill ? `Mark ${reminder.title} paid` : `Mark ${reminder.title} done`;
  return (
    <button
      type="button"
      aria-label={label}
      title={reminder.bill ? "Mark paid" : "Mark done"}
      onClick={() => onToggle(reminder)}
      className="group/check flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-5 items-center justify-center rounded-full border border-muted-foreground/50 text-transparent transition-colors duration-150 group-hover/check:border-success group-hover/check:text-success">
        <Check className="size-3" strokeWidth={3} aria-hidden />
      </span>
    </button>
  );
}

type DueRemindersCardProps = {
  due: Reminder[];
  expiring: ExpiringItem[];
  now: Date;
  className?: string;
};

export function DueRemindersCard({ due, expiring, now, className }: DueRemindersCardProps) {
  const toggle = useToggleReminder();
  const empty = due.length === 0 && expiring.length === 0;
  const spacer = due.slice(0, LIMIT).some((reminder) => !reminder.birthday) ? <span className="size-11 shrink-0" aria-hidden /> : undefined;
  const hidden = Math.max(0, due.length - LIMIT) + Math.max(0, expiring.length - EXPIRING_LIMIT);
  const href = due.length === 0 && expiring.length > 0 ? `${IMPORTANT_DATES_HREF}#${EXPIRING_ANCHOR}` : IMPORTANT_DATES_HREF;

  return (
    <DashboardSection
      id="home-dates"
      title="Coming up"
      className={cn("scroll-mt-20", className)}
      action={
        <Link href={href} className={cn(dashboardLinkClass, "-mr-2")}>
          {hidden > 0 ? `See all ${due.length + expiring.length}` : "Bills & dates"}
        </Link>
      }
    >
      {empty ? (
        <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">Nothing due or expiring in the next 7 days.</p>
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
                action={reminder.birthday ? spacer : <DoneButton reminder={reminder} onToggle={toggle} />}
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
                action={spacer}
              />
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}
