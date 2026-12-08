"use client";

import { useId, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { BankAccount, CardNetwork, CustomField, DebitCard } from "@/lib/types";
import { cardTiers, debitCardFace, detectNetwork, formatCardNumber, validateCardBasics, validateCustomFields, type CardBasicsErrors } from "@/lib/cards";
import type { CardScan } from "@/lib/card-scan/parse";
import { newId } from "@/lib/format";
import { accountLabel, byId } from "@/lib/selectors";
import { moneyToInput, parseMoney, validateCardPin, validateCvv, validateLength, validateMoney } from "@/lib/validation";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SlidersHorizontal } from "lucide-react";
import { Accordion } from "@/components/ui/accordion";
import { DetailAccordionSection } from "@/components/common/detail-accordion";
import { FormField, inputClass, triggerClass } from "@/components/common/form-field";
import { CustomFieldsEditor } from "@/components/common/custom-fields-editor";
import { MoneyInput } from "@/components/common/money-input";
import { useUnsavedChanges } from "@/components/common/form-overlay";
import { BankMark } from "@/components/cards/bank-mark";
import { PaymentCard } from "@/components/cards/payment-card";
import { CardBasicsFields, cardExpiryId, cardNumberId, type CardBasicsPatch } from "@/components/cards/card-basics-fields";
import { CardScanner } from "@/components/cards/card-scanner";
import { CardNetworkField, cardNetworkId } from "@/components/cards/card-network-field";
import { CardSecretFields, cardCvvId, cardPinId } from "@/components/cards/card-secret-fields";
import { focusCustomField, focusField } from "@/components/cards/focus-field";

export const DEBIT_CARD_FORM_ID = "debit-card-form";

export const DEBIT_LIMIT_MAX = 10_000_000;

type DebitCardFormProps = {
  card?: DebitCard;
  accounts: BankAccount[];
  defaultAccountId?: string;
  onSave: (card: DebitCard) => void;
};

type Draft = Omit<DebitCard, "id" | "accountId" | "network" | "customFields" | "atmLimit" | "posLimit" | "cvv" | "pin"> & {
  accountId?: string;
  cvv: string;
  pin: string;
  network?: CardNetwork;
  atmLimit: string;
  posLimit: string;
};

type ErrorKey = "accountId" | "number" | "expiry" | "nickname" | "cvv" | "pin" | "network" | "tier" | "atmLimit" | "posLimit" | "customFields";
type Errors = Partial<Record<ErrorKey, string>>;

const MORE_KEYS: ErrorKey[] = ["cvv", "pin", "network", "tier", "atmLimit", "posLimit", "customFields"];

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
    atmLimit: moneyToInput(card?.atmLimit),
    posLimit: moneyToInput(card?.posLimit),
    accountId: card?.accountId ?? (byId(accounts, defaultAccountId)?.id ?? (accounts.length === 1 ? accounts[0].id : undefined)),
  }));

  useUnsavedChanges({ draft, customFields });

  const fieldIds: Record<ErrorKey, string> = {
    accountId: `${id}-account`,
    number: cardNumberId(id),
    expiry: cardExpiryId(id),
    nickname: `${id}-nickname`,
    cvv: cardCvvId(id),
    pin: cardPinId(id),
    network: cardNetworkId(id),
    tier: `${id}-tier`,
    atmLimit: `${id}-atm`,
    posLimit: `${id}-pos`,
    customFields: `${id}-custom`,
  };

  const account = byId(accounts, draft.accountId);
  const missingAccount = Boolean(card && !account);
  const face = {
    ...debitCardFace({ ...draft, id: "", accountId: draft.accountId ?? "", network: draft.network ?? "visa", customFields, atmLimit: undefined, posLimit: undefined }, account),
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
    const limit = (value: string) =>
      validateMoney(value, { max: DEBIT_LIMIT_MAX }) ?? (parseMoney(value) === 0 ? "Leave it empty if there's no limit" : null);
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
      atmLimit: limit(draft.atmLimit),
      posLimit: limit(draft.posLimit),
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
    if (keys.length > 0) {
      const first = keys[0];
      flushSync(() => {
        setErrors(next);
        if (keys.some((key) => MORE_KEYS.includes(key))) setMore((current) => (current.includes("more") ? current : [...current, "more"]));
      });
      const custom = first === "customFields" ? validateCustomFields(customFields) : null;
      if (custom) focusCustomField(fieldIds.customFields, custom);
      else focusField(fieldIds[first]);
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
      atmLimit: parseMoney(draft.atmLimit),
      posLimit: parseMoney(draft.posLimit),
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
        <DetailAccordionSection value="more" title="More details" icon={SlidersHorizontal} meta="CVV, PIN, network, limits">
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

            <label htmlFor={`${id}-contactless`} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3">
              <span>
                <span className="block text-sm font-medium">Contactless</span>
                <span className="block text-xs text-muted-foreground">Tap to pay is enabled on this card</span>
              </span>
              <Switch id={`${id}-contactless`} checked={draft.contactless} onCheckedChange={(contactless) => update({ contactless })} />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id={fieldIds.atmLimit} label="ATM limit / day" optional error={errors.atmLimit} hint="As set in your bank app">
                {(control) => (
                  <MoneyInput {...control} value={draft.atmLimit} onValueChange={(atmLimit) => update({ atmLimit })} placeholder="50,000" />
                )}
              </FormField>
              <FormField id={fieldIds.posLimit} label="Shopping limit / day" optional error={errors.posLimit} hint="Card swipes and online">
                {(control) => (
                  <MoneyInput {...control} value={draft.posLimit} onValueChange={(posLimit) => update({ posLimit })} placeholder="2,00,000" />
                )}
              </FormField>
            </div>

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
