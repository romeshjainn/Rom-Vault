"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { haptic } from "@/lib/haptics";
import { withCompleted } from "@/lib/important-dates";
import type { SameAnswer } from "@/lib/finance/history";
import { formatDate, localDateIso, nowIso, todayIso } from "@/lib/format";
import { likelySalaryCredit, nextSalary } from "@/lib/finance/selectors";
import { useFinance } from "@/lib/finance/use-finance";
import { moneyToInput, parseMoney, validateMoney } from "@/lib/validation";
import { validateDate } from "@/lib/validation/date";
import { useToday } from "@/lib/use-today";
import { useVault } from "@/lib/vault-store";
import { Switch } from "@/components/ui/switch";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { toastWithUndo } from "@/components/common/undo-toast";
import { Amount } from "@/components/money/amount";
import { useSamePayment } from "@/components/money/same-payment-field";
import { useShowAmounts } from "@/components/money/use-show-amounts";

export const SALARY_RECEIVED_FORM_ID = "salary-received-form";

export type UpcomingSalary = NonNullable<ReturnType<typeof nextSalary>>;

type ConfirmInput = { amount: number; receivedOn: string; pf?: { employee: number; employer?: number }; dueOn: string } & SameAnswer;

type Errors = { amount?: string | null; on?: string | null; employee?: string | null; employer?: string | null };

const monthOf = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

type FieldsProps = { salary: UpcomingSalary; onConfirm: (input: ConfirmInput) => void };

