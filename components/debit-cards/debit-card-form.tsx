"use client";

import { useId, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { BankAccount, CardLimits, CardNetwork, CustomField, DebitCard } from "@/lib/types";
import { cardTiers, debitCardFace, detectNetwork, formatCardNumber, validateCardBasics, validateCustomFields, type CardBasicsErrors } from "@/lib/cards";
import type { CardScan } from "@/lib/card-scan/parse";
import { newId } from "@/lib/format";
import { accountLabel, byId } from "@/lib/selectors";
import { validateCardPin, validateCvv, validateLength } from "@/lib/validation";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SlidersHorizontal } from "lucide-react";
import { Accordion } from "@/components/ui/accordion";
import { DetailAccordionSection } from "@/components/common/detail-accordion";
import { FormField, inputClass, triggerClass } from "@/components/common/form-field";
import { CustomFieldsEditor } from "@/components/common/custom-fields-editor";
import { useUnsavedChanges } from "@/components/common/form-overlay";
import { BankMark } from "@/components/cards/bank-mark";
import { PaymentCard } from "@/components/cards/payment-card";
import { CardBasicsFields, cardExpiryId, cardNumberId, type CardBasicsPatch } from "@/components/cards/card-basics-fields";
import { CardScanner } from "@/components/cards/card-scanner";
import { CardNetworkField, cardNetworkId } from "@/components/cards/card-network-field";
import { CardSecretFields, cardCvvId, cardPinId } from "@/components/cards/card-secret-fields";
import { CardControlsFields } from "@/components/cards/card-controls-fields";
import { CARD_LIMIT_MAX, cardLimitId, useCardLimits } from "@/components/cards/use-card-limits";
import { focusCustomField, focusField } from "@/components/cards/focus-field";

export const DEBIT_CARD_FORM_ID = "debit-card-form";

export const DEBIT_LIMIT_MAX = CARD_LIMIT_MAX;

type DebitCardFormProps = {
  card?: DebitCard;
  accounts: BankAccount[];
  defaultAccountId?: string;
  onSave: (card: DebitCard) => void;
};

type Draft = Omit<DebitCard, "id" | "accountId" | "network" | "customFields" | "cvv" | "pin" | keyof CardLimits> & {
  accountId?: string;
  cvv: string;
  pin: string;
  network?: CardNetwork;
};

type ErrorKey = "accountId" | "number" | "expiry" | "nickname" | "cvv" | "pin" | "network" | "tier" | "customFields";
type Errors = Partial<Record<ErrorKey, string>>;

const MORE_KEYS: ErrorKey[] = ["cvv", "pin", "network", "tier", "customFields"];

