"use client";

import { Plus, Vault } from "lucide-react";
import { useVault } from "@/lib/vault-store";
import { getCounts, getExpiringItems, totalItems } from "@/lib/selectors";
import { billUrgency, getOpenBills } from "@/lib/card-bills";
import { getFinancialSummary } from "@/lib/money";
import { upcomingReminders } from "@/lib/important-dates";
import { plural } from "@/lib/format";
import { useToday } from "@/lib/use-today";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/empty-state";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { BillAlerts } from "@/components/dashboard/bill-alerts";
import { ModuleGrid } from "@/components/dashboard/module-grid";
import { MoneyKpis } from "@/components/dashboard/money-kpis";
import { PinnedModules } from "@/components/dashboard/pinned-modules";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { SalaryCard } from "@/components/dashboard/salary-card";
import { ReminderPrompt } from "@/components/dashboard/reminder-prompt";
import { useBillActions } from "@/components/credit-cards/use-bill-actions";
import { useNow } from "@/components/important-dates/use-now";
import { AmountsToggle } from "@/components/money/amounts-toggle";
import { useShowAmounts } from "@/components/money/use-show-amounts";

const DUE_WINDOW_DAYS = 7;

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

  const expiring = getExpiringItems(state).filter((item) => item.status.days >= -EXPIRED_HIDE_DAYS);
  const cardBills = getOpenBills(state.creditCards, today);
  const dueDates = upcomingReminders(state.reminders, now, DUE_WINDOW_DAYS);
  const urgentBills = cardBills.filter((bill) => billUrgency(bill) !== "normal").length;
  const summary = getFinancialSummary(state);
  const hasMoney = state.bankAccounts.length + state.holdings.length + state.creditCards.length + (state.preferences.moneyOwed?.length ?? 0) + (state.debts?.length ?? 0) > 0;
  const firstName = state.profile.name.trim().split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <DashboardHeader
        className="lg:col-span-2"
        greeting={greetingFor(now.getHours())}
        name={firstName}
        date={now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        status={statusLine(urgentBills, dueDates.length, expiring.length)}
        action={hasMoney ? <AmountsToggle className="-mt-1 -mr-2" /> : undefined}
      />

      <div className="flex min-w-0 flex-col gap-6 max-lg:contents md:gap-8 lg:col-start-2 lg:row-start-2">
        <MoneyKpis summary={summary} hasMoney={hasMoney} show={show} className="max-lg:order-1" />
        <QuickActions className="max-lg:order-3" />
      </div>

      <div className="flex min-w-0 flex-col gap-6 max-lg:contents md:gap-8 lg:col-start-1 lg:row-start-2">
        <SalaryCard show={show} className="max-lg:order-2" />
        {cardBills.length > 0 && (
          <div className="space-y-3 max-lg:order-2">
            <BillAlerts bills={cardBills} show={show} onMarkPaid={billing.onMarkPaid} onAddBill={billing.onAddBill} />
            <ReminderPrompt />
          </div>
        )}
        <PinnedModules counts={counts} className="max-lg:order-4" />
        <ModuleGrid counts={counts} pinned={state.preferences.pinnedModules} className="max-lg:order-5" />
      </div>

      {billing.overlay}
    </div>
  );
}
