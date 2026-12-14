"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { smsCandidates, smsQuestions, surelySame, type SameAnswer, type SmsLeg } from "@/lib/finance/history";
import { balanceQuestion } from "@/lib/finance/ledger";
import { byId } from "@/lib/selectors";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/money/amount";
import { useShowAmounts } from "@/components/money/use-show-amounts";

type ChoiceProps = { question: string; yes: string; no: string; value: boolean | undefined; missing: boolean; onChange: (value: boolean) => void; children: React.ReactNode };

function Choice({ question, yes, no, value, missing, onChange, children }: ChoiceProps) {
  return (
    <fieldset data-same-payment={value === undefined ? "open" : undefined} className="space-y-3 rounded-lg border p-3">
      <legend className="sr-only">{question}</legend>
      <p className="text-sm">
        {children} {question}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((option) => (
          <Button
            key={String(option)}
            type="button"
            variant={value === option ? "secondary" : "outline"}
            aria-pressed={value === option}
            className={cn("h-11 md:h-9", value === option && "border-primary/40 bg-primary/10 text-primary")}
            onClick={() => onChange(option)}
          >
            {option ? yes : no}
          </Button>
        ))}
      </div>
      {missing && value === undefined && (
        <p role="alert" className="text-xs text-destructive">
          Choose one so it isn&apos;t counted twice
        </p>
      )}
    </fieldset>
  );
}

const NONE: readonly string[] = [];

export function useSamePayment(legs: SmsLeg[], notSame: readonly string[] = NONE) {
  const { transactions = [], bankAccounts } = useVault();
  const [show] = useShowAmounts();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [missing, setMissing] = useState(false);

  const messages = smsQuestions(transactions, legs, {
    ...Object.fromEntries(Object.entries(answers).map(([id, same]) => [id, same ? "same" : "different"])),
    ...Object.fromEntries(notSame.map((id) => [id, "different"])),
  }).filter(({ id }) => !notSame.includes(id));
  const linked = (leg: SmsLeg) => {
    const candidates = smsCandidates(transactions, leg).filter(({ id }) => !notSame.includes(id) && answers[id] !== false);
    return surelySame(candidates, leg) || candidates.some(({ id }) => answers[id] === true);
  };
  const undecided = messages.some(({ id }) => answers[id] === undefined);
  const balances = undecided
    ? []
    : legs.flatMap((leg) => {
        const account = byId(bankAccounts, leg.accountId);
        const fact = account && !linked(leg) ? balanceQuestion(transactions, account, leg.on) : undefined;
        return fact ? [{ ...fact, key: `${leg.accountId}:${fact.at}` }] : [];
      });
  const answered = !undecided && balances.every(({ key }) => answers[key] !== undefined);

  function choose(key: string, value: boolean) {
    setAnswers((current) => ({ ...current, [key]: value }));
    setMissing(false);
  }

  function check(): SameAnswer | null {
    setMissing(!answered);
    if (!answered) {
      document.querySelector<HTMLElement>("[data-same-payment=open] button")?.focus();
      return null;
    }
    const chosen = (same: boolean) => messages.filter(({ id }) => answers[id] === same).map(({ id }) => id);
    const accounts = (included: boolean) => balances.filter(({ key }) => answers[key] === included).map(({ accountId }) => accountId);
    const [included, notIncluded] = [accounts(true), accounts(false)];
    return { sameAs: chosen(true), notSame: [...notSame, ...chosen(false)], ...(included.length ? { included } : {}), ...(notIncluded.length ? { notIncluded } : {}) };
  }

  const fields = (
    <>
      {messages.map((entry) => (
        <Choice
          key={entry.id}
          question="Is this the same payment?"
          yes="Same payment"
          no="Different payment"
          value={answers[entry.id]}
          missing={missing}
          onChange={(value) => choose(entry.id, value)}
        >
          A bank message already shows <Amount value={entry.amount} show={show} className="font-medium" />
          {entry.counterparty && ` ${entry.direction === "credit" ? "from" : "to"} account ending ${entry.counterparty}`} on {formatDateTime(entry.at)} for {entry.title}.
        </Choice>
      ))}
      {balances.map(({ key, balance, at }) => (
        <Choice key={key} question="Does it already include this?" yes="Already included" no="Not included" value={answers[key]} missing={missing} onChange={(value) => choose(key, value)}>
          The balance was <Amount value={balance} show={show} className="font-medium" /> on {formatDateTime(at)}.
        </Choice>
      ))}
    </>
  );

  return { check, fields };
}
