import type { Debt } from "@/lib/types";
import type { ReminderStatus } from "@/lib/important-dates";

export type DebtStatus = Exclude<ReminderStatus, "completed">;

export type DueDebt = Debt & { dueDate: string };

export function dueDebtsByStatus(debts: Debt[], today: string): Record<DebtStatus, DueDebt[]> {
  const groups: Record<DebtStatus, DueDebt[]> = { overdue: [], today: [], upcoming: [] };
  const open = debts.filter((debt): debt is DueDebt => Boolean(debt.dueDate) && !debt.settledAt && debt.amount > 0);
  for (const debt of open.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.counterparty.localeCompare(b.counterparty))) {
    groups[debt.dueDate < today ? "overdue" : debt.dueDate > today ? "upcoming" : "today"].push(debt);
  }
  return groups;
}

export function debtAction(debt: Debt) {
  return debt.direction === "owed-to-me" ? `Collect from ${debt.counterparty}` : `Pay ${debt.counterparty}`;
}
