"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { Debt } from "@/lib/types";
import type { SameAnswer } from "@/lib/finance/history";
import { formatInr, todayIso } from "@/lib/format";
import { accountLabel } from "@/lib/selectors";
import { moneyToInput, parseMoney, validateMoney } from "@/lib/validation";
import { validateDate } from "@/lib/validation/date";
import { useVault } from "@/lib/vault-store";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField, triggerClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { useSamePayment } from "@/components/money/same-payment-field";
import { useShowAmounts } from "@/components/money/use-show-amounts";

export const DEBT_PAYMENT_FORM_ID = "debt-payment-form";

const NO_ACCOUNT = "none";

type Errors = { amount?: string | null; on?: string | null };

export type DebtPaymentInput = { amount: number; on: string; accountId?: string } & SameAnswer;

type PaymentFieldsProps = { debt: Debt; onSubmit: (input: DebtPaymentInput) => void };

function PaymentFields({ debt, onSubmit }: PaymentFieldsProps) {
  const { bankAccounts, holdings } = useVault();
  const accounts = [
    ...bankAccounts.map((account) => ({ id: account.id, label: accountLabel(account) })),
    ...holdings.filter(({ kind }) => kind === "wallet" || kind === "cash").map(({ id, name }) => ({ id, label: name })),
  ];
  const [show] = useShowAmounts();
  const [amount, setAmount] = useState(moneyToInput(debt.amount));
  const [on, setOn] = useState(todayIso());
  const [accountId, setAccountId] = useState(NO_ACCOUNT);
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges({ amount, on, accountId });
  const owe = debt.direction === "i-owe";
  const typed = parseMoney(amount);
  const samePayment = useSamePayment(
    typed && bankAccounts.some(({ id }) => id === accountId) ? [{ accountId, direction: owe ? "debit" : "credit", amount: typed, on, kind: "repay" }] : []
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseMoney(amount);
    const found: Errors = {
      amount: validateMoney(amount, { required: true }),
      on: validateDate(on, { required: true }),
    };
    if (!found.amount && value === 0) found.amount = "Enter an amount above 0";
    else if (!found.amount && value !== undefined && value > debt.amount) found.amount = show ? `Only ${formatInr(debt.amount)} is pending` : "That is more than what is pending";
    if (found.amount || found.on || value === undefined) {
      flushSync(() => setErrors(found));
      focusField(found.amount ? "debt-pay-amount" : "debt-pay-on");
      return;
    }
    const answer = samePayment.check();
    if (answer) onSubmit({ amount: value, on, ...(accountId !== NO_ACCOUNT ? { accountId } : {}), ...answer });
  }

  return (
    <form id={DEBT_PAYMENT_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="debt-pay-amount" label={owe ? "Amount you are paying" : "Amount received"} required error={errors.amount} hint="Enter less than the pending amount for a part payment">
        {(control) => (
          <MoneyInput
            {...control}
            value={amount}
            onValueChange={(next) => {
              setAmount(next);
              setErrors((current) => ({ ...current, amount: null }));
            }}
          />
        )}
      </FormField>
      <FormField id="debt-pay-on" label="Date" required error={errors.on}>
        {(control) => (
          <DatePicker
            {...control}
            value={on}
            max={todayIso()}
            onValueChange={(next) => {
              setOn(next);
              setErrors((current) => ({ ...current, on: null }));
            }}
          />
        )}
      </FormField>
      {accounts.length > 0 && (
        <FormField id="debt-pay-account" label={owe ? "Paid from" : "Received in"} optional hint={owe ? "That account's balance goes down" : "That account's balance goes up"}>
          {(control) => (
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger {...control} className={triggerClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_ACCOUNT} className="min-h-11 md:min-h-8">
                  Don&apos;t change any account
                </SelectItem>
                {accounts.map(({ id, label }) => (
                  <SelectItem key={id} value={id} className="min-h-11 md:min-h-8">
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      )}
      {samePayment.fields}
    </form>
  );
}

type DebtPaymentFormProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  debt: Debt | null;
  onSubmit: (input: DebtPaymentInput) => void;
};

export function DebtPaymentForm({ open, onOpenChange, debt, onSubmit }: DebtPaymentFormProps) {
  return (
    <FormOverlay
      open={open && debt !== null}
      onOpenChange={onOpenChange}
      title={debt?.direction === "owed-to-me" ? "Record money received" : "Record payment"}
      description={debt ? debt.counterparty : undefined}
      formId={DEBT_PAYMENT_FORM_ID}
      submitLabel="Record"
    >
      {debt && <PaymentFields key={debt.id} debt={debt} onSubmit={onSubmit} />}
    </FormOverlay>
  );
}
