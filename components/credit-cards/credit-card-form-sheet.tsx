"use client";

import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { CreditCard as CardIcon, Gift, ListPlus, ReceiptText } from "lucide-react";
import type { BankId, CardNetwork, CreditCard, CustomField } from "@/lib/types";
import { BANK_TEXT_LIMITS, banks, bankIds } from "@/lib/banks";
import { cardTiers, detectNetwork, formatCardNumber, validateCardBasics, validateCustomFields } from "@/lib/cards";
import type { CardScan } from "@/lib/card-scan/parse";
import { withOutstanding } from "@/lib/balances";
import { newId, nowIso } from "@/lib/format";
import { accountLabel, byId } from "@/lib/selectors";
import { CREDIT_LIMIT_MAX, billingWarning, ordinal, suggestedDueDay } from "@/lib/credit-cards";
import { moneyToInput, parseMoney, validateCardPin, validateCvv, validateDayOfMonth, validateLength, validateMoney, validateNotes } from "@/lib/validation";
import { usePersonalDetails } from "@/lib/personal/context";
import { factsFor } from "@/lib/personal/details";
import { useVault } from "@/lib/vault-store";
import { Accordion } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BankMark } from "@/components/cards/bank-mark";
import { CardBasicsFields, cardExpiryId, cardNumberId, type CardBasicsPatch } from "@/components/cards/card-basics-fields";
import { CardScanner } from "@/components/cards/card-scanner";
import { CardNetworkField, cardNetworkId } from "@/components/cards/card-network-field";
import { CardSecretFields, cardCvvId, cardPinId } from "@/components/cards/card-secret-fields";
import { RevealedForm } from "@/components/cards/revealed-form";
import { focusCustomField, focusField } from "@/components/cards/focus-field";
import { CustomFieldsEditor } from "@/components/common/custom-fields-editor";
import { DetailAccordionSection } from "@/components/common/detail-accordion";
import { FormField, inputClass, triggerClass } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { PersonalSuggestions } from "@/components/personal/personal-suggestions";

type CreditCardFormSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card?: CreditCard;
  onSave: (card: CreditCard) => void;
};

type Draft = Omit<
  CreditCard,
  "id" | "customFields" | "bank" | "network" | "creditLimit" | "outstanding" | "minimumDue" | "statementDay" | "dueDay" | "annualFee" | "cvv" | "pin"
> & {
  bank?: BankId;
  cvv: string;
  pin: string;
  network?: CardNetwork;
  creditLimit: string;
  outstanding: string;
  minimumDue: string;
  annualFee: string;
  statementDay?: number;
  dueDay?: number;
};

const ERROR_ORDER = [
  "bank",
  "nickname",
  "creditLimit",
  "outstanding",
  "number",
  "expiry",
  "cvv",
  "pin",
  "holder",
  "network",
  "tier",
  "statementDay",
  "dueDay",
  "minimumDue",
  "rewards",
  "annualFee",
  "customFields",
  "notes",
] as const;

type ErrorKey = (typeof ERROR_ORDER)[number];
type Errors = Partial<Record<ErrorKey, string>>;

const FORM_ID = "credit-card-form";
const days = Array.from({ length: 31 }, (_, index) => index + 1);
const sectionOf: Partial<Record<ErrorKey, string>> = {
  holder: "card",
  network: "card",
  tier: "card",
  number: "card",
  expiry: "card",
  cvv: "card",
  pin: "card",
  statementDay: "billing",
  dueDay: "billing",
  minimumDue: "billing",
  rewards: "benefits",
  annualFee: "benefits",
  customFields: "more",
  notes: "more",
};

type DayFieldProps = { id: string; label: string; value?: number; error?: string; hint?: string; onChange: (day: number) => void };

