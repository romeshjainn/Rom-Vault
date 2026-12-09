import { useState } from "react";
import type { CardLimits } from "@/lib/types";
import { moneyToInput, parseMoney, validateMoney } from "@/lib/validation";

export const CARD_LIMIT_MAX = 10_000_000;

export const CARD_LIMIT_KEYS = ["onlineLimit", "posLimit", "atmLimit", "contactlessLimit", "internationalLimit", "upiLimit"] as const satisfies readonly (keyof CardLimits)[];

export type CardLimitKey = (typeof CARD_LIMIT_KEYS)[number];
export type CardLimitDrafts = Record<CardLimitKey, string>;
export type CardLimitErrors = Partial<Record<CardLimitKey, string>>;

export const cardLimitId = (idPrefix: string, key: CardLimitKey) => `${idPrefix}-limit-${key}`;

function limitError(value: string) {
  return validateMoney(value, { max: CARD_LIMIT_MAX }) ?? (parseMoney(value) === 0 ? "Leave it empty if there's no limit" : null);
}

export function useCardLimits(card?: CardLimits) {
  const [limits, setLimits] = useState<CardLimitDrafts>(() => Object.fromEntries(CARD_LIMIT_KEYS.map((key) => [key, moneyToInput(card?.[key])])) as CardLimitDrafts);
  const [errors, setErrors] = useState<CardLimitErrors>({});

  function set(key: CardLimitKey, value: string) {
    setLimits((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function blur(key: CardLimitKey) {
    if (!limits[key]) return;
    setErrors((current) => ({ ...current, [key]: limitError(limits[key]) ?? undefined }));
  }

  function validateAll() {
    const found: CardLimitErrors = {};
    for (const key of CARD_LIMIT_KEYS) found[key] = limitError(limits[key]) ?? undefined;
    setErrors(found);
    return CARD_LIMIT_KEYS.find((key) => found[key]);
  }

  function parsed(): CardLimits {
    return Object.fromEntries(CARD_LIMIT_KEYS.map((key) => [key, parseMoney(limits[key])])) as CardLimits;
  }

  return { limits, errors, set, blur, validateAll, parsed };
}
