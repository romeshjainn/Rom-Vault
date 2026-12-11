"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, MessageCircleQuestion, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { completeRecovery, verifyRecoveryAnswers } from "@/app/(auth)/login/continue/actions";
import { createLoginVerifier, rememberDerivedLogin } from "@/lib/auth/login-verifier";
import { LOGIN_PATHS } from "@/lib/auth/messages";
import { clearPasswordHandoff } from "@/lib/auth/password-handoff";
import { defaultKdfParams } from "@/lib/crypto/kdf";
import type { Envelope, KdfParams } from "@/lib/crypto/types";
import { answerVerifier, deriveAnswerSecret, rewrapUnderPassword, unwrapWithAnswers, unwrapWithRecoveryKey, vaultProof } from "@/lib/recovery/remote-crypto";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, inputClass } from "@/components/common/form-field";
import { AuthCard } from "@/components/auth/auth-card";
import { FormMessage } from "@/components/auth/form-message";
import { SubmitButton } from "@/components/auth/submit-button";
import { MasterPasswordFields, newPasswordErrors, type NewPasswordErrors, type NewPasswordValues } from "@/components/lock/master-password-fields";

type Lock = { until: string | null };

type RemoteRecoveryFlowProps = {
  userId: string;
  prompts: string[];
  answersKdf: KdfParams;
  recoveryEnvelope: Envelope | null;
  initialLock: Lock | null;
};

type Step = "choose" | "answers" | "key" | "password";

const EXPIRED = "This page has expired. Go back to sign in and start again.";
const UNAVAILABLE = "Something went wrong. Try again in a moment.";

function lockMessage(lock: Lock) {
  if (!lock.until) return "Too many wrong answers. Try again tomorrow, or use your recovery key.";
  const at = new Date(lock.until).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return `Too many wrong answers. You can try again after ${at}.`;
}