function DayField({ id, label, value, error, hint, onChange }: DayFieldProps) {
  return (
    <FormField id={id} label={label} optional error={error} hint={hint}>
      {(control) => (
        <Select value={value === undefined ? "" : String(value)} onValueChange={(day) => onChange(Number(day))}>
          <SelectTrigger {...control} className={triggerClass}>
            <SelectValue placeholder="Choose a day" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {days.map((day) => (
              <SelectItem key={day} value={String(day)}>
                {ordinal(day)} of the month
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}

function initialDraft(card: CreditCard | undefined, holder: string): Draft {
  if (card) {
    return {
      ...card,
      cvv: card.cvv ?? "",
      pin: card.pin ?? "",
      creditLimit: moneyToInput(card.creditLimit || undefined),
      outstanding: moneyToInput(card.outstanding),
      minimumDue: moneyToInput(card.minimumDue),
      annualFee: moneyToInput(card.annualFee),
    };
  }
  return {
    nickname: "",
    bankName: "",
    holder,
    number: "",
    expiry: "",
    cvv: "",
    pin: "",
    tier: "",
    contactless: true,
    autopay: false,
    creditLimit: "",
    outstanding: "",
    minimumDue: "",
    annualFee: "",
  };
}

function validate(draft: Draft, card: CreditCard | undefined, customFields: CustomField[]): Errors {
  const basics = validateCardBasics({ number: draft.number, expiry: draft.expiry }, card, undefined, false);
  const network = draft.network ?? detectNetwork(draft.number);
  const found: Record<ErrorKey, string | null | undefined> = {
    bank: draft.bank ? null : "Choose the issuing bank",
    nickname: validateLength(draft.nickname, 40),
    number: basics.number,
    expiry: basics.expiry,
    cvv: validateCvv(draft.cvv, network),
    pin: validateCardPin(draft.pin),
    creditLimit: validateMoney(draft.creditLimit, { max: CREDIT_LIMIT_MAX }),
    statementDay: validateDayOfMonth(draft.statementDay),
    dueDay: validateDayOfMonth(draft.dueDay),
    holder: validateLength(draft.holder, 120),
    network: network || !draft.number ? null : "Choose the card network",
    tier: validateLength(draft.tier, 40),
    outstanding: validateMoney(draft.outstanding, { max: CREDIT_LIMIT_MAX }),
    minimumDue: validateMoney(draft.minimumDue, { max: CREDIT_LIMIT_MAX }),
    rewards: validateLength(draft.rewards ?? "", 120),
    annualFee: validateMoney(draft.annualFee, { max: 1_000_000 }),
    customFields: validateCustomFields(customFields)?.message,
    notes: validateNotes(draft.notes ?? ""),
  };
  return Object.fromEntries(Object.entries(found).filter(([, message]) => message)) as Errors;
}

function CreditCardForm({ card, onSave }: Pick<CreditCardFormSheetProps, "card" | "onSave">) {
  const id = useId();
  const { profile, bankAccounts } = useVault();
  const details = usePersonalDetails();
  const [draft, setDraft] = useState<Draft>(() => initialDraft(card, profile.name));
  const [customFields, setCustomFields] = useState<CustomField[]>(card?.customFields ?? []);
  const [errors, setErrors] = useState<Errors>({});
  const [sections, setSections] = useState<string[]>([]);
  useUnsavedChanges({ draft, customFields });
  const autopayAccount = byId(bankAccounts, draft.autopayAccountId);

  const fieldIds: Record<ErrorKey, string> = {
    bank: `${id}-bank`,
    nickname: `${id}-nickname`,
    number: cardNumberId(id),
    expiry: cardExpiryId(id),
    cvv: cardCvvId(id),
    pin: cardPinId(id),
    creditLimit: `${id}-limit`,
    statementDay: `${id}-statement`,
    dueDay: `${id}-due`,
    holder: `${id}-holder`,
    network: cardNetworkId(id),
    tier: `${id}-tier`,
    outstanding: `${id}-outstanding`,
    minimumDue: `${id}-minimum`,
    rewards: `${id}-rewards`,
    annualFee: `${id}-fee`,
    customFields: `${id}-custom`,
    notes: `${id}-notes`,
  };

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as ErrorKey];
      return next;
    });
  }

  function applyScan({ number, expiry, holder, bank, tier }: CardScan) {
    if (!number) return;
    setSections((current) => [...new Set([...current, "card"])]);
    update({
      number: formatCardNumber(number),
      network: detectNetwork(number) ?? undefined,
      ...(expiry && { expiry }),
      ...(holder && !draft.holder.trim() && { holder }),
      ...(bank && !draft.bank && { bank, bankName: banks[bank].name }),
      ...(tier && !draft.tier && { tier }),
    });
  }

  const warning = billingWarning({
    creditLimit: parseMoney(draft.creditLimit),
    outstanding: parseMoney(draft.outstanding),
    minimumDue: parseMoney(draft.minimumDue),
  });

  function handleBlur(event: React.FocusEvent<HTMLFormElement>) {
    const key = ERROR_ORDER.find((field) => fieldIds[field] === event.target.id);
    if (!key || !(event.target instanceof HTMLInputElement) || !event.target.value) return;
    const message = validate(draft, card, customFields)[key];
    setErrors((current) => ({ ...current, [key]: message }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(draft, card, customFields);
    const first = ERROR_ORDER.find((key) => found[key]);
    if (first) {
      const open = ERROR_ORDER.flatMap((key) => (found[key] && sectionOf[key] ? [sectionOf[key]] : []));
      flushSync(() => {
        setErrors(found);
        setSections((current) => [...new Set([...current, ...open])]);
      });
      const custom = first === "customFields" ? validateCustomFields(customFields) : null;
      if (custom) focusCustomField(fieldIds.customFields, custom);
      else focusField(fieldIds[first]);
      return;
    }
    const { bank } = draft;
    if (!bank) return;
    const outstanding = parseMoney(draft.outstanding) ?? card?.outstanding ?? 0;
    const bankName = draft.bankName.trim() || banks[bank].name;

    const next: CreditCard = {
      ...card,
      ...draft,
      id: card?.id ?? newId("cc"),
      bank,
      bankName,
      network: draft.network ?? detectNetwork(draft.number) ?? undefined,
      number: draft.number.replace(/\D/g, ""),
      cvv: draft.cvv.trim() || undefined,
      pin: draft.pin.trim() || undefined,
      creditLimit: parseMoney(draft.creditLimit) ?? 0,
      outstanding: card?.outstanding ?? outstanding,
      balanceUpdatedOn: card ? card.balanceUpdatedOn : draft.outstanding ? nowIso() : undefined,
      minimumDue: parseMoney(draft.minimumDue) ?? 0,
      annualFee: parseMoney(draft.annualFee),
      nickname: draft.nickname.trim() || `${bankName} credit card`,
      holder: draft.holder.trim(),
      tier: draft.tier.trim(),
      autopayAccountId: draft.autopay && autopayAccount ? autopayAccount.id : undefined,
      rewards: draft.rewards?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      customFields: customFields
        .map((field) => ({ ...field, label: field.label.trim(), value: field.value.trim() }))
        .filter((field) => field.label),
    };
    onSave(withOutstanding(next, outstanding));
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} onBlur={handleBlur} noValidate className="space-y-5">
      {!card && <CardScanner onScan={applyScan} />}

      <div className="grid gap-4">
        <FormField id={fieldIds.bank} label="Issuing bank" required error={errors.bank}>
          {(control) => (
            <Select value={draft.bank ?? ""} onValueChange={(value) => update({ bank: value as BankId, bankName: value === "other" ? "" : banks[value as BankId].name })}>
              <SelectTrigger {...control} className={triggerClass}>
                <SelectValue placeholder="Choose a bank" />
              </SelectTrigger>
              <SelectContent>
                {bankIds.map((bank) => (
                  <SelectItem key={bank} value={bank}>
                    <BankMark bank={bank} size="sm" className="size-5 rounded text-xs" />
                    {banks[bank].name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>

        {draft.bank === "other" && (
          <FormField id={`${id}-bank-name`} label="Bank name" optional>
            {(control) => (
              <Input
                {...control}
                value={draft.bankName}
                onChange={(event) => update({ bankName: event.target.value })}
                placeholder="e.g. Bank of Baroda"
                maxLength={BANK_TEXT_LIMITS.bankName}
                autoComplete="off"
                className={inputClass}
              />
            )}
          </FormField>
        )}

        <FormField id={fieldIds.nickname} label="Nickname" optional error={errors.nickname} hint="Shown in lists, e.g. Travel card">
          {(control) => (
            <Input
              {...control}
              value={draft.nickname}
              onChange={(event) => update({ nickname: event.target.value })}
              placeholder="Travel card"
              maxLength={60}
              autoComplete="off"
              className={inputClass}
            />
          )}
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={fieldIds.creditLimit} label="Total credit limit" optional error={errors.creditLimit}>
            {(control) => (
              <MoneyInput {...control} value={draft.creditLimit} onValueChange={(creditLimit) => update({ creditLimit })} placeholder="5,00,000" />
            )}
          </FormField>
          <FormField id={fieldIds.outstanding} label="Amount you owe" optional error={errors.outstanding}>
            {(control) => (
              <MoneyInput {...control} value={draft.outstanding} onValueChange={(outstanding) => update({ outstanding })} placeholder="0" />
            )}
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <DayField
            id={fieldIds.statementDay}
            label="Bill day"
            value={draft.statementDay}
            error={errors.statementDay}
            onChange={(statementDay) => update(draft.dueDay === undefined ? { statementDay, dueDay: suggestedDueDay(statementDay) } : { statementDay })}
          />
          <DayField
            id={fieldIds.dueDay}
            label="Payment due day"
            value={draft.dueDay}
            error={errors.dueDay}
            hint="Usually about 20 days after the bill day"
            onChange={(dueDay) => update({ dueDay })}
          />
        </div>
        {warning && (
          <p role="status" className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
            {warning}
          </p>
        )}
      </div>

      <Accordion type="multiple" value={sections} onValueChange={setSections} className="rounded-xl border bg-card px-4">
        <DetailAccordionSection
          value="card"
          title="Card details"
          icon={CardIcon}
          meta={
            errors.number || errors.expiry || errors.cvv || errors.pin || errors.holder || errors.network || errors.tier
              ? "Needs attention"
              : "Number, expiry, CVV, PIN"
          }
        >
          <div className="space-y-4 pt-1">
            <CardBasicsFields
              idPrefix={id}
              number={draft.number}
              expiry={draft.expiry}
              required={false}
              errors={{ number: errors.number, expiry: errors.expiry }}
              onChange={(patch: CardBasicsPatch) => update(patch)}
            />
            <CardSecretFields
              idPrefix={id}
              cvv={draft.cvv}
              pin={draft.pin}
              network={draft.network ?? detectNetwork(draft.number) ?? undefined}
              cvvError={errors.cvv}
              pinError={errors.pin}
              onChange={update}
            />
            <FormField id={fieldIds.holder} label="Cardholder name" optional error={errors.holder}>
              {(control) => (
                <>
                  <Input
                    {...control}
                    value={draft.holder}
                    onChange={(event) => update({ holder: event.target.value })}
                    placeholder="As printed on the card"
                    autoComplete="cc-name"
                    maxLength={140}
                    className={inputClass}
                  />
                  <PersonalSuggestions facts={factsFor(details, "fullName")} value={draft.holder} onPick={(fact) => update({ holder: fact.value })} />
                </>
              )}
            </FormField>
            <CardNetworkField
              idPrefix={id}
              network={draft.network ?? detectNetwork(draft.number) ?? undefined}
              detected={Boolean(detectNetwork(draft.number)) && (draft.network ?? detectNetwork(draft.number)) === detectNetwork(draft.number)}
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
                    placeholder="e.g. Regalia Gold"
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
          </div>
        </DetailAccordionSection>

        <DetailAccordionSection
          value="billing"
          title="Billing"
          icon={ReceiptText}
          meta={errors.minimumDue ? "Needs attention" : draft.autopay ? "Autopay on" : undefined}
        >
          <div className="space-y-4 pt-1">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id={fieldIds.minimumDue} label="Minimum due" optional error={errors.minimumDue}>
                {(control) => (
                  <MoneyInput {...control} value={draft.minimumDue} onValueChange={(minimumDue) => update({ minimumDue })} placeholder="0" />
                )}
              </FormField>
            </div>
            <label htmlFor={`${id}-autopay`} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3">
              <span>
                <span className="block text-sm font-medium">Autopay</span>
                <span className="block text-xs text-muted-foreground">The bill is paid automatically on the due date</span>
              </span>
              <Switch id={`${id}-autopay`} checked={draft.autopay} onCheckedChange={(autopay) => update({ autopay })} />
            </label>
            {draft.autopay && (
              <FormField
                id={`${id}-autopay-account`}
                label="Pay from"
                optional
                hint={
                  bankAccounts.length === 0
                    ? "Add a bank account to link it here"
                    : "The card then shows up on that account's page"
                }
              >
                {(control) => (
                  <Select
                    value={autopayAccount ? autopayAccount.id : ""}
                    onValueChange={(autopayAccountId) => update({ autopayAccountId })}
                    disabled={bankAccounts.length === 0}
                  >
                    <SelectTrigger {...control} className={triggerClass}>
                      <SelectValue placeholder="Choose an account" />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          <BankMark bank={account.bank} size="sm" className="size-5 rounded text-xs" />
                          <span className="font-mono tabular-nums">{accountLabel(account)}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
            )}
          </div>
        </DetailAccordionSection>

        <DetailAccordionSection value="benefits" title="Benefits" icon={Gift}>
          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            <FormField id={fieldIds.rewards} label="Rewards" optional error={errors.rewards}>
              {(control) => (
                <Input
                  {...control}
                  value={draft.rewards ?? ""}
                  onChange={(event) => update({ rewards: event.target.value })}
                  placeholder="5% cashback online"
                  maxLength={160}
                  className={inputClass}
                />
              )}
            </FormField>
            <FormField id={fieldIds.annualFee} label="Annual fee" optional error={errors.annualFee} hint="Enter 0 if it's lifetime free">
              {(control) => <MoneyInput {...control} value={draft.annualFee} onValueChange={(annualFee) => update({ annualFee })} placeholder="0" />}
            </FormField>
          </div>
        </DetailAccordionSection>

        <DetailAccordionSection value="more" title="Custom fields & notes" icon={ListPlus}>
          <div className="space-y-4 pt-1">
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
            <FormField id={fieldIds.notes} label="Notes" optional error={errors.notes}>
              {(control) => (
                <Textarea
                  {...control}
                  value={draft.notes ?? ""}
                  onChange={(event) => update({ notes: event.target.value })}
                  placeholder="Fee waiver targets, which spends go on this card, lounge rules…"
                  className="min-h-24 text-base md:text-sm"
                />
              )}
            </FormField>
          </div>
        </DetailAccordionSection>
      </Accordion>
    </form>
  );
}

export function CreditCardFormSheet({ open, onOpenChange, card, onSave }: CreditCardFormSheetProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={card ? `Edit ${card.nickname}` : "Add credit card"}
      description={card ? "Update the card and its details." : "The bank is enough to start. Add the rest any time."}
      formId={FORM_ID}
      submitLabel={card ? "Save changes" : "Add card"}
    >
      <RevealedForm key={card?.id ?? "new"} collection="creditCards" id={card?.id} label="card" onFailed={() => onOpenChange(false)}>
        {(saved) => <CreditCardForm card={saved} onSave={onSave} />}
      </RevealedForm>
    </FormOverlay>
  );
}
