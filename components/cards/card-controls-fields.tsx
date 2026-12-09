"use client";

import type { CardControls } from "@/lib/types";
import { Switch } from "@/components/ui/switch";
import { FormField } from "@/components/common/form-field";
import { MoneyInput } from "@/components/common/money-input";
import { cardLimitId, type CardLimitDrafts, type CardLimitErrors, type CardLimitKey } from "@/components/cards/use-card-limits";

type ControlKey = keyof CardControls | "contactless";

export const CARD_CONTROL_ROWS: { key: ControlKey; title: string; hint: string; limit?: CardLimitKey; limitLabel?: string }[] = [
  { key: "online", title: "Online transactions", hint: "Websites and apps", limit: "onlineLimit", limitLabel: "Online limit" },
  { key: "pos", title: "POS transactions", hint: "Card swipes and taps at shops", limit: "posLimit", limitLabel: "POS limit" },
  { key: "atm", title: "ATM withdrawals", hint: "Cash from ATMs", limit: "atmLimit", limitLabel: "ATM limit" },
  { key: "contactless", title: "Contactless payments", hint: "Tap to pay", limit: "contactlessLimit", limitLabel: "Contactless limit" },
  { key: "onlineCash", title: "Online cash transactions", hint: "Wallet loads and cash-like online spends" },
  { key: "international", title: "International transactions", hint: "Spends outside India", limit: "internationalLimit", limitLabel: "International limit" },
];

type CardControlsFieldsProps = {
  idPrefix: string;
  contactless: boolean;
  controls?: CardControls;
  limits: CardLimitDrafts;
  errors: CardLimitErrors;
  onContactlessChange: (value: boolean) => void;
  onControlsChange: (controls: CardControls) => void;
  onLimitChange: (key: CardLimitKey, value: string) => void;
  onLimitBlur: (key: CardLimitKey) => void;
};

export function CardControlsFields({
  idPrefix,
  contactless,
  controls,
  limits,
  errors,
  onContactlessChange,
  onControlsChange,
  onLimitChange,
  onLimitBlur,
}: CardControlsFieldsProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Card controls and limits</p>
      {CARD_CONTROL_ROWS.map(({ key, title, hint, limit, limitLabel }) => {
        const checked = key === "contactless" ? contactless : Boolean(controls?.[key]);
        const switchId = `${idPrefix}-control-${key}`;
        return (
          <div key={key} className="rounded-lg border px-3">
            <label htmlFor={switchId} className="flex min-h-12 items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
              <Switch
                id={switchId}
                checked={checked}
                onCheckedChange={(value) => (key === "contactless" ? onContactlessChange(value) : onControlsChange({ ...controls, [key]: value }))}
              />
            </label>
            {limit && (
              <FormField id={cardLimitId(idPrefix, limit)} label={limitLabel ?? "Limit"} optional error={errors[limit]} className="pb-3">
                {(control) => (
                  <MoneyInput {...control} value={limits[limit]} onValueChange={(value) => onLimitChange(limit, value)} onBlur={() => onLimitBlur(limit)} placeholder="50,000" />
                )}
              </FormField>
            )}
          </div>
        );
      })}
      <FormField id={cardLimitId(idPrefix, "upiLimit")} label="UPI transaction limit" optional error={errors.upiLimit} hint="As set in your bank or UPI app">
        {(control) => (
          <MoneyInput
            {...control}
            value={limits.upiLimit}
            onValueChange={(value) => onLimitChange("upiLimit", value)}
            onBlur={() => onLimitBlur("upiLimit")}
            placeholder="1,00,000"
          />
        )}
      </FormField>
    </div>
  );
}
