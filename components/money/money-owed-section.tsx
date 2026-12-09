"use client";

import { useState } from "react";
import { HandCoins, Pencil, Plus, Trash2 } from "lucide-react";
import type { OwedEntry } from "@/lib/types";
import { newId } from "@/lib/format";
import { moneyToInput, parseMoney, validateLength, validateMoney } from "@/lib/validation";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { toastWithUndo } from "@/components/common/undo-toast";
import { Amount } from "@/components/money/amount";

const FORM_ID = "money-owed-form";

type OwedFormProps = { entry?: OwedEntry; onSave: (entry: OwedEntry) => void };

function OwedForm({ entry, onSave }: OwedFormProps) {
  const [name, setName] = useState(entry?.name ?? "");
  const [amount, setAmount] = useState(moneyToInput(entry?.amount));
  const [errors, setErrors] = useState<{ name?: string; amount?: string }>({});
  useUnsavedChanges({ name, amount });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = {
      name: name.trim() ? validateLength(name, 60) ?? undefined : "Enter who or what you owe",
      amount: validateMoney(amount, { required: true }) ?? (parseMoney(amount) === 0 ? "Enter an amount above 0" : undefined),
    };
    setErrors(found);
    if (found.name || found.amount) return;
    onSave({ id: entry?.id ?? newId("owed"), name: name.trim(), amount: parseMoney(amount) ?? 0 });
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormField id="owed-name" label="Owed to" required error={errors.name}>
        {(control) => (
          <Input
            {...control}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
            placeholder="Friend, loan, rent…"
            maxLength={80}
            autoComplete="off"
            className={inputClass}
          />
        )}
      </FormField>
      <FormField id="owed-amount" label="Amount you owe" required error={errors.amount}>
        {(control) => (
          <MoneyInput
            {...control}
            value={amount}
            onValueChange={(value) => {
              setAmount(value);
              setErrors((current) => ({ ...current, amount: undefined }));
            }}
            placeholder="5,000"
          />
        )}
      </FormField>
    </form>
  );
}

export function MoneyOwedSection({ show }: { show: boolean }) {
  const { preferences, actions } = useVault();
  const entries = preferences.moneyOwed ?? [];
  const [editing, setEditing] = useState<OwedEntry | "new" | null>(null);

  function save(entry: OwedEntry) {
    const exists = entries.some((item) => item.id === entry.id);
    actions.setPreference("moneyOwed", exists ? entries.map((item) => (item.id === entry.id ? entry : item)) : [...entries, entry]);
    setEditing(null);
  }

  function remove(entry: OwedEntry) {
    const previous = entries;
    actions.setPreference("moneyOwed", entries.filter((item) => item.id !== entry.id));
    toastWithUndo(`Removed ${entry.name}`, () => actions.setPreference("moneyOwed", previous));
  }

  return (
    <section aria-labelledby="owed-heading" className="overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4 md:pl-5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-current/10 text-cat-bill">
          <HandCoins className="size-4" aria-hidden />
        </span>
        <h2 id="owed-heading" className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
          Money you owe
        </h2>
        {entries.length > 0 && <Amount value={entries.reduce((sum, entry) => sum + entry.amount, 0)} show={show} className="text-sm font-semibold" />}
        <Button variant="ghost" size="icon" className="size-11 text-muted-foreground md:size-9" aria-label="Add money you owe" onClick={() => setEditing("new")}>
          <Plus aria-hidden />
        </Button>
      </div>
      {entries.length > 0 ? (
        <ul className="divide-y border-t">
          {entries.map((entry) => (
            <li key={entry.id} className="flex min-h-14 items-center gap-1 pr-2 pl-4 md:pl-5">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.name}</span>
              <Amount value={entry.amount} show={show} className="text-sm" />
              <Button variant="ghost" size="icon" className="size-11 text-muted-foreground md:size-9" aria-label={`Edit ${entry.name}`} onClick={() => setEditing(entry)}>
                <Pencil aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" className="size-11 text-muted-foreground md:size-9" aria-label={`Remove ${entry.name}`} onClick={() => remove(entry)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground md:px-5">Nothing added. Add money you owe to someone to include it in your total.</p>
      )}

      <FormOverlay
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Add money you owe" : "Edit money you owe"}
        description="This is subtracted from your total money."
        formId={FORM_ID}
        submitLabel="Save"
      >
        {editing !== null && <OwedForm key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? undefined : editing} onSave={save} />}
      </FormOverlay>
    </section>
  );
}
