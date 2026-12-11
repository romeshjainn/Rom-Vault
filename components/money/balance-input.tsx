"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { sameAmount } from "@/lib/balances";
import {
  formatMoney,
  moneyToInput,
  parseMoney,
  validateMoney,
} from "@/lib/validation";
import { MoneyInput } from "@/components/common/money-input";
import type { BalanceEdit } from "@/lib/transactions/balance";

type BalanceInputProps = {
  id: string;
  label: string;
  value: number | undefined;
  max?: number;
  show: boolean;
  onCommit: (amount: number, edit: BalanceEdit) => void;
  onEnter?: (input: HTMLInputElement) => void;
  onClose?: () => void;
  autoFocus?: boolean;
  spend?: "subtract" | "add";
  className?: string;
} & Pick<React.ComponentProps<"input">, "enterKeyHint" | "aria-describedby">;

type Mode = "set" | "spent" | "paid";

const inputOf = (value: number | undefined) => (value !== undefined && value < 0 ? "" : moneyToInput(value));

function resolveAmount(
  draft: string,
  value: number | undefined,
  max: number | undefined,
  mode: Mode,
  spend: "subtract" | "add" | undefined,
): { error: string | null; amount?: number; edit?: BalanceEdit } {
  const error = validateMoney(draft, {
    max: mode === "set" ? max : undefined,
  });
  if (error) return { error };
  const typed = parseMoney(draft);
  if (typed === undefined) return { error: null };
  if (mode === "set" || !spend)
    return {
      error: null,
      amount: sameAmount(typed, value) ? undefined : typed,
      edit: { source: "manual", mode: "set" },
    };
  if (typed === 0) return { error: null };
  const delta = mode === "paid" || spend === "subtract" ? -typed : typed;
  const next = Math.round(((value ?? 0) + delta) * 100) / 100;
  if (next < 0 && spend !== "add") return { error: "That's more than the balance" };
  if (max !== undefined && Math.abs(next) > max)
    return { error: `Amount can't be more than ${formatMoney(max)}` };
  return { error: null, amount: next, edit: { source: "manual", mode, delta } };
}

export function BalanceInput({
  id,
  label,
  value,
  max,
  show,
  onCommit,
  onEnter,
  onClose,
  autoFocus = false,
  spend,
  enterKeyHint = "done",
  className,
  "aria-describedby": describedBy,
}: BalanceInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const pending = useRef<string | null>(null);
  const cancelled = useRef(false);
  const [mode, setMode] = useState<Mode>("set");
  const latest = useRef({ value, max, onCommit, mode, spend });
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    latest.current = { value, max, onCommit, mode, spend };
  });

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    function flush() {
      if (pending.current === null) return;
      const { value, max, mode, spend } = latest.current;
      const { amount, edit } = resolveAmount(
        pending.current,
        value,
        max,
        mode,
        spend,
      );
      if (amount !== undefined && edit) latest.current.onCommit(amount, edit);
    }
    function flushWhenHidden() {
      if (document.visibilityState === "hidden") flush();
    }
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", flushWhenHidden);
      flush();
    };
  }, []);

  function change(next: string | null) {
    pending.current = next;
    setDraft(next);
    setError(null);
  }

  function handleFocus() {
    if (pending.current === null)
      change(mode === "set" ? inputOf(value) : "");
    requestAnimationFrame(() => {
      if (document.activeElement === input.current) input.current?.select();
    });
  }

  function handleBlur(event: React.FocusEvent) {
    if (
      event.relatedTarget instanceof Node &&
      wrapper.current?.contains(event.relatedTarget)
    )
      return;
    const typed = cancelled.current ? null : pending.current;
    cancelled.current = false;
    const result =
      typed === null
        ? { error: null, amount: undefined }
        : resolveAmount(typed, value, max, mode, spend);
    if (result.error) {
      setError(result.error);
      return;
    }
    change(null);
    setMode("set");
    if (result.amount !== undefined && result.edit) onCommit(result.amount, result.edit);
    onClose?.();
  }

  function toggleMode(target: Exclude<Mode, "set">) {
    const next = mode === target ? "set" : target;
    setMode(next);
    change(next === "set" ? inputOf(value) : "");
    input.current?.focus();
  }

  const modeButtonClass = (active: boolean) =>
    cn(
      "relative flex size-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground outline-none transition-colors duration-150 after:absolute after:-inset-1 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
      active && "border-primary bg-accent text-foreground",
    );

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (onEnter) onEnter(event.currentTarget);
      else event.currentTarget.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelled.current = true;
      event.currentTarget.blur();
    }
  }

  return (
    <div ref={wrapper} className={cn("min-w-0", className)}>
      <div className="flex items-center gap-1">
        {spend && (
          <button
            type="button"
            aria-pressed={mode === "spent"}
            aria-label={`${label}: enter amount spent`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => toggleMode("spent")}
            onBlur={handleBlur}
            className={modeButtonClass(mode === "spent")}
          >
            {spend === "add" ? (
              <Plus className="size-4" aria-hidden />
            ) : (
              <Minus className="size-4" aria-hidden />
            )}
          </button>
        )}
        {spend === "add" && (
          <button
            type="button"
            aria-pressed={mode === "paid"}
            aria-label={`${label}: enter amount paid`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => toggleMode("paid")}
            onBlur={handleBlur}
            className={modeButtonClass(mode === "paid")}
          >
            <Minus className="size-4" aria-hidden />
          </button>
        )}
        <MoneyInput
          ref={input}
          id={id}
          data-balance-input=""
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error && `${id}-error`, describedBy].filter(Boolean).join(" ") ||
            undefined
          }
          enterKeyHint={enterKeyHint}
          placeholder={
            mode === "spent"
              ? "Amount spent"
              : mode === "paid"
                ? "Amount paid"
                : !show && value !== undefined
                  ? "••••••"
                  : value !== undefined && value < 0
                    ? `${formatMoney(-value)} surplus`
                    : "0"
          }
          value={draft ?? (mode === "set" && show ? inputOf(value) : "")}
          onValueChange={change}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 text-right"
        />
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-right text-xs text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
