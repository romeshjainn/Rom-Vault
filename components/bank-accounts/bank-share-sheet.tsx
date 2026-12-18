"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { BankAccount } from "@/lib/types";
import { bankNameOf } from "@/lib/banks";
import { copyText } from "@/lib/use-copy";
import { FormOverlay } from "@/components/common/form-overlay";
import { RevealedForm } from "@/components/cards/revealed-form";
import { bankShareText, type BankShareKind } from "@/components/bank-accounts/share-text";

export const BANK_SHARE_FORM_ID = "bank-share-form";

type BankShareSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: BankAccount;
};

const choices: { value: BankShareKind; title: string; description: string }[] = [
  { value: "receiving", title: "For receiving money", description: "Holder, full account number, IFSC, bank and branch" },
  { value: "masked", title: "Masked summary", description: "Bank, last 4 digits and IFSC" },
];

function canShare() {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

function ShareChooser({ account, onDone }: { account: BankAccount; onDone: () => void }) {
  const [kind, setKind] = useState<BankShareKind>("masked");
  const text = bankShareText(account, kind);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canShare()) {
      navigator.share({ title: `${bankNameOf(account.bank, account.bankName)} account details`, text }).then(onDone, () => undefined);
      return;
    }
    copyText(text, "account details").then(onDone);
  }

  return (
    <form id={BANK_SHARE_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">What to share</legend>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-ring motion-reduce:transition-none",
              kind === choice.value ? "border-primary bg-primary/5" : "hover:bg-muted"
            )}
          >
            <input
              type="radio"
              name="share-kind"
              value={choice.value}
              checked={kind === choice.value}
              onChange={() => setKind(choice.value)}
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{choice.title}</span>
              <span className="block text-xs text-muted-foreground">{choice.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <p id={`${BANK_SHARE_FORM_ID}-preview-label`} className="text-xs font-medium text-muted-foreground">
          Preview
        </p>
        <p
          aria-labelledby={`${BANK_SHARE_FORM_ID}-preview-label`}
          className="rounded-lg border bg-subtle px-3 py-2.5 font-mono text-sm whitespace-pre-line tabular-nums wrap-anywhere"
        >
          {text}
        </p>
        <p className="text-xs text-muted-foreground">Shared text isn&apos;t cleared automatically.</p>
      </div>
    </form>
  );
}

export function BankShareSheet({ open, onOpenChange, account }: BankShareSheetProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title="Share account details"
      description="Choose how much to share."
      formId={BANK_SHARE_FORM_ID}
      submitLabel={canShare() ? "Share" : "Copy"}
    >
      <RevealedForm collection="bankAccounts" id={account.id} label="account details" onFailed={() => onOpenChange(false)}>
        {(full) => <ShareChooser account={full ?? account} onDone={() => onOpenChange(false)} />}
      </RevealedForm>
    </FormOverlay>
  );
}
