"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getLoginParams } from "@/app/(auth)/actions";
import { verifyErasePassword } from "@/app/(app)/settings/actions";
import {
  ACCOUNT_MESSAGES,
  ERASE_CONFIRMATION,
  initialSettingsActionState,
  type SettingsActionState,
} from "@/app/(app)/settings/_lib/account-schemas";
import { resolveLoginSecret } from "@/lib/auth/login-verifier";
import { safeAction } from "@/lib/auth/safe-action";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { NoAutofillPasswordInput } from "@/components/auth/no-autofill-password-input";
import { SettingsOverlay } from "@/components/settings/settings-overlay";

const FORM_ID = "erase-vault-form";

async function verifyWithPassword(prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  const password = formData.get("password");
  if (typeof password === "string" && password) {
    const login = await resolveLoginSecret(await getLoginParams(), password);
    if (!login.ok) return { status: "error", message: login.message };
    formData.set("password", login.secret);
  }
  return verifyErasePassword(prev, formData);
}

const submitVerify = safeAction<SettingsActionState>(verifyWithPassword, { status: "error", message: ACCOUNT_MESSAGES.unavailable });

type EraseDataButtonProps = {
  items: number;
  files: number;
  onErase: () => Promise<void> | void;
};

type EraseOverlayProps = EraseDataButtonProps & {
  onOpenChange: (open: boolean) => void;
};

function EraseOverlay({ items, files, onErase, onOpenChange }: EraseOverlayProps) {
  const [state, action, pending] = useActionState(submitVerify, initialSettingsActionState);
  const [confirmation, setConfirmation] = useState("");
  const [erasing, setErasing] = useState(false);
  const handled = useRef(state);
  const errors = state.fieldErrors ?? {};
  const busy = pending || erasing;

  useEffect(() => {
    if (handled.current === state || state.status !== "success") return;
    handled.current = state;
    setErasing(true);
    void Promise.resolve()
      .then(onErase)
      .then(
        () => toast.success("Vault erased", { description: `${plural(items, "item")} removed on all your devices.` }),
        () => toast.error("Couldn't erase your vault", { description: "Nothing more was removed. Try again in a moment." }),
      )
      .finally(() => {
        setErasing(false);
        onOpenChange(false);
      });
  }, [state, items, onErase, onOpenChange]);

  return (
    <SettingsOverlay
      open
      onOpenChange={onOpenChange}
      title="Erase all vault data?"
      description="This can't be undone."
      action={{
        formId: FORM_ID,
        label: "Erase everything",
        pendingLabel: erasing ? "Erasing…" : "Checking…",
        pending: busy,
        disabled: confirmation.trim() !== ERASE_CONFIRMATION,
        variant: "destructive",
      }}
    >
      <form id={FORM_ID} action={action} className="space-y-4" noValidate>
        <div className="space-y-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-xs/5 text-muted-foreground">
          <p className="font-medium text-destructive">
            This deletes {plural(items, "item")} and {plural(files, "file")} from your vault on every device.
          </p>
          <p>Your profile, saved emails &amp; numbers and your account are kept. Export a backup first if you might need them.</p>
        </div>
        {state.status === "error" && state.message && !state.fieldErrors && <FormMessage tone="error">{state.message}</FormMessage>}
        <FormField id="erase-vault-password" label="Master password" hint="The password you use to sign in." error={errors.password}>
          <NoAutofillPasswordInput id="erase-vault-password" name="password" required disabled={busy} error={errors.password} />
        </FormField>
        <FormField id="erase-vault-confirmation" label={`Type ${ERASE_CONFIRMATION} to confirm`} error={errors.confirmation}>
          <Input
            id="erase-vault-confirmation"
            name="confirmation"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            disabled={busy}
            aria-invalid={Boolean(errors.confirmation) || undefined}
            aria-describedby={errors.confirmation ? "erase-vault-confirmation-error" : undefined}
            className={cn(inputClass, "font-mono tracking-widest")}
          />
        </FormField>
      </form>
    </SettingsOverlay>
  );
}

export function EraseDataButton({ items, files, onErase }: EraseDataButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="destructive" className="h-11 gap-1.5 md:h-8" disabled={items === 0} onClick={() => setOpen(true)}>
        <Trash2 aria-hidden />
        Erase vault
      </Button>
      {open && <EraseOverlay items={items} files={files} onErase={onErase} onOpenChange={setOpen} />}
    </>
  );
}
