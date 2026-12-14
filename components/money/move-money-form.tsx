"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { canMove, getMoveSources, getMoveTargets, type MoneyEntry } from "@/lib/money";
import type { SameAnswer, SmsLeg } from "@/lib/finance/history";
import { formatInr, todayIso } from "@/lib/format";
import { parseMoney, validateMoney } from "@/lib/validation";
import { useVault } from "@/lib/vault-store";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { focusField } from "@/components/cards/focus-field";
import { FormField, triggerClass, type FieldControlProps } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { Amount } from "@/components/money/amount";
import { useSamePayment } from "@/components/money/same-payment-field";
import { useShowAmounts } from "@/components/money/use-show-amounts";

type MoveMoneyFormProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMove: (from: MoneyEntry, to: MoneyEntry, amount: number, answer: SameAnswer) => void;
};

type Errors = { from?: string | null; to?: string | null; amount?: string | null };

const FORM_ID = "move-money-form";

const numberOf = (entry?: MoneyEntry) => (entry?.source.type === "bank" ? entry.source.account.accountNumber : undefined);

function bankLegs(from: MoneyEntry | undefined, to: MoneyEntry | undefined, amount: number | undefined): SmsLeg[] {
  if (!from || !to || !amount) return [];
  const leg = (entry: MoneyEntry, other: MoneyEntry, direction: SmsLeg["direction"]): SmsLeg[] =>
    entry.source.type === "bank" ? [{ accountId: entry.id, direction, amount, on: todayIso(), kind: "transfer", otherNumber: numberOf(other) }] : [];
  return [...leg(from, to, "debit"), ...leg(to, from, "credit")];
}

function MoveFields({ onMove }: Pick<MoveMoneyFormProps, "onMove">) {
  const state = useVault();
  const sources = getMoveSources(state);
  const allTargets = getMoveTargets(state);
  const [show] = useShowAmounts();
  const [fromId, setFromId] = useState(() => (sources.length === 1 ? sources[0].id : ""));
  const [toId, setToId] = useState(() => {
    const options = allTargets.filter((entry) => entry.id !== fromId);
    return options.length === 1 ? options[0].id : "";
  });
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges({ fromId, toId, amount });
  const targets = allTargets.filter((entry) => entry.id !== fromId);
  const samePayment = useSamePayment(
    bankLegs(
      sources.find((entry) => entry.id === fromId),
      targets.find((entry) => entry.id === toId),
      parseMoney(amount)
    )
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const from = sources.find((entry) => entry.id === fromId);
    const to = targets.find((entry) => entry.id === toId);
    const value = parseMoney(amount);
    const found: Errors = {
      from: from ? null : "Choose where the money comes from",
      to: to ? null : "Choose where the money goes",
      amount: validateMoney(amount, { required: true }),
    };
    if (!found.amount && value === 0) found.amount = "Enter an amount above 0";
    else if (!found.amount && from && value !== undefined && !canMove(from, value)) found.amount = show ? `${from.title} has only ${formatInr(from.amount ?? 0)}` : `${from.title} doesn't have that much`;
    if (!from || !to || value === undefined || found.amount) {
      flushSync(() => setErrors(found));
      focusField(found.from ? "move-from" : found.to ? "move-to" : "move-amount");
      return;
    }
    const answer = samePayment.check();
    if (answer) onMove(from, to, value, answer);
  }

  function picker(control: FieldControlProps, value: string, onChange: (id: string) => void, options: MoneyEntry[]) {
    return (
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger {...control} className={triggerClass}>
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {options.map((entry) => (
            <SelectItem key={entry.id} value={entry.id} className="min-h-11 md:min-h-8">
              <span className="truncate">{entry.title}</span>
              {entry.amount !== undefined && <Amount value={entry.amount} show={show} className="ml-auto pl-3 text-xs text-muted-foreground" />}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  function chooseFrom(id: string) {
    setFromId(id);
    if (id === toId) setToId("");
    setErrors((current) => ({ ...current, from: null, amount: null }));
  }

  function chooseTo(id: string) {
    setToId(id);
    setErrors((current) => ({ ...current, to: null }));
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="move-from" label="From" required error={errors.from}>
        {(control) => picker(control, fromId, chooseFrom, sources)}
      </FormField>
      <FormField id="move-to" label="To" required error={errors.to}>
        {(control) => picker(control, toId, chooseTo, targets)}
      </FormField>
      <FormField id="move-amount" label="Amount" required error={errors.amount}>
        {(control) => (
          <MoneyInput
            {...control}
            value={amount}
            onValueChange={(value) => {
              setAmount(value);
              setErrors((current) => ({ ...current, amount: null }));
            }}
          />
        )}
      </FormField>
      {samePayment.fields}
    </form>
  );
}

export function MoveMoneyForm({ open, onOpenChange, onMove }: MoveMoneyFormProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title="Move money"
      description="Both balances change. Your total stays the same."
      formId={FORM_ID}
      submitLabel="Move money"
    >
      <MoveFields onMove={onMove} />
    </FormOverlay>
  );
}
