import { describe, expect, it } from "vitest";
import type { Debt, Reminder } from "@/lib/types";
import { applyReminderDraft, planReminderNotifications, reminderDraft, validateReminder } from "@/lib/important-dates";

const now = new Date(2026, 11, 2, 12);
const base = { files: [], urls: [], notify: true, createdAt: "2026-11-01", updatedAt: "2026-11-01" };

const salary: Reminder = {
  ...base,
  id: "s1",
  title: "Salary",
  date: "2026-12-31",
  repeat: { every: "monthly", day: 31 },
  alertDays: [1, 0],
  salary: { amount: 60000, accountId: "a1", alertDays: [1, 0] },
};

const debt: Debt = { id: "d1", direction: "i-owe", counterparty: "Asha", amount: 5000, dueDate: "2026-12-20", createdAt: "x", updatedAt: "x" };

describe("salary, recharge and debt notifications", () => {
  it("shows the salary amount only when amounts are visible", () => {
    const shown = planReminderNotifications([salary], now, { showAmounts: true });
    const hidden = planReminderNotifications([salary], now, { showAmounts: false });
    expect(shown.planned[0].body).toContain("60,000");
    expect(hidden.planned[0].body).toBe("Salary expected tomorrow");
  });

  it("plans debt reminders with due dates and hides the amount under privacy", () => {
    const shown = planReminderNotifications([], now, { debts: [debt] });
    expect(shown.planned.map((item) => item.title)).toEqual(["Pay Asha", "Pay Asha"]);
    expect(shown.planned[0].body).toContain("5,000");
    const hidden = planReminderNotifications([], now, { debts: [debt], showAmounts: false });
    expect(hidden.planned[0].body).not.toMatch(/\d,\d/);
  });

  it("skips settled debts and debts without a due date", () => {
    const plan = planReminderNotifications([], now, { debts: [{ ...debt, settledAt: "2026-12-01" }, { ...debt, id: "d2", dueDate: undefined }] });
    expect(plan.planned).toHaveLength(0);
  });
});

describe("recharge reminders", () => {
  const draft = { ...reminderDraft(undefined, true), title: "Jio", isRecharge: true, provider: "Jio", number: "9876543210", validUntil: "2026-12-28", remindOn: "2026-12-25" };

  it("requires a valid until date and keeps remind on before it", () => {
    expect(validateReminder({ ...draft, validUntil: "" }).validUntil).toBeTruthy();
    expect(validateReminder({ ...draft, remindOn: "2026-12-30" }).remindOn).toBeTruthy();
    expect(validateReminder(draft)).toMatchObject({ validUntil: null, remindOn: null, date: null });
  });

  it("is a bill reminded on the remind on date", () => {
    const reminder = applyReminderDraft(undefined, { ...draft, alertDays: [0] }, { id: "r1", now: "2026-12-02T00:00:00.000Z" });
    expect(reminder).toMatchObject({ date: "2026-12-25", bill: {}, recharge: { provider: "Jio", validUntil: "2026-12-28", remindOn: "2026-12-25" } });
    expect(reminder.repeat).toBeUndefined();
    const plan = planReminderNotifications([reminder], now);
    expect(plan.planned[0].body).toContain("Recharge valid until");
  });

  it("falls back to the valid until date", () => {
    const reminder = applyReminderDraft(undefined, { ...draft, remindOn: "" }, { id: "r1", now: "2026-12-02T00:00:00.000Z" });
    expect(reminder.date).toBe("2026-12-28");
    expect(reminderDraft(reminder).validUntil).toBe("2026-12-28");
  });
});
