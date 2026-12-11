"use client";

import { Plus, Vault } from "lucide-react";
import { useItemMeta, useVault } from "@/lib/vault-store";
import { useVaultSession } from "@/lib/vault/session-provider";
import { getCounts, getExpiringItems, getRecentItems, totalItems } from "@/lib/selectors";
import { billUrgency, getOpenBills } from "@/lib/card-bills";
import { getMoneySummary } from "@/lib/money";
import { upcomingReminders } from "@/lib/important-dates";
import { plural } from "@/lib/format";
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
import { PinnedModules } from "@/components/dashboard/pinned-modules";
import { RecentList } from "@/components/dashboard/recent-list";
import { ReminderPrompt } from "@/components/dashboard/reminder-prompt";
import { SecurityPanel } from "@/components/dashboard/security-panel";
import { useBillActions } from "@/components/credit-cards/use-bill-actions";
import { useNow } from "@/components/important-dates/use-now";
import { useShowAmounts } from "@/components/money/use-show-amounts";

function greetingFor(hour: number) {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function statusLine(urgentBills: number, dueDates: number, expiring: number) {
  const parts = [
    urgentBills > 0 && `${plural(urgentBills, "card bill")} ${urgentBills === 1 ? "needs" : "need"} attention`,
    dueDates > 0 && `${plural(dueDates, "reminder")} this week`,
    expiring > 0 && `${plural(expiring, "item")} to renew`,
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return "Everything is up to date";
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

const EXPIRED_HIDE_DAYS = 30;

export function DashboardView() {
  const state = useVault();
  const session = useVaultSession();
  const meta = useItemMeta();
  const now = useNow();
  const today = useToday();
  const [show] = useShowAmounts();
  const billing = useBillActions();
  const counts = { ...getCounts(state), "/money": state.holdings.length };

  if (totalItems(state) === 0) {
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
        <ModuleGrid counts={counts} />
      </div>
    );
  }

  const recent = getRecentItems(state, meta);
  const expiring = getExpiringItems(state).filter((item) => item.status.days >= -EXPIRED_HIDE_DAYS);
  const cardBills = getOpenBills(state.creditCards, today);
  const dueDates = upcomingReminders(state.reminders, now, DUE_WINDOW_DAYS);
  const urgentBills = cardBills.filter((bill) => billUrgency(bill) !== "normal").length;
  const money = getMoneySummary(state);
  const security = securityScore({
    credentials: state.credentials,
    hasRecoveryKey: session.hasRecoveryKey,
    autoLockMinutes: session.autoLockMinutes,
    stayUnlocked: session.stayUnlocked,
  });
  const firstName = state.profile.name.trim().split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <DashboardHeader
        className="lg:col-span-2"
        greeting={greetingFor(now.getHours())}
        name={firstName}
        date={now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        status={statusLine(urgentBills, dueDates.length, expiring.length)}
      />

      <div className="flex min-w-0 flex-col gap-6 md:gap-8">
        {cardBills.length > 0 && (
          <div className="space-y-3">
            <BillAlerts bills={cardBills} show={show} onMarkPaid={billing.onMarkPaid} onAddBill={billing.onAddBill} />
            <ReminderPrompt />
          </div>
        )}
        <DueRemindersCard due={dueDates} expiring={expiring} now={now} />
        <MoneyKpis summary={money} show={show} className="lg:hidden" />
        <PinnedModules counts={counts} />
        <ModuleGrid counts={counts} pinned={state.preferences.pinnedModules} className="lg:hidden" />
        {recent.length > 0 && <RecentList items={recent} />}
      </div>

      <div className="flex min-w-0 flex-col gap-6 md:gap-8">
        <MoneyKpis summary={money} show={show} className="hidden lg:grid" />
        <SecurityPanel security={security} />
      </div>

      {billing.overlay}
    </div>
  );
}