export function RemoteRecoveryFlow({ userId, prompts, answersKdf, recoveryEnvelope, initialLock }: RemoteRecoveryFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("choose");
  const [lock, setLock] = useState<Lock | null>(initialLock);
  const [answers, setAnswers] = useState<string[]>(() => prompts.map(() => ""));
  const [recoveryKey, setRecoveryKey] = useState("");
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [values, setValues] = useState<NewPasswordValues>({ password: "", confirm: "" });
  const [errors, setErrors] = useState<NewPasswordErrors & { answers?: string; recoveryKey?: string }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => clearPasswordHandoff(), []);

  function go(next: Step) {
    setStep(next);
    setErrors({});
    setMessage(null);
  }

  async function submitAnswers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (answers.some((answer) => !answer.trim())) {
      setErrors({ answers: "Answer every question." });
      return;
    }
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const secret = await deriveAnswerSecret(answers, answersKdf);
      try {
        const result = await verifyRecoveryAnswers(await answerVerifier(secret));
        if (result.status === "ok") {
          setVaultKey(await unwrapWithAnswers(result.wrapped, secret, result.share, userId));
          setAnswers(prompts.map(() => ""));
          go("password");
        } else if (result.status === "wrong") {
          setErrors({ answers: `Those answers don't match. ${result.remaining} ${result.remaining === 1 ? "try" : "tries"} left today.` });
        } else if (result.status === "locked") {
          setLock({ until: result.until });
          go("choose");
        } else {
          setMessage(result.status === "expired" ? EXPIRED : UNAVAILABLE);
        }
      } finally {
        secret.fill(0);
      }
    } catch {
      setMessage(UNAVAILABLE);
    } finally {
      setPending(false);
    }
  }

  async function submitKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !recoveryEnvelope) return;
    if (!recoveryKey.trim()) {
      setErrors({ recoveryKey: "Enter your recovery key." });
      return;
    }
    setPending(true);
    try {
      setVaultKey(await unwrapWithRecoveryKey(recoveryEnvelope, recoveryKey, userId));
      setRecoveryKey("");
      go("password");
    } catch {
      setErrors({ recoveryKey: "That recovery key doesn't work. Check it and try again." });
    } finally {
      setPending(false);
    }
  }

  async function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !vaultKey) return;
    const next = newPasswordErrors(values);
    setErrors(next);
    setMessage(null);
    if (Object.keys(next).length > 0) return;
    setPending(true);
    try {
      const kdf = defaultKdfParams();
      const wrappedKey = await rewrapUnderPassword(vaultKey, values.password, kdf, userId);
      const login = await createLoginVerifier(values.password);
      const result = await completeRecovery({
        proof: await vaultProof(vaultKey),
        kdf: JSON.stringify(kdf),
        wrappedKey,
        loginVerifier: login.verifier,
        loginKdf: JSON.stringify(login.kdf),
      });
      if (result.status === "ok") {
        rememberDerivedLogin();
        setVaultKey(null);
        router.replace(LOGIN_PATHS.passwordChanged);
        return;
      }
      setMessage(result.status === "expired" ? EXPIRED : UNAVAILABLE);
    } catch {
      setMessage(UNAVAILABLE);
    } finally {
      setPending(false);
    }
  }

  const back = (
    <Button type="button" variant="ghost" className="h-11 gap-1.5 md:h-8" disabled={pending} onClick={() => go("choose")}>
      <ArrowLeft aria-hidden />
      Back
    </Button>
  );

  if (step === "password") {
    return (
      <AuthCard title="Choose a new master password" description="It signs you in and unlocks your vault. Everything in your vault stays as it is.">
        <form onSubmit={submitPassword} className="space-y-4" noValidate>
          {message && <FormMessage tone="error">{message}</FormMessage>}
          <MasterPasswordFields
            idPrefix="continue-master"
            label="New master password"
            values={values}
            errors={errors}
            disabled={pending}
            onChange={(field, value) => {
              setValues((prev) => ({ ...prev, [field]: value }));
              if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
            }}
          />
          <SubmitButton pending={pending} pendingLabel="Saving…">
            Save and sign in
          </SubmitButton>
        </form>
      </AuthCard>
    );
  }

  if (step === "answers") {
    return (
      <AuthCard title="Answer your questions" description="Case, spaces and punctuation don't matter." footer={back}>
        <form onSubmit={submitAnswers} className="space-y-4" noValidate>
          {message && <FormMessage tone="error">{message}</FormMessage>}
          {errors.answers && <FormMessage tone="error">{errors.answers}</FormMessage>}
          {prompts.map((prompt, index) => (
            <FormField key={prompt} id={`continue-answer-${index}`} label={prompt}>
              <Input
                id={`continue-answer-${index}`}
                value={answers[index] ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  setAnswers((prev) => prev.map((answer, i) => (i === index ? value : answer)));
                }}
                disabled={pending}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                autoFocus={index === 0}
                className={inputClass}
              />
            </FormField>
          ))}
          <SubmitButton pending={pending} pendingLabel="Checking…">
            Continue
          </SubmitButton>
        </form>
      </AuthCard>
    );
  }

  if (step === "key") {
    return (
      <AuthCard title="Use your recovery key" description="The key you saved when you set up Vault." footer={back}>
        <form onSubmit={submitKey} className="space-y-4" noValidate>
          <FormField id="continue-recovery-key" label="Recovery key" error={errors.recoveryKey}>
            <Input
              id="continue-recovery-key"
              value={recoveryKey}
              onChange={(event) => {
                setRecoveryKey(event.target.value);
                if (errors.recoveryKey) setErrors({});
              }}
              disabled={pending}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              placeholder="XXXX-XXXX-XXXX-…"
              aria-invalid={Boolean(errors.recoveryKey) || undefined}
              className={cn(inputClass, "font-mono uppercase tabular-nums")}
            />
          </FormField>
          <SubmitButton pending={pending} pendingLabel="Checking…">
            Continue
          </SubmitButton>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Get back into your vault" description="Choose how you want to prove it's you.">
      <div className="space-y-3">
        {message && <FormMessage tone="error">{message}</FormMessage>}
        {lock && (
          <FormMessage tone="info">
            <span className="flex items-start gap-1.5">
              <Timer className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {lockMessage(lock)}
            </span>
          </FormMessage>
        )}
        <Button variant="outline" className="h-auto min-h-11 w-full justify-start gap-3 py-3" disabled={Boolean(lock)} onClick={() => go("answers")}>
          <MessageCircleQuestion aria-hidden />
          Answer your questions
        </Button>
        <Button variant="outline" className="h-auto min-h-11 w-full justify-start gap-3 py-3" disabled={!recoveryEnvelope} onClick={() => go("key")}>
          <KeyRound aria-hidden />
          {recoveryEnvelope ? "Use your recovery key" : "No recovery key set up"}
        </Button>
      </div>
    </AuthCard>
  );
}