export function DebitCardForm({ card, accounts, defaultAccountId, onSave }: DebitCardFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [more, setMore] = useState<string[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>(card?.customFields ?? []);
  const [draft, setDraft] = useState<Draft>(() => ({
    nickname: "",
    number: "",
    expiry: "",
    tier: "",
    contactless: false,
    ...card,
    cvv: card?.cvv ?? "",
    pin: card?.pin ?? "",
    accountId: card?.accountId ?? (byId(accounts, defaultAccountId)?.id ?? (accounts.length === 1 ? accounts[0].id : undefined)),
  }));

  const cardLimits = useCardLimits(card);
  useUnsavedChanges({ draft, customFields, limits: cardLimits.limits });

  const fieldIds: Record<ErrorKey, string> = {
    accountId: `${id}-account`,
    number: cardNumberId(id),
    expiry: cardExpiryId(id),
    nickname: `${id}-nickname`,
    cvv: cardCvvId(id),
    pin: cardPinId(id),
    network: cardNetworkId(id),
    tier: `${id}-tier`,
    customFields: `${id}-custom`,
  };

  const account = byId(accounts, draft.accountId);
  const missingAccount = Boolean(card && !account);
  const face = {
    ...debitCardFace({ ...draft, id: "", accountId: draft.accountId ?? "", network: draft.network ?? "visa", customFields }, account),
    network: draft.network,
  };

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as ErrorKey[]) delete next[key];
      return next;
    });
  }

  function handleBasicsChange(patch: CardBasicsPatch) {
    update(patch);
    const unidentified = patch.number !== undefined && patch.number.replace(/\D/g, "").length >= 16 && !detectNetwork(patch.number) && !draft.network;
    if (unidentified) setMore((current) => (current.includes("more") ? current : [...current, "more"]));
  }

  function applyScan({ number, expiry, tier }: CardScan) {
    if (!number) return;
    update({
      number: formatCardNumber(number),
      network: detectNetwork(number) ?? undefined,
      ...(expiry && { expiry }),
      ...(tier && !draft.tier && { tier }),
    });
  }

  function validate(): Errors {
    const basics: CardBasicsErrors = validateCardBasics(draft, card);
    const custom = validateCustomFields(customFields);
    const found: Record<ErrorKey, string | null | undefined> = {
      accountId: account ? null : missingAccount ? "The linked account was deleted. Choose another account" : "Choose the account this card draws from",
      number: basics.number,
      expiry: basics.expiry,
      nickname: validateLength(draft.nickname, 40),
      cvv: validateCvv(draft.cvv, draft.network),
      pin: validateCardPin(draft.pin),
      network: draft.network ? null : "Choose the card network",
      tier: validateLength(draft.tier, 40),
      customFields: custom?.message,
    };
    return Object.fromEntries(Object.entries(found).filter(([, message]) => message)) as Errors;
  }

  function handleBlur(event: React.FocusEvent<HTMLFormElement>) {
    const key = (Object.keys(fieldIds) as ErrorKey[]).find((field) => fieldIds[field] === event.target.id);
    if (!key || !(event.target instanceof HTMLInputElement) || !event.target.value) return;
    const message = validate()[key];
    setErrors((current) => ({ ...current, [key]: message }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validate();
    const keys = (Object.keys(fieldIds) as ErrorKey[]).filter((key) => next[key]);
    const firstLimit = cardLimits.validateAll();
    if (keys.length > 0 || firstLimit) {
      const first = keys[0];
      flushSync(() => {
        setErrors(next);
        if (firstLimit || keys.some((key) => MORE_KEYS.includes(key))) setMore((current) => (current.includes("more") ? current : [...current, "more"]));
      });
      const custom = first === "customFields" ? validateCustomFields(customFields) : null;
      if (custom) focusCustomField(fieldIds.customFields, custom);
      else focusField(first ? fieldIds[first] : cardLimitId(id, firstLimit!));
      return;
    }
    const { accountId, network } = draft;
    if (!accountId || !network) return;
    onSave({
      ...card,
      ...draft,
      accountId,
      network,
      id: card?.id ?? newId("card"),
      number: draft.number.replace(/\D/g, ""),
      nickname: draft.nickname.trim(),
      cvv: draft.cvv.trim() || undefined,
      pin: draft.pin.trim() || undefined,
      tier: draft.tier.trim(),
      ...cardLimits.parsed(),
      customFields: customFields
        .map((field) => ({ ...field, label: field.label.trim(), value: field.value.trim() }))
        .filter((field) => field.label),
    });
  }

  return (
    <form id={DEBIT_CARD_FORM_ID} onSubmit={handleSubmit} onBlur={handleBlur} noValidate className="space-y-5">
      <PaymentCard card={face} revealed={!card} className="mx-auto max-w-sm" role="img" aria-label="Card preview" />

      {!card && <CardScanner onScan={applyScan} />}

      <FormField id={fieldIds.accountId} label="Linked account" required error={errors.accountId}>
        {(control) =>
          accounts.length > 0 ? (
            <Select value={account ? draft.accountId : ""} onValueChange={(accountId) => update({ accountId })}>
              <SelectTrigger {...control} className={triggerClass}>
                <SelectValue placeholder="Choose an account" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    <BankMark bank={item.bank} size="sm" className="size-5 rounded text-[0.625rem]" />
                    <span className="font-mono tabular-nums">{accountLabel(item)}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
              Every debit card belongs to a bank account.{" "}
              <Link href="/bank-accounts?new=1" className="font-medium text-foreground underline underline-offset-4">
                Add a bank account
              </Link>{" "}
              first.
            </p>
          )
        }
      </FormField>

      <CardBasicsFields idPrefix={id} number={draft.number} expiry={draft.expiry} errors={errors} onChange={handleBasicsChange}>
        <FormField id={fieldIds.nickname} label="Nickname" optional error={errors.nickname}>
          {(control) => (
            <Input
              {...control}
              value={draft.nickname}
              onChange={(event) => update({ nickname: event.target.value })}
              placeholder="Everyday card"
              maxLength={60}
              className={inputClass}
            />
          )}
        </FormField>
      </CardBasicsFields>

      <Accordion type="multiple" value={more} onValueChange={setMore} className="rounded-xl border bg-card px-4">
        <DetailAccordionSection value="more" title="More details" icon={SlidersHorizontal} meta="CVV, PIN, network, controls, limits">
          <div className="space-y-5 pt-1">
            <CardSecretFields
              idPrefix={id}
              cvv={draft.cvv}
              pin={draft.pin}
              network={draft.network}
              cvvError={errors.cvv}
              pinError={errors.pin}
              onChange={update}
            />

            <CardNetworkField
              idPrefix={id}
              network={draft.network}
              detected={Boolean(draft.network) && draft.network === detectNetwork(draft.number)}
              networkError={errors.network}
              onChange={(network) => update({ network })}
            />

            <FormField id={fieldIds.tier} label="Card type" optional error={errors.tier}>
              {(control) => (
                <>
                  <Input
                    {...control}
                    value={draft.tier}
                    onChange={(event) => update({ tier: event.target.value })}
                    placeholder="e.g. Platinum"
                    list={`${id}-tiers`}
                    maxLength={60}
                    className={inputClass}
                  />
                  <datalist id={`${id}-tiers`}>
                    {cardTiers.map((tier) => (
                      <option key={tier} value={tier} />
                    ))}
                  </datalist>
                </>
              )}
            </FormField>

            <CardControlsFields
              idPrefix={id}
              contactless={draft.contactless}
              controls={draft.controls}
              limits={cardLimits.limits}
              errors={cardLimits.errors}
              onContactlessChange={(contactless) => update({ contactless })}
              onControlsChange={(controls) => update({ controls })}
              onLimitChange={cardLimits.set}
              onLimitBlur={cardLimits.blur}
            />

            <div id={fieldIds.customFields} className="space-y-1.5">
              <CustomFieldsEditor
                fields={customFields}
                onChange={(fields) => {
                  setCustomFields(fields);
                  setErrors((current) => ({ ...current, customFields: undefined }));
                }}
                invalid={Boolean(errors.customFields)}
                errorId="custom-fields-error"
              />
              {errors.customFields && (
                <p id="custom-fields-error" role="alert" className="text-xs text-destructive">
                  {errors.customFields}
                </p>
              )}
            </div>
          </div>
        </DetailAccordionSection>
      </Accordion>
    </form>
  );
}
