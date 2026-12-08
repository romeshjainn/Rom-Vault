"use client";

import type { CardNetwork } from "@/lib/types";
import { cardPinField, cvvField, cvvLength } from "@/lib/validation/card";
import { FormField } from "@/components/common/form-field";
import { SecretInput } from "@/components/common/secret-input";

type CardSecretFieldsProps = {
  idPrefix: string;
  cvv: string;
  pin: string;
  network?: CardNetwork;
  cvvError?: string;
  pinError?: string;
  onChange: (patch: { cvv?: string; pin?: string }) => void;
};

const { inputMode: cvvMode, autoComplete: cvvAutoComplete, placeholder: cvvPlaceholder } = cvvField.input;
const { inputMode: pinMode, autoComplete: pinAutoComplete, placeholder: pinPlaceholder } = cardPinField.input;

export function cardCvvId(idPrefix: string) {
  return `${idPrefix}-cvv`;
}

export function cardPinId(idPrefix: string) {
  return `${idPrefix}-pin`;
}

export function CardSecretFields({ idPrefix, cvv, pin, network, cvvError, pinError, onChange }: CardSecretFieldsProps) {
  const length = cvvLength(network) ?? 4;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        id={cardCvvId(idPrefix)}
        label="CVV"
        optional
        error={cvvError}
        hint={network ? `${length} digits${network === "amex" ? ", on the front of the card" : ", on the back of the card"}` : cvvField.hint}
      >
        {(control) => (
          <SecretInput
            {...control}
            inputMode={cvvMode}
            autoComplete={cvvAutoComplete}
            placeholder={cvvPlaceholder}
            label="CVV"
            mono
            value={cvv}
            maxLength={length}
            onChange={(event) => onChange({ cvv: event.target.value.replace(/\D/g, "").slice(0, length) })}
          />
        )}
      </FormField>
      <FormField id={cardPinId(idPrefix)} label="Card PIN" optional error={pinError} hint={cardPinField.hint}>
        {(control) => (
          <SecretInput
            {...control}
            inputMode={pinMode}
            autoComplete={pinAutoComplete}
            placeholder={pinPlaceholder}
            label="PIN"
            mono
            value={pin}
            maxLength={6}
            onChange={(event) => onChange({ pin: event.target.value.replace(/\D/g, "").slice(0, 6) })}
          />
        )}
      </FormField>
    </div>
  );
}
