"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { Holding, Reminder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { newId, nowIso } from "@/lib/format";
import { ALERT_OPTIONS } from "@/lib/important-dates";
import { moneyToInput, parseMoney, validateMoney } from "@/lib/validation";
import { validateDate } from "@/lib/validation/date";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField, triggerClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";

export const SALARY_FORM_ID = "salary-form";

const NEW_PF = "new";
const PF_DELETED = "The PF account for this salary was deleted. Choose another one or create a new one.";

const alertLabels: Record<(typeof ALERT_OPTIONS)[number], string> = { 7: "1 week before", 3: "3 days before", 1: "1 day before", 0: "On the day" };

type Errors = { amount?: string | null; date?: string | null; account?: string | null; employee?: string | null; employer?: string | null; holding?: string | null };

type SalaryFormProps = { reminder?: Reminder; onSave: (reminder: Reminder, newPf?: Holding) => void };

function SalaryFields({ reminder, onSave }: SalaryFormProps) {
  const { bankAccounts, holdings } = useVault();
  const pfHoldings = holdings.filter((holding) => holding.kind === "pf");
  const config = reminder?.salary;
  const [amount, setAmount] = useState(moneyToInput(config?.amount));
  const [date, setDate] = useState(reminder?.date ?? "");
  const [accountId, setAccountId] = useState(config?.accountId ?? (bankAccounts.length === 1 ? bankAccounts[0].id : ""));
  const [hasPf, setHasPf] = useState(Boolean(config?.pf));
  const [employee, setEmployee] = useState(moneyToInput(config?.pf?.employee));
  const [employer, setEmployer] = useState(moneyToInput(config?.pf?.employer));
  const savedPf = config?.pf?.holdingId;
  const pfMissing = savedPf !== undefined && !pfHoldings.some((holding) => holding.id === savedPf);
  const [holdingId, setHoldingId] = useState(pfMissing ? "" : (savedPf ?? pfHoldings[0]?.id ?? NEW_PF));
  const [notify, setNotify] = useState(reminder?.notify ?? true);
  const [alertDays, setAlertDays] = useState(config?.alertDays ?? reminder?.alertDays ?? [1, 0]);
  const [errors, setErrors] = useState<Errors>(pfMissing ? { holding: PF_DELETED } : {});
  useUnsavedChanges({ amount, date, accountId, hasPf, employee, employer, holdingId, notify, alertDays });

  function clear(key: keyof Errors) {
    setErrors((current) => ({ ...current, [key]: null }));
  }

  function toggleAlert(days: number, on: boolean) {
    const next = on ? [...alertDays, days] : alertDays.filter((value) => value !== days);
    if (next.length === 0) {
      setNotify(false);
      setAlertDays([0]);
    } else setAlertDays(next.sort((a, b) => b - a));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseMoney(amount);
    const found: Errors = {
      amount: validateMoney(amount, { required: true }) ?? (value === 0 ? "Enter an amount above 0" : null),
      date: validateDate(date, { required: true }),
      account: bankAccounts.some((account) => account.id === accountId) ? null : "Choose the account your salary is credited to",
      employee: hasPf ? validateMoney(employee, { required: true }) : null,
      employer: hasPf ? validateMoney(employer) : null,
      holding: hasPf && holdingId !== NEW_PF && !pfHoldings.some((holding) => holding.id === holdingId) ? PF_DELETED : null,
    };
    const first = (["amount", "date", "account", "employee", "employer", "holding"] as const).find((key) => found[key]);
    if (first || value === undefined) {
      flushSync(() => setErrors(found));
      focusField(`salary-${first ?? "amount"}`);
      return;
    }
    const at = nowIso();
    let pf: NonNullable<Reminder["salary"]>["pf"];
    let newPf: Holding | undefined;
    if (hasPf) {
      if (holdingId === NEW_PF) newPf = { id: newId("hold"), kind: "pf", name: "Provident fund", amount: 0, balanceUpdatedOn: at };
      const employerValue = parseMoney(employer);
      pf = { employee: parseMoney(employee) ?? 0, ...(employerValue ? { employer: employerValue } : {}), holdingId: newPf?.id ?? holdingId };
    }
    const days = notify ? alertDays : [0];
    onSave(
      {
        ...(reminder ?? { files: [], urls: [], createdAt: at }),
        id: reminder?.id ?? newId("rem"),
        title: "Salary",
        date,
        notify,
        alertDays: days,
        repeat: { every: "monthly", day: date === reminder?.date && reminder.repeat ? reminder.repeat.day : Number(date.slice(8, 10)) },
        salary: { amount: value, accountId, ...(pf ? { pf } : {}), alertDays: days },
        files: reminder?.files ?? [],
        urls: reminder?.urls ?? [],
        createdAt: reminder?.createdAt ?? at,
        updatedAt: at,
      },
      newPf
    );
  }

  return (
    <form id={SALARY_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="salary-amount" label="Salary credited to bank" required error={errors.amount} hint="The amount you receive after deductions">
        {(control) => (
          <MoneyInput
            {...control}
            value={amount}
            onValueChange={(next) => {
              setAmount(next);
              clear("amount");
            }}
            placeholder="e.g. 60,000"
          />
        )}
      </FormField>
      <FormField id="salary-date" label="Expected date" required error={errors.date} hint="Repeats on the same day every month">
        {(control) => (
          <DatePicker
            {...control}
            value={date}
            onValueChange={(next) => {
              setDate(next);
              clear("date");
            }}
          />
        )}
      </FormField>
      <FormField id="salary-account" label="Credited to" required error={errors.account} hint={bankAccounts.length === 0 ? "Add a bank account in Money first" : undefined}>
        {(control) => (
          <Select
            value={accountId}
            onValueChange={(next) => {
              setAccountId(next);
              clear("account");
            }}
            disabled={bankAccounts.length === 0}
          >
            <SelectTrigger {...control} className={triggerClass}>
              <SelectValue placeholder="Choose a bank account" />
            </SelectTrigger>
            <SelectContent>
              {bankAccounts.map((account) => (
                <SelectItem key={account.id} value={account.id} className="min-h-11 md:min-h-8">
                  {account.nickname || account.bankName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <div className="space-y-3 rounded-lg border p-3">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <div>
            <Label htmlFor="salary-has-pf" className="text-sm font-medium">
              PF contribution
            </Label>
            <p className="text-xs text-muted-foreground">Optional. Deducted from your salary and kept in your PF balance.</p>
          </div>
          <Switch id="salary-has-pf" checked={hasPf} onCheckedChange={setHasPf} />
        </div>
        {hasPf && (
          <div className="space-y-4">
            <FormField id="salary-employee" label="Your monthly contribution" required error={errors.employee}>
              {(control) => (
                <MoneyInput
                  {...control}
                  value={employee}
                  onValueChange={(next) => {
                    setEmployee(next);
                    clear("employee");
                  }}
                />
              )}
            </FormField>
            <FormField id="salary-employer" label="Employer monthly contribution" optional error={errors.employer}>
              {(control) => (
                <MoneyInput
                  {...control}
                  value={employer}
                  onValueChange={(next) => {
                    setEmployer(next);
                    clear("employer");
                  }}
                />
              )}
            </FormField>
            <FormField id="salary-holding" label="PF account" error={errors.holding}>
              {(control) => (
                <Select
                  value={holdingId}
                  onValueChange={(next) => {
                    setHoldingId(next);
                    clear("holding");
                  }}
                >
                  <SelectTrigger {...control} className={triggerClass}>
                    <SelectValue placeholder="Choose a PF account" />
                  </SelectTrigger>
                  <SelectContent>
                    {pfHoldings.map((holding) => (
                      <SelectItem key={holding.id} value={holding.id} className="min-h-11 md:min-h-8">
                        {holding.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW_PF} className="min-h-11 md:min-h-8">
                      Create a new PF account
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </FormField>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-lg border px-3 py-2.5">
          <div>
            <Label htmlFor="salary-notify" className="text-sm font-medium">
              Remind me
            </Label>
            <p className="text-xs text-muted-foreground">At 9:00 am</p>
          </div>
          <Switch id="salary-notify" checked={notify} onCheckedChange={setNotify} />
        </div>
        {notify && (
          <div role="group" aria-label="When to alert you" className="flex flex-wrap gap-2">
            {ALERT_OPTIONS.map((days) => {
              const active = alertDays.includes(days);
              return (
                <Button
                  key={days}
                  type="button"
                  variant={active ? "secondary" : "outline"}
                  aria-pressed={active}
                  className={cn("h-11 rounded-full px-3 md:h-8", active && "border-primary/40 bg-primary/10 text-primary")}
                  onClick={() => toggleAlert(days, !active)}
                >
                  {alertLabels[days]}
                </Button>
              );
            })}
          </div>
        )}
      </div>
    </form>
  );
}

type SalaryFormOverlayProps = SalaryFormProps & { open: boolean; onOpenChange: (open: boolean) => void };

export function SalaryForm({ open, onOpenChange, reminder, onSave }: SalaryFormOverlayProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={reminder ? "Edit salary" : "Set up salary"}
      formId={SALARY_FORM_ID}
      submitLabel={reminder ? "Save changes" : "Save salary"}
    >
      <SalaryFields reminder={reminder} onSave={onSave} />
    </FormOverlay>
  );
}
