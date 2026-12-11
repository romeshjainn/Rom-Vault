"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { saveRemoteRecovery, prepareRemoteRecovery } from "@/app/(app)/settings/recovery-actions";
import { getLoginParams } from "@/app/(auth)/actions";
import { deriveLoginVerifier } from "@/lib/auth/login-verifier";
import { defaultKdfParams } from "@/lib/crypto/kdf";
import { isVaultSessionError, vaultSessionMessage } from "@/lib/vault/errors";
import { MASTER_PASSWORD_MAX_LENGTH } from "@/lib/vault/policy";
import { useVaultSession } from "@/lib/vault/session-provider";
import { ANSWER_COUNT, answerVerifier, deriveAnswerSecret, normalizeAnswer, vaultProof, wrapUnderAnswers } from "@/lib/recovery/remote-crypto";
import { Input } from "@/components/ui/input";
import { FormField, inputClass } from "@/components/common/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { SettingsOverlay } from "@/components/settings/settings-overlay";

const FORM_ID = "remote-recovery-form";
const DATE_RE = /^(\d{2})(\d{2})(\d{4})$/;

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void };

type Errors = Partial<Record<string, string>>;

function dateIssue(value: string): string | undefined {
  const match = DATE_RE.exec(value);
  if (!match) return "Enter 8 digits: DDMMYYYY.";
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = year >= 1900 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && date.getTime() < Date.now();
  return real ? undefined : "That isn't a real date.";
}

function validate(password: string, birthdate: string, prompts: string[], answers: string[]): Errors {
  const errors: Errors = {};
  if (!password) errors.password = "Enter your master password.";
  const issue = dateIssue(birthdate);
  if (issue) errors.birthdate = issue;
  prompts.forEach((prompt, index) => {
    if (prompt.trim().length < 3) errors[`prompt-${index}`] = "Write a question.";
    else if (prompts.findIndex((other) => other.trim().toLowerCase() === prompt.trim().toLowerCase()) !== index) {
      errors[`prompt-${index}`] = "Use a different question.";
    }
  });
  answers.forEach((answer, index) => {
    if (normalizeAnswer(answer).length < 2) errors[`answer-${index}`] = "Write an answer.";
  });
  return errors;
}

function RemoteRecoveryOverlay({ onOpenChange, onSaved }: Omit<DialogProps, "open">) {
  const { userId, confirmVaultKey } = useVaultSession();
  const [password, setPassword] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [prompts, setPrompts] = useState<string[]>(() => Array.from({ length: ANSWER_COUNT }, () => ""));
  const [answers, setAnswers] = useState<string[]>(() => Array.from({ length: ANSWER_COUNT }, () => ""));
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function clear(key: string) {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !userId) return;
    const next = validate(password, birthdate, prompts, answers);
    setErrors(next);
    setMessage(null);
    if (Object.values(next).some(Boolean)) return;
    setPending(true);
    try {
      const vaultKey = await confirmVaultKey(password);
      const params = await getLoginParams();
      if (params.mode !== "derived") {
        setMessage("Sign out and sign in again with your master password, then try again.");
        return;
      }
      const loginSecret = await deriveLoginVerifier(password, params.kdf);
      const kdf = defaultKdfParams();
      const prepared = await prepareRemoteRecovery(kdf.salt);
      if (!prepared) {
        setMessage("Remote recovery isn't available right now. Try again in a moment.");
        return;
      }
      const secret = await deriveAnswerSecret(answers, kdf);
      try {
        const result = await saveRemoteRecovery({
          birthdate,
          prompts: prompts.map((prompt) => prompt.trim()),
          answersKdf: JSON.stringify(kdf),
          answersVerifier: await answerVerifier(secret),
          answersWrapped: await wrapUnderAnswers(vaultKey, secret, prepared.share, userId),
          vaultProof: await vaultProof(vaultKey),
          loginSecret,
        });
        if (result.status === "error") {
          setMessage(result.message);
          return;
        }
      } finally {
        secret.fill(0);
      }
      setPassword("");
      setAnswers(Array.from({ length: ANSWER_COUNT }, () => ""));
      onSaved();
    } catch (error) {
      if (isVaultSessionError(error) && error.code === "wrong_password") {
        setErrors({ password: vaultSessionMessage(error) });
        setPassword("");
      } else {
        setMessage(vaultSessionMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <SettingsOverlay
      open
      onOpenChange={onOpenChange}
      title="Set up remote recovery"
      description="Reset a forgotten master password from any browser by answering questions only you know."
      action={{ formId: FORM_ID, label: "Save", pendingLabel: "Saving…", pending }}
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="space-y-4" noValidate>
        {message && <FormMessage tone="error">{message}</FormMessage>}
        <FormField id="remote-master-password" label="Master password" error={errors.password} required>
          <PasswordInput
            id="remote-master-password"
            name="master-password"
            autoComplete="off"
            maxLength={MASTER_PASSWORD_MAX_LENGTH}
            disabled={pending}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clear("password");
            }}
            error={errors.password}
            className="font-mono"
          />
        </FormField>
        <FormField id="remote-birthdate" label="Your date of birth" hint="DDMMYYYY, for example 15031998." error={errors.birthdate} required>
          <Input
            id="remote-birthdate"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            disabled={pending}
            value={birthdate}
            onChange={(event) => {
              setBirthdate(event.target.value.replace(/\D/g, ""));
              clear("birthdate");
            }}
            onBlur={() => birthdate && setErrors((prev) => ({ ...prev, birthdate: dateIssue(birthdate) }))}
            aria-invalid={Boolean(errors.birthdate) || undefined}
            className={cn(inputClass, "font-mono tabular-nums")}
          />
        </FormField>
        {prompts.map((prompt, index) => (
          <div key={index} className="space-y-3 rounded-xl border p-3">
            <FormField id={`remote-prompt-${index}`} label={`Question ${index + 1}`} error={errors[`prompt-${index}`]} required>
              <Input
                id={`remote-prompt-${index}`}
                autoComplete="off"
                maxLength={120}
                disabled={pending}
                value={prompt}
                onChange={(event) => {
                  const value = event.target.value;
                  setPrompts((prev) => prev.map((item, i) => (i === index ? value : item)));
                  clear(`prompt-${index}`);
                }}
                aria-invalid={Boolean(errors[`prompt-${index}`]) || undefined}
                className={inputClass}
              />
            </FormField>
            <FormField id={`remote-answer-${index}`} label="Answer" hint="Case, spaces and punctuation don't matter." error={errors[`answer-${index}`]} required>
              <PasswordInput
                id={`remote-answer-${index}`}
                autoComplete="off"
                maxLength={200}
                disabled={pending}
                value={answers[index] ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  setAnswers((prev) => prev.map((item, i) => (i === index ? value : item)));
                  clear(`answer-${index}`);
                }}
                error={errors[`answer-${index}`]}
              />
            </FormField>
          </div>
        ))}
        <p className="rounded-lg border bg-subtle px-3 py-2.5 text-xs/5 text-muted-foreground">
          Answers are scrambled on this device and never stored. Pick answers that aren&apos;t written down anywhere, like a
          private nickname. Three wrong tries lock recovery for a day.
        </p>
      </form>
    </SettingsOverlay>
  );
}

export function RemoteRecoveryDialog({ open, onOpenChange, onSaved }: DialogProps) {
  return open ? <RemoteRecoveryOverlay onOpenChange={onOpenChange} onSaved={onSaved} /> : null;
}
