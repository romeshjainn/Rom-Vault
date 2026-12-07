"use client";

import { useId, useState } from "react";
import { CircleCheck, Trash2 } from "lucide-react";
import type { CardStatement, CreditCard } from "@/lib/types";
import { isOpenStatement, statementForDate, statementsOf, suggestedStatement, type StatementInput } from "@/lib/card-bills";
import { CREDIT_LIMIT_MAX, dueDateAfter } from "@/lib/credit-cards";
import { formatShortDate, localDateIso, todayIso } from "@/lib/format";
import { moneyToInput, parseMoney, validateDate, validateMoney } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";

type BillFormFieldsProps = {
  card: CreditCard;
  statement?: CardStatement;
  onSave: (input: StatementInput) => void;
  onRemove?: () => void;
  onMarkPaid?: () => void;
};

type BillFormProps = BillFormFieldsProps & { open: boolean; onOpenChange: (open: boolean) => void };

type Errors = Partial<Record<"amount" | "statementDate" | "dueDate", string>>;

const FORM_ID = "bill-form";

function dueChips() {
  const now = new Date();
  const at = (year: number, month: number, day: number) => localDateIso(new Date(year, month, day));
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  return [
    { label: "Tomorrow", date: at(y, m, d + 1) },
    { label: "Next week", date: at(y, m, d + 7) },
    { label: "End of month", date: at(y, m + 1, 0) },
  ];
}

function validate(draft: { amount: string; statementDate: string; dueDate: string }): Errors {
  const statementDate = validateDate(draft.statementDate, { required: true, label: "bill date", notInFuture: true });
  const dueDate = validateDate(draft.dueDate, { required: true, label: "due date" });
  const found = {
    amount: validateMoney(draft.amount, { required: true, max: CREDIT_LIMIT_MAX }),
    statementDate,
    dueDate: dueDate ?? (!statementDate && draft.dueDate <= draft.statementDate ? "The due date must be after the bill date" : null),
  };
  return Object.fromEntries(Object.entries(found).filter(([, message]) => message));
}

function BillFormFields({ card, statement, onSave, onRemove, onMarkPaid }: BillFormFieldsProps) {
  const id = useId();
  const [draft, setDraft] = useState(() => ({
    amount: moneyToInput(statement?.amount),
    paid: Boolean(statement?.paidOn),
    ...(statement ? { statementDate: statement.statementDate, dueDate: statement.dueDate } : suggestedStatement(card)),
  }));
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges(draft);
  const replaced = statement ? undefined : statementForDate(card, draft.statementDate);
  const unpaid = statement || replaced ? undefined : statementsOf(card).find(isOpenStatement);

  function update(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof Errors];
      return next;
    });
  }

  function changeStatementDate(statementDate: string) {
    const followsCycle = card.dueDay && !validateDate(statementDate, { required: true });
    update({ statementDate, ...(followsCycle && { dueDate: dueDateAfter(statementDate, card.dueDay!) }) });
  }

  function handleBlur(event: React.FocusEvent<HTMLFormElement>) {
    const key = (["amount", "statementDate", "dueDate"] as const).find((field) => event.target.id === `${id}-${field}`);
    if (!key || !(event.target instanceof HTMLInputElement) || !event.target.value) return;
    const message = validate(draft)[key];
    setErrors((current) => ({ ...current, [key]: message }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(draft);
    const first = (["amount", "statementDate", "dueDate"] as const).find((key) => found[key]);
    const amount = parseMoney(draft.amount);
    if (first || amount === undefined) {
      setErrors(found);
      if (first) focusField(`${id}-${first}`);
      return;
    }
    onSave({ amount, statementDate: draft.statementDate, dueDate: draft.dueDate, paid: draft.paid });
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} onBlur={handleBlur} noValidate className="space-y-4">
      {onMarkPaid && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 py-2 pr-2 pl-3">
          <span className="text-sm font-medium">Already paid this bill?</span>
          <Button type="button" onClick={onMarkPaid} className="h-11 gap-1.5 bg-success text-background hover:bg-success/90 md:h-9">
            <CircleCheck aria-hidden />
            Mark as paid
          </Button>
        </div>
      )}
      <FormField id={`${id}-amount`} label="Bill amount" required error={errors.amount} hint="Total amount due on the statement. Enter 0 if there's nothing to pay">
        {(control) => <MoneyInput {...control} value={draft.amount} onValueChange={(amount) => update({ amount })} placeholder="12,400" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={`${id}-statementDate`} label="Bill date" required error={errors.statementDate}>
          {(control) => (
            <DatePicker {...control} max={todayIso()} value={draft.statementDate} onValueChange={changeStatementDate} />
          )}
        </FormField>
        <FormField id={`${id}-dueDate`} label="Payment due date" required error={errors.dueDate}>
          {(control) => (
            <DatePicker {...control} value={draft.dueDate} onValueChange={(dueDate) => update({ dueDate })} />
          )}
        </FormField>
        <div role="group" aria-label="Quick due dates" className="flex flex-wrap gap-2 sm:col-span-2">
          {dueChips().map(({ label, date }) => (
            <Button
              key={label}
              type="button"
              variant={draft.dueDate === date ? "secondary" : "outline"}
              aria-pressed={draft.dueDate === date}
              className="h-11 px-3 md:h-8"
              onClick={() => update({ dueDate: date })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <label htmlFor={`${id}-paid`} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3">
        <span>
          <span className="block text-sm font-medium">Already paid</span>
          <span className="block text-xs text-muted-foreground">Reminders stop for this bill</span>
        </span>
        <Switch id={`${id}-paid`} checked={draft.paid} onCheckedChange={(paid) => update({ paid })} />
      </label>
      {replaced && (
        <p role="status" className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
          This updates the bill from {formatShortDate(replaced.statementDate)}.
        </p>
      )}
      {unpaid && (
        <p role="status" className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
          The {formatShortDate(unpaid.statementDate)} bill isn&apos;t marked paid. Include any unpaid balance in this bill&apos;s amount.
        </p>
      )}
      {onRemove && (
        <Button type="button" variant="ghost" onClick={onRemove} className="-ml-2 h-11 px-2 text-destructive hover:text-destructive md:h-9">
          <Trash2 aria-hidden />
          Remove this bill
        </Button>
      )}
    </form>
  );
}

export function BillForm({ open, onOpenChange, ...fields }: BillFormProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={fields.statement ? "Edit bill" : "Add bill"}
      description={fields.card.nickname}
      formId={FORM_ID}
      submitLabel={fields.statement ? "Save changes" : "Add bill"}
    >
      <BillFormFields {...fields} />
    </FormOverlay>
  );
}
