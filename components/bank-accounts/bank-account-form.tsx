"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import type { BankAccount, BankAccountType, BankId, Contact, CustomField } from "@/lib/types";
import {
  BANK_DRAFT_ORDER,
  BANK_TEXT_LIMITS,
  bankFromIfsc,
  bankIds,
  banks,
  ifscMismatch,
  validateBankAccountDraft,
  type BankAccountDraft,
  type BankAccountDraftKey,
  type BankAccountErrors,
} from "@/lib/banks";
import { validateCustomFields } from "@/lib/cards";
import { withBankBalance } from "@/lib/balances";
import { newId, todayIso } from "@/lib/format";
import {
  accountNumberField,
  ifscField,
  micrField,
  moneyToInput,
  normalizeAccountNumber,
  normalizeIfsc,
  normalizeMicr,
  normalizeSwift,
  normalizeUpiId,
  parseMoney,
  swiftField,
  upiIdField,
} from "@/lib/validation";
import { usePersonalDetails } from "@/lib/personal/context";
import { factsFor, type PersonalFact } from "@/lib/personal/details";
import { useVault } from "@/lib/vault-store";
import { SlidersHorizontal } from "lucide-react";
import { Accordion } from "@/components/ui/accordion";
import { DetailAccordionSection } from "@/components/common/detail-accordion";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BankMark } from "@/components/cards/bank-mark";
import { focusCustomField, focusField } from "@/components/cards/focus-field";
import { CustomFieldsEditor } from "@/components/common/custom-fields-editor";
import { DatePicker } from "@/components/common/date-picker";
import { FormField, inputClass, triggerClass, type FieldControlProps } from "@/components/common/form-field";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";
import { MoneyInput } from "@/components/common/money-input";
import { PersonalSuggestions } from "@/components/personal/personal-suggestions";
import { RevealedForm } from "@/components/cards/revealed-form";

type BankAccountFormProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: BankAccount;
  openMore?: boolean;
  onSave: (account: BankAccount) => void;
};

type TextKey = BankAccountDraftKey;
type Draft = BankAccountDraft;
type Errors = BankAccountErrors & { customFields?: string };

const FORM_ID = "bank-account-form";
const NONE = "none";
const CUSTOM_ID = "bank-customFields";
const accountTypes: BankAccountType[] = ["Savings", "Salary", "Current", "NRE", "NRO"];
const MORE_KEYS: TextKey[] = ["jointHolder", "customerId", "branch", "micr", "branchAddress", "swift", "upiId", "nominee", "openedOn"];

function initialDraft(account: BankAccount | undefined, holder: string): Draft {
  return {
    bankName: account?.bank === "other" ? account.bankName : "",
    nickname: account?.nickname ?? "",
    holder: account?.holder ?? holder,
    accountNumber: account?.accountNumber ?? "",
    ifsc: account?.ifsc ?? "",
    jointHolder: account?.jointHolder ?? "",
    customerId: account?.customerId ?? "",
    branch: account?.branch ?? "",
    micr: account?.micr ?? "",
    branchAddress: account?.branchAddress ?? "",
    swift: account?.swift ?? "",
    upiId: account?.upiId ?? "",
    nominee: account?.nominee ?? "",
    openedOn: account?.openedOn ?? "",
    balance: moneyToInput(account?.balance),
  };
}

