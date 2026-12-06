"use client";

import { CalendarClock, FileText, Landmark, Layers, Plus, Vault } from "lucide-react";
import { useItemMeta, useVault } from "@/lib/vault-store";
import { useVaultSession } from "@/lib/vault/session-provider";
import { getCounts, getExpiringItems, getRecentItems, totalItems } from "@/lib/selectors";
import { billUrgency, getOpenBills, summarizeBills } from "@/lib/card-bills";
import { getMoneySummary } from "@/lib/money";
import { IMPORTANT_DATES_HREF, upcomingReminders } from "@/lib/important-dates";
import { securityScore } from "@/lib/security-score";
import { useToday } from "@/lib/use-today";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/empty-state";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { BillAlerts } from "@/components/dashboard/bill-alerts";
import { DUE_WINDOW_DAYS, DueRemindersCard } from "@/components/dashboard/due-reminders-card";
import { ModuleGrid } from "@/components/dashboard/module-grid";
import { MoneyKpis } from "@/components/dashboard/money-kpis";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { RecentList } from "@/components/dashboard/recent-list";
import { ReminderPrompt } from "@/components/dashboard/reminder-prompt";
import { SecurityPanel } from "@/components/dashboard/security-panel";
import { VaultOverview, type OverviewStat } from "@/components/dashboard/vault-overview";
import { useBillActions } from "@/components/credit-cards/use-bill-actions";
import { useNow } from "@/components/important-dates/use-now";
import { useShowAmounts } from "@/components/money/use-show-amounts";

function greetingFor(hour: number) {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardView() {
  const state = useVault();
  const session = useVaultSession();
  const meta = useItemMeta();
  const now = useNow();
  const today = useToday();
  const [show, toggleShow] = useShowAmounts();
  const billing = useBillActions();
  const empty = totalItems(state) === 0;
  const counts = getCounts(state);

  if (empty) {
    return (
      <div className="space-y-10">
        <EmptyState icon={Vault} title="Nothing stored yet" description="Add your first document, card or password to see it here.">
          <QuickAddMenu align="center">
            <Button className="h-11 gap-1.5 px-4 md:h-9">
              <Plus aria-hidden />
              Add item
            </Button>
          </QuickAddMenu>
        </EmptyState>
        <ModuleGrid counts={{ ...counts, "/money": state.holdings.length }} />
      </div>
    );
  }

  const recent = getRecentItems(state, meta);
  const expiring = getExpiringItems(state);
  const cardBills = getOpenBills(state.creditCards, today);
  const dueDates = upcomingReminders(state.reminders, now, DUE_WINDOW_DAYS);
  const billSummary = summarizeBills(cardBills);
  const urgentBills = cardBills.filter((bill) => billUrgency(bill) !== "normal").length;
  const attention = urgentBills + dueDates.length;
  const security = securityScore({
    credentials: state.credentials,
    hasRecoveryKey: session.hasRecoveryKey,
    autoLockMinutes: session.autoLockMinutes,
    stayUnlocked: session.stayUnlocked,
  });
  const firstName = state.profile.name.trim().split(/\s+/)[0];

  const moduleCounts = { ...counts, "/money": state.holdings.length };

  const stats: OverviewStat[] = [
    { label: "Items", value: totalItems(state), href: "/documents", icon: Layers, color: "bg-muted text-foreground" },
    { label: "Documents", value: counts["/documents"], href: "/documents", icon: FileText, color: "bg-cat-document/10 text-cat-document" },
    { label: "Accounts", value: counts["/bank-accounts"], href: "/bank-accounts", icon: Landmark, color: "bg-cat-bank/10 text-cat-bank" },
    {
      label: "Reminders",
      value: dueDates.length,
      href: IMPORTANT_DATES_HREF,
      icon: CalendarClock,
      color: "bg-cat-bill/10 text-cat-bill",
      tone: dueDates.length > 0 ? "warning" : undefined,
    },
  ];
  const statusParts = [
    urgentBills > 0 && `${urgentBills} card ${urgentBills === 1 ? "bill needs" : "bills need"} attention`,
    dueDates.length > 0 && `${dueDates.length} ${dueDates.length === 1 ? "reminder" : "reminders"} this week`,
  ].filter(Boolean);
  const statusLine = statusParts.length > 0 ? statusParts.join(" and ") : "Everything is up to date";

  return (
    <div className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <DashboardHeader
        className="lg:col-span-2"
        greeting={greetingFor(now.getHours())}
        name={firstName}
        date={now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        status={statusLine}
        attention={attention}
      />

      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-8">
        <QuickActions className="order-4 lg:order-none" />

        {cardBills.length > 0 && (
          <div className="order-3 space-y-3 lg:order-none">
            <BillAlerts bills={cardBills} show={show} onToggleShow={toggleShow} onMarkPaid={billing.onMarkPaid} onAddBill={billing.onAddBill} />
            <ReminderPrompt />
          </div>
        )}

        <ModuleGrid counts={moduleCounts} className="order-2 lg:order-none" />

        {recent.length > 0 && <RecentList items={recent} className="order-6 lg:order-none" />}
      </div>

      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-8">
        <MoneyKpis
          billsDue={billSummary.due}
          billCount={cardBills.length}
          moneyTotal={getMoneySummary(state).total}
          show={show}
          className="order-1 lg:order-none"
        />
        <VaultOverview stats={stats} className="order-5 lg:order-none" />
        <DueRemindersCard expiring={expiring} className="order-7 lg:order-none" />
        <SecurityPanel security={security} className="order-8 lg:order-none" />
      </div>

      {billing.overlay}
    </div>
  );
}
