"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { SyncEngine } from "@/lib/sync/engine";
import { getLoginParams } from "@/app/(auth)/actions";
import { deleteAccount } from "@/app/(app)/settings/actions";
import { ACCOUNT_MESSAGES, DELETE_CONFIRMATION, initialSettingsActionState, type SettingsActionState } from "@/app/(app)/settings/_lib/account-schemas";
import { resolveLoginSecret } from "@/lib/auth/login-verifier";
import { safeAction } from "@/lib/auth/safe-action";
import { cn } from "@/lib/utils";
import { markSigningOut } from "@/lib/auth/session-signal";
import { Input } from "@/components/ui/input";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { NoAutofillPasswordInput } from "@/components/auth/no-autofill-password-input";
import { SettingsOverlay } from "@/components/settings/settings-overlay";
import { wipeDeviceData } from "@/components/account/wipe-device-data";

const FORM_ID = "delete-account-form";

async function deleteWithPassword(prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  const password = formData.get("password");
  if (typeof password === "string" && password) {
    const login = await resolveLoginSecret(await getLoginParams(), password);
    if (!login.ok) return { status: "error", message: login.message };
    formData.set("password", login.secret);
  }
  return deleteAccount(prev, formData);
}

const submitDelete = safeAction<SettingsActionState>(deleteWithPassword, { status: "error", message: ACCOUNT_MESSAGES.unavailable });

type DeleteAccountDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  engine: SyncEngine | null;
  lock?: () => void;
  onDeleted?: () => void;
};

function DeleteAccountOverlay({ onOpenChange, userId, engine, lock, onDeleted }: Omit<DeleteAccountDialogProps, "open">) {
  const [state, action, pending] = useActionState(submitDelete, initialSettingsActionState);
  const [confirmation, setConfirmation] = useState("");
  const [finishing, setFinishing] = useState(false);
  const handled = useRef(state);
  const errors = state.fieldErrors ?? {};
  const busy = pending || finishing;

  useEffect(() => {
    if (handled.current === state || state.status !== "success") return;
    handled.current = state;
    setFinishing(true);
    markSigningOut();
    onDeleted?.();
    void wipeDeviceData({ userId, engine }).finally(() => {
      lock?.();
      window.location.assign(new URL("/login?signedOut=1", window.location.origin).href);
    });
  }, [state, userId, engine, lock, onDeleted]);

  return (
    <SettingsOverlay
      open
      onOpenChange={onOpenChange}
      title="Delete your account?"
      description="This can't be undone."
      action={{
        formId: FORM_ID,
        label: "Delete account",
        pendingLabel: finishing ? "Signing out…" : "Deleting…",
        pending: busy,
        disabled: confirmation.trim() !== DELETE_CONFIRMATION,
        variant: "destructive",
      }}
    >
      <form id={FORM_ID} action={action} className="space-y-4" noValidate>
        <div className="space-y-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-xs/5 text-muted-foreground">
          <p className="font-medium text-destructive">Deleting your account permanently removes:</p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>every item, file and share link in your vault</li>
            <li>your keys, so existing backups can only be restored into a new account</li>
            <li>your sign-in and every session, on all devices</li>
          </ul>
          <p>To keep your account and only clear its contents, use Erase vault data in Data &amp; backup instead.</p>
        </div>
        {state.status === "error" && state.message && !state.fieldErrors && <FormMessage tone="error">{state.message}</FormMessage>}
        <FormField id="delete-account-password" label="Master password" hint="The password you use to sign in." error={errors.password}>
          <NoAutofillPasswordInput
            id="delete-account-password"
            name="password"
            required
            disabled={busy}
            error={errors.password}
          />
        </FormField>
        <FormField
          id="delete-account-confirmation"
          label={`Type ${DELETE_CONFIRMATION} to confirm`}
          error={errors.confirmation}
        >
          <Input
            id="delete-account-confirmation"
            name="confirmation"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            disabled={busy}
            aria-invalid={Boolean(errors.confirmation) || undefined}
            aria-describedby={errors.confirmation ? "delete-account-confirmation-error" : undefined}
            className={cn(inputClass, "font-mono tracking-widest")}
          />
        </FormField>
      </form>
    </SettingsOverlay>
  );
}

export function DeleteAccountDialog({ open, ...props }: DeleteAccountDialogProps) {
  return open ? <DeleteAccountOverlay {...props} /> : null;
}