function AccountForm({ account, openMore = false, onSave }: Pick<BankAccountFormProps, "account" | "openMore" | "onSave">) {
  const { profile, contacts } = useVault();
  const details = usePersonalDetails();
  const [bank, setBank] = useState<BankId | undefined>(account?.bank);
  const [type, setType] = useState<BankAccountType>(account?.type ?? "Savings");
  const [draft, setDraft] = useState(() => initialDraft(account, profile.name));
  const [errors, setErrors] = useState<Errors>({});
  const [bankError, setBankError] = useState<string | null>(null);
  const [mobileId, setMobileId] = useState(account?.mobileId ?? NONE);
  const [emailId, setEmailId] = useState(account?.emailId ?? NONE);
  const [customFields, setCustomFields] = useState<CustomField[]>(account?.customFields ?? []);
  const [sections, setSections] = useState<string[]>(openMore ? ["more"] : []);
  useUnsavedChanges({ bank, type, draft, mobileId, emailId, customFields });
  const meta = banks[bank ?? "other"];
  const phones = contacts.filter((contact) => contact.kind === "phone");
  const emails = contacts.filter((contact) => contact.kind === "email");
  const ifscWarning = !errors.ifsc && bank && ifscMismatch(bank, draft.ifsc);

  function set(key: TextKey, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function text(key: TextKey, control: FieldControlProps, options: { mono?: boolean; upper?: boolean; max?: number } = {}) {
    return {
      ...control,
      value: draft[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(key, event.target.value),
      maxLength: options.max,
      className: cn(inputClass, options.mono && "font-mono tabular-nums", options.upper && "uppercase placeholder:normal-case"),
    };
  }

  function handleBlur(event: React.FocusEvent<HTMLFormElement>) {
    const key = BANK_DRAFT_ORDER.find((field) => event.target.id === `bank-${field}`);
    if (!key || !(event.target instanceof HTMLInputElement) || !event.target.value) return;
    const message = validateBankAccountDraft(draft, bank ?? bankIds[0])[key];
    setErrors((current) => ({ ...current, [key]: message }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Errors = validateBankAccountDraft(draft, bank ?? bankIds[0]);
    if (!bank) {
      flushSync(() => {
        setBankError("Choose a bank");
        setErrors(found);
      });
      focusField("bank-bank");
      return;
    }
    const custom = validateCustomFields(customFields);
    if (custom) found.customFields = custom.message;
    const first = BANK_DRAFT_ORDER.find((key) => found[key]);
    if (first || custom) {
      flushSync(() => {
        setErrors(found);
        if (custom || MORE_KEYS.some((key) => found[key])) setSections((current) => (current.includes("more") ? current : [...current, "more"]));
      });
      if (first) focusField(`bank-${first}`);
      else if (custom) focusCustomField(CUSTOM_ID, custom);
      return;
    }
    const optional = (key: TextKey) => draft[key].trim() || undefined;
    const next: BankAccount = {
      ...account,
      id: account?.id ?? newId("acc"),
      bank,
      bankName: bank === "other" ? draft.bankName.trim() : meta.name,
      nickname: draft.nickname.trim(),
      type,
      holder: draft.holder.trim(),
      accountNumber: normalizeAccountNumber(draft.accountNumber),
      ifsc: normalizeIfsc(draft.ifsc),
      micr: normalizeMicr(draft.micr) || undefined,
      swift: normalizeSwift(draft.swift) || undefined,
      branch: draft.branch.trim(),
      branchAddress: optional("branchAddress"),
      customerId: optional("customerId"),
      upiId: normalizeUpiId(draft.upiId) || undefined,
      jointHolder: optional("jointHolder"),
      nominee: optional("nominee"),
      openedOn: optional("openedOn"),
      mobileId: mobileId === NONE ? undefined : mobileId,
      emailId: emailId === NONE ? undefined : emailId,
      customFields: customFields
        .map((field) => ({ ...field, label: field.label.trim(), value: field.value.trim() }))
        .filter((field) => field.label),
    };
    onSave(withBankBalance(next, parseMoney(draft.balance)));
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} onBlur={handleBlur} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="bank-bank" label="Bank" required error={bankError} className="sm:col-span-2">
          {(control) => (
            <Select
              value={bank ?? ""}
              onValueChange={(value) => {
                setBank(value as BankId);
                setBankError(null);
                if (value !== "other") setErrors((current) => ({ ...current, bankName: undefined }));
              }}
            >
              <SelectTrigger {...control} className={triggerClass}>
                <SelectValue placeholder="Choose a bank" />
              </SelectTrigger>
              <SelectContent>
                {bankIds.map((id) => (
                  <SelectItem key={id} value={id}>
                    <BankMark bank={id} size="sm" className="size-5 rounded text-xs" />
                    {banks[id].name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        {bank === "other" && (
          <FormField id="bank-bankName" label="Bank name" required error={errors.bankName} className="sm:col-span-2">
            {(control) => (
              <Input {...text("bankName", control, { max: BANK_TEXT_LIMITS.bankName + 20 })} placeholder="Bank of Baroda" autoComplete="off" />
            )}
          </FormField>
        )}
        <FormField id="bank-nickname" label="Nickname" optional error={errors.nickname}>
          {(control) => (
            <Input {...text("nickname", control, { max: BANK_TEXT_LIMITS.nickname + 20 })} placeholder="Salary account" autoComplete="off" />
          )}
        </FormField>
        <FormField id="bank-type" label="Account type" required>
          {(control) => (
            <Select value={type} onValueChange={(value) => setType(value as BankAccountType)}>
              <SelectTrigger {...control} className={triggerClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accountTypes.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField id="bank-balance" label="Current balance" optional error={errors.balance} className="sm:col-span-2">
          {(control) => <MoneyInput {...control} value={draft.balance} onValueChange={(value) => set("balance", value)} />}
        </FormField>
        <FormField id="bank-holder" label="Account holder" optional error={errors.holder} hint="Name as per bank records" className="sm:col-span-2">
          {(control) => (
            <>
              <Input {...text("holder", control, { max: BANK_TEXT_LIMITS.holder + 20 })} placeholder="Full name" autoComplete="name" />
              <PersonalSuggestions facts={factsFor(details, "fullName")} value={draft.holder} onPick={(fact) => set("holder", fact.value)} />
            </>
          )}
        </FormField>
        <FormField
          id="bank-accountNumber"
          label="Account number"
          optional
          error={errors.accountNumber}
          hint={accountNumberField.hint}
          className="sm:col-span-2"
        >
          {(control) => (
            <Input
              {...accountNumberField.input}
              {...text("accountNumber", control, { mono: true })}
              maxLength={accountNumberField.input.maxLength}
              onChange={(event) => set("accountNumber", event.target.value.replace(/[^\d\s-]/g, ""))}
            />
          )}
        </FormField>
        <FormField
          id="bank-ifsc"
          label="IFSC (branch code)"
          optional
          error={errors.ifsc}
          hint={
            ifscWarning
              ? `This isn't a ${meta.name} IFSC (those start with ${meta.ifscPrefix.slice(0, 4)}). Check the bank or the code.`
              : `${ifscField.hint}${meta.ifscPrefix ? `. ${meta.name} codes start with ${meta.ifscPrefix.slice(0, 4)}` : ""}`
          }
          className="sm:col-span-2"
        >
          {(control) => (
            <Input
              {...ifscField.input}
              {...text("ifsc", control, { mono: true, upper: true })}
              onChange={(event) => {
                set("ifsc", event.target.value);
                const detected = bank ? undefined : bankFromIfsc(event.target.value);
                if (detected) {
                  setBank(detected);
                  setBankError(null);
                }
              }}
              maxLength={ifscField.input.maxLength}
              placeholder={meta.ifscPrefix ? `${meta.ifscPrefix}001234` : ifscField.input.placeholder}
            />
          )}
        </FormField>
      </div>

      <Accordion type="multiple" value={sections} onValueChange={setSections} className="rounded-xl border bg-card px-4">
        <DetailAccordionSection value="more" title="More details" icon={SlidersHorizontal} meta="Branch, UPI, nominee">
            <div className="grid gap-4 pt-1 sm:grid-cols-2">
              <FormField id="bank-customerId" label={meta.customerIdLabel} optional error={errors.customerId} className="sm:col-span-2">
                {(control) => (
                  <Input
                    {...text("customerId", control, { mono: true, max: BANK_TEXT_LIMITS.customerId })}
                    placeholder="From your passbook"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                  />
                )}
              </FormField>
              <FormField id="bank-branch" label="Branch" optional error={errors.branch}>
                {(control) => <Input {...text("branch", control, { max: BANK_TEXT_LIMITS.branch + 20 })} placeholder="Area, city" autoComplete="off" />}
              </FormField>
              <FormField id="bank-micr" label="MICR (cheque code)" optional error={errors.micr} hint={micrField.hint}>
                {(control) => (
                  <Input
                    {...micrField.input}
                    {...text("micr", control, { mono: true })}
                    maxLength={micrField.input.maxLength}
                    onChange={(event) => set("micr", event.target.value.replace(/\D/g, ""))}
                  />
                )}
              </FormField>
              <FormField id="bank-branchAddress" label="Branch address" optional error={errors.branchAddress} className="sm:col-span-2">
                {(control) => (
                  <Input
                    {...text("branchAddress", control, { max: BANK_TEXT_LIMITS.branchAddress + 20 })}
                    placeholder="Street, city, PIN"
                    autoComplete="off"
                  />
                )}
              </FormField>
              <FormField id="bank-swift" label="SWIFT / BIC" optional error={errors.swift} hint={swiftField.hint}>
                {(control) => (
                  <Input
                    {...swiftField.input}
                    {...text("swift", control, { mono: true, upper: true })}
                    maxLength={swiftField.input.maxLength}
                    placeholder={`${meta.ifscPrefix.slice(0, 4) || "ABCD"}INBBXXX`}
                  />
                )}
              </FormField>
              <FormField id="bank-upiId" label="UPI ID" optional error={errors.upiId} hint={upiIdField.hint}>
                {(control) => (
                  <Input
                    {...upiIdField.input}
                    {...text("upiId", control, { mono: true })}
                    maxLength={upiIdField.input.maxLength}
                    placeholder={`yourname${meta.upiHandle}`}
                  />
                )}
              </FormField>
              <FormField id="bank-jointHolder" label="Joint holder" optional error={errors.jointHolder}>
                {(control) => (
                  <Input {...text("jointHolder", control, { max: BANK_TEXT_LIMITS.jointHolder + 20 })} placeholder="Second holder" autoComplete="off" />
                )}
              </FormField>
              <FormField id="bank-nominee" label="Nominee" optional error={errors.nominee}>
                {(control) => (
                  <Input {...text("nominee", control, { max: BANK_TEXT_LIMITS.nominee + 20 })} placeholder="Name (relation)" autoComplete="off" />
                )}
              </FormField>
              <FormField id="bank-openedOn" label="Opened on" optional error={errors.openedOn}>
                {(control) => <DatePicker {...control} max={todayIso()} value={draft.openedOn} onValueChange={(openedOn) => set("openedOn", openedOn)} />}
              </FormField>
              <ContactSelect
                id="bank-mobile"
                label="Registered mobile"
                value={mobileId}
                onChange={setMobileId}
                options={phones}
                suggestions={factsFor(details, "phone", "altPhone")}
              />
              <ContactSelect
                id="bank-email"
                label="Registered email"
                value={emailId}
                onChange={setEmailId}
                options={emails}
                suggestions={factsFor(details, "email")}
              />
            </div>
            <div id={CUSTOM_ID} className="space-y-1.5 pt-6">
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
        </DetailAccordionSection>
      </Accordion>
    </form>
  );
}

type ContactSelectProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Contact[];
  suggestions: PersonalFact[];
};

function ContactSelect({ id, label, value, onChange, options, suggestions }: ContactSelectProps) {
  return (
    <FormField id={id} label={label} optional>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className={triggerClass}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Not set</SelectItem>
          {options.map((contact) => (
            <SelectItem key={contact.id} value={contact.id}>
              <span className="truncate">{contact.value}</span>
              <span className="text-xs text-muted-foreground">{contact.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <PersonalSuggestions facts={suggestions} value={value === NONE ? "" : value} onPick={(fact) => fact.contactId && onChange(fact.contactId)} />
    </FormField>
  );
}

export function BankAccountForm({ open, onOpenChange, account, openMore, onSave }: BankAccountFormProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={account ? "Edit bank account" : "Add bank account"}
      description={
        account ? "Update account, branch and nominee details." : "The bank and its balance are enough to start. Add the rest any time."
      }
      formId={FORM_ID}
      submitLabel={account ? "Save changes" : "Add account"}
    >
      <RevealedForm collection="bankAccounts" id={account?.id} label="account" onFailed={() => onOpenChange(false)}>
        {(saved) => <AccountForm account={saved} openMore={openMore} onSave={onSave} />}
      </RevealedForm>
    </FormOverlay>
  );
}
