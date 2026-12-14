"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getLoginParams, signIn } from "@/app/(auth)/actions";
import { initialAuthFormState, type AuthFormState } from "@/lib/auth/form-state";
import { resolveLoginSecret } from "@/lib/auth/login-verifier";
import { AUTH_MESSAGES, authNoticeFor } from "@/lib/auth/messages";
import { clearPasswordHandoff, holdPasswordHandoff } from "@/lib/auth/password-handoff";
import { sanitizeNext } from "@/lib/auth/redirect";
import { isNavigationError, safeAction } from "@/lib/auth/safe-action";
import { clearWidgets } from "@/lib/widgets/native";
import { FormField } from "@/components/common/form-field";
import { AuthCard } from "@/components/auth/auth-card";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { SetupPasswordForm } from "@/components/auth/setup-password-form";
import { SubmitButton } from "@/components/auth/submit-button";

async function signInWithOnePassword(prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = formData.get("password");
  if (typeof password !== "string" || !password) return { status: "error", fieldErrors: { password: "Enter your password." } };
  const login = await resolveLoginSecret(await getLoginParams(), password);
  if (!login.ok) return { status: "error", message: login.message };
  formData.set("password", login.secret);
  holdPasswordHandoff({ password, secret: login.secret, derived: login.derived });
  try {
    const result = await signIn(prev, formData);
    if (result) clearPasswordHandoff();
    return result;
  } catch (error) {
    if (!isNavigationError(error)) clearPasswordHandoff();
    throw error;
  }
}

const submitSignIn = safeAction<AuthFormState>(signInWithOnePassword, { status: "error", message: AUTH_MESSAGES.unavailable });

export function LoginForm() {
  const searchParams = useSearchParams();
  const [state, formAction, pending] = useActionState(submitSignIn, initialAuthFormState);
  const [password, setPassword] = useState("");
  const [seenState, setSeenState] = useState(state);
  const [dismissedSetup, setDismissedSetup] = useState<AuthFormState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  if (seenState !== state) {
    setSeenState(state);
    if (state.status === "error") setPassword("");
  }
  const next = sanitizeNext(searchParams.get("next"), "/");
  const notice =
    state.status === "idle"
      ? authNoticeFor({
          signedOut: searchParams.get("signedOut"),
          reset: searchParams.get("reset"),
          session: searchParams.get("session"),
        })
      : null;
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    clearPasswordHandoff();
    void clearWidgets().catch(() => undefined);
    return () => setPassword("");
  }, []);

  useEffect(() => {
    if (state.status === "error") inputRef.current?.focus();
  }, [state]);

  if (state.status === "setup" && dismissedSetup !== state) {
    return (
      <SetupPasswordForm
        initialPassword={password}
        next={next}
        onBack={() => {
          setPassword("");
          setDismissedSetup(state);
        }}
      />
    );
  }

  return (
    <AuthCard title="Sign in to Vault" description="One password signs you in and unlocks your vault.">
      <form action={formAction} className="space-y-4" noValidate>
        {notice && <FormMessage tone={notice.tone}>{notice.message}</FormMessage>}
        {state.status === "error" && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
        <input type="hidden" name="next" value={next} />
        <FormField id="login-password" label="Master password" hint="First time? Use your temporary password." error={errors.password}>
          <PasswordInput
            ref={inputRef}
            id="login-password"
            name="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            readOnly={pending}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
          />
        </FormField>
        <SubmitButton pending={pending} pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
