"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { todayIso } from "@/lib/format";
import { parseMoney, validateLength, validateMoney } from "@/lib/validation";
import { validateDate } from "@/lib/validation/date";
import { Input } from "@/components/ui/input";
import { focusField } from "@/components/cards/focus-field";
import { DatePicker } from "@/components/common/date-picker";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";

export const PF_CONTRIBUTION_FORM_ID = "pf-contribution-form";

export type PfContributionInput = { on: string; pf: { employee: number; employer?: number }; note?: string };

type Errors = { employee?: string | null; employer?: string | null; on?: string | null; note?: string | null };

function ContributionFields({ onSubmit }: { onSubmit: (input: PfContributionInput) => void }) {
  const [draft, setDraft] = useState({ employee: "", employer: "", on: todayIso(), note: "" });
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges(draft);

  function set(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, null])) }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const employee = parseMoney(draft.employee);
    const employer = parseMoney(draft.employer);
    const found: Errors = {
      employee: validateMoney(draft.employee, { required: true }) ?? (!employee && !employer ? "Enter an amount above 0" : null),
      employer: validateMoney(draft.employer),
      on: validateDate(draft.on, { required: true }),
      note: validateLength(draft.note, 120),
    };
    const first = (["employee", "employer", "on", "note"] as const).find((key) => found[key]);
    if (first || employee === undefined) {
      flushSync(() => setErrors(found));
      focusField(`pf-c-${first ?? "employee"}`);
      return;
    }
    const note = draft.note.trim();
    onSubmit({ on: draft.on, pf: { employee, ...(employer ? { employer } : {}) }, ...(note ? { note } : {}) });
  }

  return (
    <form id={PF_CONTRIBUTION_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="pf-c-employee" label="Your contribution" required error={errors.employee}>
        {(control) => <MoneyInput {...control} value={draft.employee} onValueChange={(employee) => set({ employee })} />}
      </FormField>
      <FormField id="pf-c-employer" label="Employer contribution" optional error={errors.employer}>
        {(control) => <MoneyInput {...control} value={draft.employer} onValueChange={(employer) => set({ employer })} />}
      </FormField>
      <FormField id="pf-c-on" label="Date" required error={errors.on}>
        {(control) => <DatePicker {...control} value={draft.on} max={todayIso()} onValueChange={(on) => set({ on })} />}
      </FormField>
      <FormField id="pf-c-note" label="Note" optional error={errors.note}>
        {(control) => <Input {...control} value={draft.note} onChange={(event) => set({ note: event.target.value })} maxLength={120} autoComplete="off" className={inputClass} />}
      </FormField>
      <p className="text-xs text-muted-foreground">Adds to your PF balance only. Your bank balance doesn&apos;t change.</p>
    </form>
  );
}

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onSubmit: (input: PfContributionInput) => void };

export function PfContributionForm({ open, onOpenChange, onSubmit }: Props) {
  return (
    <FormOverlay open={open} onOpenChange={onOpenChange} title="Add PF contribution" formId={PF_CONTRIBUTION_FORM_ID} submitLabel="Add contribution">
      <ContributionFields onSubmit={onSubmit} />
    </FormOverlay>
  );
}
