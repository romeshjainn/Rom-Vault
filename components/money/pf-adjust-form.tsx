"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { todayIso } from "@/lib/format";
import { moneyToInput, parseMoney, validateLength, validateMoney } from "@/lib/validation";
import { validateDate } from "@/lib/validation/date";
import { Input } from "@/components/ui/input";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";

export const PF_ADJUST_FORM_ID = "pf-adjust-form";

export type PfAdjustInput = { balance: number; on: string; note?: string };

type Errors = { balance?: string | null; on?: string | null; note?: string | null };

function AdjustFields({ balance, onSubmit }: { balance: number; onSubmit: (input: PfAdjustInput) => void }) {
  const [draft, setDraft] = useState({ balance: moneyToInput(balance), on: todayIso(), note: "" });
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges(draft);

  function set(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, null])) }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseMoney(draft.balance);
    const found: Errors = {
      balance: validateMoney(draft.balance, { required: true }),
      on: validateDate(draft.on, { required: true }),
      note: validateLength(draft.note, 120),
    };
    const first = (["balance", "on", "note"] as const).find((key) => found[key]);
    if (first || value === undefined) {
      flushSync(() => setErrors(found));
      focusField(`pf-a-${first ?? "balance"}`);
      return;
    }
    const note = draft.note.trim();
    onSubmit({ balance: value, on: draft.on, ...(note ? { note } : {}) });
  }

  return (
    <form id={PF_ADJUST_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="pf-a-balance" label="Correct PF balance" required error={errors.balance} hint="Use this to match your passbook, interest or a withdrawal">
        {(control) => <MoneyInput {...control} value={draft.balance} onValueChange={(next) => set({ balance: next })} />}
      </FormField>
      <FormField id="pf-a-on" label="Date" required error={errors.on}>
        {(control) => <DatePicker {...control} value={draft.on} max={todayIso()} onValueChange={(on) => set({ on })} />}
      </FormField>
      <FormField id="pf-a-note" label="Note" optional error={errors.note}>
        {(control) => <Input {...control} value={draft.note} onChange={(event) => set({ note: event.target.value })} placeholder="e.g. Yearly interest" maxLength={120} autoComplete="off" className={inputClass} />}
      </FormField>
    </form>
  );
}

type Props = { open: boolean; onOpenChange: (open: boolean) => void; balance: number; onSubmit: (input: PfAdjustInput) => void };

export function PfAdjustForm({ open, onOpenChange, balance, onSubmit }: Props) {
  return (
    <FormOverlay open={open} onOpenChange={onOpenChange} title="Adjust PF balance" formId={PF_ADJUST_FORM_ID} submitLabel="Save balance">
      <AdjustFields balance={balance} onSubmit={onSubmit} />
    </FormOverlay>
  );
}