function ReceivedFields({ salary, onConfirm }: FieldsProps) {
  const { config } = salary;
  const { transactions } = useVault();
  const [show] = useShowAmounts();
  const [credit] = useState(() => likelySalaryCredit({ transactions: transactions ?? [] }, { accountId: config.accountId, amount: config.amount, dueOn: salary.dueOn, today: todayIso() }));
  const [linked, setLinked] = useState(credit !== undefined);
  const [amount, setAmount] = useState(moneyToInput(credit?.amount ?? config.amount));
  const [on, setOn] = useState(credit ? localDateIso(new Date(credit.at)) : todayIso());
  const [employee, setEmployee] = useState(moneyToInput(config.pf?.employee));
  const [employer, setEmployer] = useState(moneyToInput(config.pf?.employer));
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges({ amount, on, employee, employer, linked });
  const typed = parseMoney(amount);
  const samePayment = useSamePayment(
    !linked && typed ? [{ accountId: config.accountId, direction: "credit", amount: typed, on, kind: "salary" }] : [],
    credit ? [credit.id] : undefined
  );

  function link(next: boolean) {
    setLinked(next);
    setAmount(moneyToInput(next ? credit?.amount : config.amount));
    setOn(next && credit ? localDateIso(new Date(credit.at)) : todayIso());
    setErrors({});
  }

  function clear(key: keyof Errors) {
    setErrors((current) => ({ ...current, [key]: null }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseMoney(amount);
    const found: Errors = {
      amount: validateMoney(amount, { required: true }) ?? (value === 0 ? "Enter an amount above 0" : null),
      on: validateDate(on, { required: true }),
      employee: config.pf ? validateMoney(employee, { required: true }) : null,
      employer: config.pf ? validateMoney(employer) : null,
    };
    const first = (["amount", "on", "employee", "employer"] as const).find((key) => found[key]);
    if (first || value === undefined) {
      flushSync(() => setErrors(found));
      focusField(`salary-received-${first ?? "amount"}`);
      return;
    }
    const employerValue = parseMoney(employer);
    const answer = credit && linked ? { sameAs: [credit.id] } : samePayment.check();
    if (!answer) return;
    onConfirm({
      amount: value,
      receivedOn: on,
      dueOn: salary.dueOn,
      ...answer,
      ...(config.pf ? { pf: { employee: parseMoney(employee) ?? 0, ...(employerValue ? { employer: employerValue } : {}) } } : {}),
    });
  }

  return (
    <form id={SALARY_RECEIVED_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      {credit && (
        <label htmlFor="salary-received-linked" className="flex min-h-11 items-center justify-between gap-4 rounded-lg border px-3 py-2.5">
          <span>
            <span className="block text-sm font-medium">
              Use the bank message for <Amount value={credit.amount} show={show} />
            </span>
            <span className="block text-xs text-muted-foreground">
              Credited on {formatDate(credit.at)} and already in your balance. Turn this off if it isn&apos;t your salary.
            </span>
          </span>
          <Switch id="salary-received-linked" checked={linked} onCheckedChange={link} />
        </label>
      )}
      <FormField id="salary-received-amount" label="Amount credited to bank" required error={errors.amount}>
        {(control) => (
          <MoneyInput
            {...control}
            value={amount}
            disabled={linked}
            onValueChange={(next) => {
              setAmount(next);
              clear("amount");
            }}
          />
        )}
      </FormField>
      <FormField id="salary-received-on" label="Received on" required error={errors.on}>
        {(control) => (
          <DatePicker
            {...control}
            value={on}
            max={todayIso()}
            disabled={linked}
            onValueChange={(next) => {
              setOn(next);
              clear("on");
            }}
          />
        )}
      </FormField>
      {config.pf && (
        <fieldset className="space-y-4 rounded-lg border p-3">
          <legend className="px-1 text-xs font-medium text-muted-foreground">Provident fund this month</legend>
          <FormField id="salary-received-employee" label="Your contribution" required error={errors.employee}>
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
          <FormField id="salary-received-employer" label="Employer contribution" optional error={errors.employer}>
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
          <p className="text-xs text-muted-foreground">This goes to your PF balance only. It is not added to the bank credit.</p>
        </fieldset>
      )}
      {samePayment.fields}
    </form>
  );
}

type SheetProps = { open: boolean; onOpenChange: (open: boolean) => void; salary: UpcomingSalary; onConfirm: (input: ConfirmInput) => void };

export function SalaryReceivedSheet({ open, onOpenChange, salary, onConfirm }: SheetProps) {
  const bank = salary.account ? salary.account.nickname || salary.account.bankName : null;
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title="Mark salary as received"
      description={`${monthOf(salary.dueOn)} salary, due ${formatDate(salary.dueOn)}. Credited to ${bank ?? "your linked bank account"}.`}
      formId={SALARY_RECEIVED_FORM_ID}
      submitLabel="Mark as received"
    >
      <ReceivedFields salary={salary} onConfirm={onConfirm} />
    </FormOverlay>
  );
}

function recordedText({ sameAs, included, pf }: ConfirmInput, { account }: UpcomingSalary) {
  const bank = sameAs?.length ? "Linked to the bank message" : included?.length ? "Already in the bank balance" : account?.balance === undefined ? "Added to history. Set the account's balance to track it" : "Bank balance updated";
  return pf ? `${bank}. PF balance updated` : bank;
}

export function useReceiveSalary() {
  const state = useVault();
  const today = useToday();
  const finance = useFinance();
  const [open, setOpen] = useState(false);
  const salary = nextSalary(state, today);

  async function confirm(input: ConfirmInput) {
    if (!salary) return;
    const result = await finance.receiveSalary({ reminderId: salary.reminder.id, ...input });
    if (!result.ok) {
      toast.error(result.reason);
      return;
    }
    setOpen(false);
    haptic("success");
    if (result.duplicate) toast.info("This salary is already recorded");
    else toastWithUndo(`${monthOf(salary.dueOn)} salary recorded`, result.undo, recordedText(input, salary));
  }

  function skip() {
    if (!salary) return;
    const { reminder, dueOn } = salary;
    const at = nowIso();
    state.actions.save("reminders", withCompleted(reminder, at, at));
    haptic("success");
    toastWithUndo(`${monthOf(dueOn)} salary skipped`, () => state.actions.save("reminders", reminder));
  }

  const overlay = salary ? <SalaryReceivedSheet key={`${salary.reminder.id}:${salary.dueOn}`} open={open} onOpenChange={setOpen} salary={salary} onConfirm={confirm} /> : null;

  return { salary, receive: () => setOpen(true), skip, overlay };
}
