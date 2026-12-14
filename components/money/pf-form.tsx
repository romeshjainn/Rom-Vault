"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { Holding } from "@/lib/types";
import { newId, nowIso } from "@/lib/format";
import { HOLDING_NAME_MAX } from "@/lib/money";
import { moneyToInput, parseMoney, validateLength, validateMoney } from "@/lib/validation";
import { Input } from "@/components/ui/input";
import { focusField } from "@/components/cards/focus-field";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";

export const PF_FORM_ID = "pf-form";

type Errors = { name?: string | null; uan?: string | null; employer?: string | null; amount?: string | null };

type FieldsProps = { holding?: Holding; onSave: (holding: Holding) => void };

function PfFields({ holding, onSave }: FieldsProps) {
  const [draft, setDraft] = useState({
    name: holding?.name ?? "Provident fund",
    uan: holding?.pf?.uan ?? "",
    employer: holding?.pf?.employer ?? "",
    amount: moneyToInput(holding?.amount),
  });
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges(draft);

  function set(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, null])) }));
  }

  function check(): Errors {
    return {
      name: validateLength(draft.name, HOLDING_NAME_MAX, { required: true, label: "a name" }),
      uan: draft.uan.trim() && !/^\d{12}$/.test(draft.uan.trim()) ? "UAN has 12 digits" : null,
      employer: validateLength(draft.employer, 80),
      amount: holding ? null : validateMoney(draft.amount),
    };
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = check();
    const first = (["name", "uan", "employer", "amount"] as const).find((key) => found[key]);
    if (first) {
      flushSync(() => setErrors(found));
      focusField(`pf-${first}`);
      return;
    }
    const uan = draft.uan.trim();
    const employer = draft.employer.trim();
    const pf = uan || employer ? { ...(uan ? { uan } : {}), ...(employer ? { employer } : {}) } : undefined;
    onSave(
      holding
        ? { ...holding, name: draft.name.trim(), pf }
        : { id: newId("hold"), kind: "pf", name: draft.name.trim(), amount: parseMoney(draft.amount) ?? 0, balanceUpdatedOn: nowIso(), ...(pf ? { pf } : {}) }
    );
  }

  return (
    <form id={PF_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="pf-name" label="Name" required error={errors.name}>
        {(control) => <Input {...control} value={draft.name} onChange={(event) => set({ name: event.target.value })} maxLength={HOLDING_NAME_MAX} autoComplete="off" className={inputClass} />}
      </FormField>
      {!holding && (
        <FormField id="pf-amount" label="Current PF balance" optional hint="You can adjust it later" error={errors.amount}>
          {(control) => <MoneyInput {...control} value={draft.amount} onValueChange={(amount) => set({ amount })} />}
        </FormField>
      )}
      <FormField id="pf-uan" label="UAN" optional error={errors.uan}>
        {(control) => <Input {...control} value={draft.uan} onChange={(event) => set({ uan: event.target.value.replace(/\D/g, "").slice(0, 12) })} inputMode="numeric" autoComplete="off" className={`${inputClass} font-mono tabular-nums`} />}
      </FormField>
      <FormField id="pf-employer" label="Employer" optional error={errors.employer}>
        {(control) => <Input {...control} value={draft.employer} onChange={(event) => set({ employer: event.target.value })} maxLength={80} autoComplete="off" className={inputClass} />}
      </FormField>
    </form>
  );
}

type PfFormProps = { open: boolean; onOpenChange: (open: boolean) => void; holding?: Holding; onSave: (holding: Holding) => void };

export function PfForm({ open, onOpenChange, holding, onSave }: PfFormProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={holding ? "Edit PF account" : "Add PF account"}
      formId={PF_FORM_ID}
      submitLabel={holding ? "Save changes" : "Add PF"}
    >
      <PfFields holding={holding} onSave={onSave} />
    </FormOverlay>
  );
}
