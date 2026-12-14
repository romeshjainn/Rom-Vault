import type { BankId } from "@/lib/types";
import {
  validateAccountNumber,
  validateDate,
  validateIfsc,
  validateLength,
  validateMicr,
  validateMoney,
  validateSwift,
  validateUpiId,
  ifscBankCode,
} from "@/lib/validation";

export type BankMeta = {
  name: string;
  monogram: string;
  ifscPrefix: string;
  customerIdLabel: string;
  upiHandle: string;
  accent: string;
  bar: string;
  face: string;
};

export const banks: Record<BankId, BankMeta> = {
  hdfc: {
    name: "HDFC Bank",
    monogram: "H",
    ifscPrefix: "HDFC0",
    customerIdLabel: "Customer ID",
    upiHandle: "@okhdfcbank",
    accent: "bg-bank-hdfc/10 text-bank-hdfc",
    bar: "bg-bank-hdfc",
    face: "bg-face-hdfc",
  },
  sbi: {
    name: "State Bank of India",
    monogram: "S",
    ifscPrefix: "SBIN0",
    customerIdLabel: "CIF number",
    upiHandle: "@oksbi",
    accent: "bg-bank-sbi/10 text-bank-sbi",
    bar: "bg-bank-sbi",
    face: "bg-face-sbi",
  },
  icici: {
    name: "ICICI Bank",
    monogram: "i",
    ifscPrefix: "ICIC0",
    customerIdLabel: "Customer ID",
    upiHandle: "@okicici",
    accent: "bg-bank-icici/10 text-bank-icici",
    bar: "bg-bank-icici",
    face: "bg-face-icici",
  },
  axis: {
    name: "Axis Bank",
    monogram: "A",
    ifscPrefix: "UTIB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@okaxis",
    accent: "bg-bank-axis/10 text-bank-axis",
    bar: "bg-bank-axis",
    face: "bg-face-axis",
  },
  kotak: {
    name: "Kotak Mahindra Bank",
    monogram: "K",
    ifscPrefix: "KKBK0",
    customerIdLabel: "CRN",
    upiHandle: "@kotak",
    accent: "bg-bank-kotak/10 text-bank-kotak",
    bar: "bg-bank-kotak",
    face: "bg-face-kotak",
  },
  au: {
    name: "AU Small Finance Bank",
    monogram: "AU",
    ifscPrefix: "AUBL0",
    customerIdLabel: "Customer ID",
    upiHandle: "@aubank",
    accent: "bg-bank-au/10 text-bank-au",
    bar: "bg-bank-au",
    face: "bg-face-au",
  },
  yes: {
    name: "YES Bank",
    monogram: "Y",
    ifscPrefix: "YESB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@yesbank",
    accent: "bg-bank-yes/10 text-bank-yes",
    bar: "bg-bank-yes",
    face: "bg-face-yes",
  },
  indusind: {
    name: "IndusInd Bank",
    monogram: "IN",
    ifscPrefix: "INDB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@indus",
    accent: "bg-bank-indusind/10 text-bank-indusind",
    bar: "bg-bank-indusind",
    face: "bg-face-indusind",
  },
  idfc: {
    name: "IDFC FIRST Bank",
    monogram: "IF",
    ifscPrefix: "IDFB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@idfcbank",
    accent: "bg-bank-idfc/10 text-bank-idfc",
    bar: "bg-bank-idfc",
    face: "bg-face-idfc",
  },
  pnb: {
    name: "Punjab National Bank",
    monogram: "PN",
    ifscPrefix: "PUNB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@pnb",
    accent: "bg-bank-pnb/10 text-bank-pnb",
    bar: "bg-bank-pnb",
    face: "bg-face-pnb",
  },
  bob: {
    name: "Bank of Baroda",
    monogram: "BB",
    ifscPrefix: "BARB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@barodampay",
    accent: "bg-bank-bob/10 text-bank-bob",
    bar: "bg-bank-bob",
    face: "bg-face-bob",
  },
  canara: {
    name: "Canara Bank",
    monogram: "C",
    ifscPrefix: "CNRB0",
    customerIdLabel: "Customer ID",
    upiHandle: "@cnrb",
    accent: "bg-bank-canara/10 text-bank-canara",
    bar: "bg-bank-canara",
    face: "bg-face-canara",
  },
  union: {
    name: "Union Bank of India",
    monogram: "UB",
    ifscPrefix: "UBIN0",
    customerIdLabel: "Customer ID",
    upiHandle: "@uboi",
    accent: "bg-bank-union/10 text-bank-union",
    bar: "bg-bank-union",
    face: "bg-face-union",
  },
  federal: {
    name: "Federal Bank",
    monogram: "F",
    ifscPrefix: "FDRL0",
    customerIdLabel: "Customer ID",
    upiHandle: "@fbl",
    accent: "bg-bank-federal/10 text-bank-federal",
    bar: "bg-bank-federal",
    face: "bg-face-federal",
  },
  idbi: {
    name: "IDBI Bank",
    monogram: "ID",
    ifscPrefix: "IBKL0",
    customerIdLabel: "Customer ID",
    upiHandle: "@idbi",
    accent: "bg-bank-idbi/10 text-bank-idbi",
    bar: "bg-bank-idbi",
    face: "bg-face-idbi",
  },
  other: {
    name: "Other bank",
    monogram: "B",
    ifscPrefix: "",
    customerIdLabel: "Customer ID",
    upiHandle: "@upi",
    accent: "bg-bank-other/10 text-bank-other",
    bar: "bg-bank-other",
    face: "bg-face-other",
  },
};

export const bankIds = Object.keys(banks) as BankId[];

export function bankNameOf(bank: BankId, fallback?: string) {
  return bank === "other" && fallback ? fallback : banks[bank].name;
}

const OTHER_FACES = ["bg-face-moss", "bg-face-teal", "bg-face-plum", "bg-face-olive"];

export function bankFace(bank: BankId, bankName = "") {
  const key = bankName.trim().toLowerCase();
  if (bank !== "other" || !key) return banks[bank].face;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return OTHER_FACES[hash % OTHER_FACES.length];
}

export function bankInitials(bank: BankId, bankName = "") {
  if (bank !== "other") return banks[bank].monogram;
  const words = bankName.trim().split(/\s+/).filter(Boolean);
  const distinct = words.filter((word) => !/^(the|of|and|bank)$/i.test(word));
  return (
    (distinct.length > 0 ? distinct : words)
      .slice(0, 2)
      .map((word) => Array.from(word)[0].toUpperCase())
      .join("") || banks.other.monogram
  );
}

export const BANK_TEXT_LIMITS = {
  bankName: 80,
  nickname: 40,
  holder: 120,
  jointHolder: 120,
  customerId: 32,
  branch: 80,
  branchAddress: 200,
  nominee: 120,
} as const;

export type BankAccountDraftKey =
  | "bankName"
  | "nickname"
  | "holder"
  | "accountNumber"
  | "ifsc"
  | "jointHolder"
  | "customerId"
  | "branch"
  | "micr"
  | "branchAddress"
  | "swift"
  | "upiId"
  | "nominee"
  | "openedOn"
  | "balance";

export type BankAccountDraft = Record<BankAccountDraftKey, string>;

export type BankAccountErrors = Partial<Record<BankAccountDraftKey, string>>;

export const BANK_DRAFT_ORDER: BankAccountDraftKey[] = [
  "bankName",
  "nickname",
  "balance",
  "holder",
  "accountNumber",
  "ifsc",
  "jointHolder",
  "customerId",
  "branch",
  "micr",
  "branchAddress",
  "swift",
  "upiId",
  "nominee",
  "openedOn",
];

export function bankFromIfsc(ifsc: string): BankId | undefined {
  const code = ifscBankCode(ifsc);
  if (!code) return undefined;
  return bankIds.find((id) => banks[id].ifscPrefix && banks[id].ifscPrefix.slice(0, 4) === code);
}

export function ifscMismatch(bank: BankId, ifsc: string) {
  const code = ifscBankCode(ifsc);
  const prefix = banks[bank].ifscPrefix.slice(0, 4);
  return Boolean(code && prefix && code !== prefix);
}

export function validateBankAccountDraft(draft: BankAccountDraft, bank: BankId, today?: string): BankAccountErrors {
  const checks: Record<BankAccountDraftKey, string | null> = {
    bankName: bank === "other" ? validateLength(draft.bankName, BANK_TEXT_LIMITS.bankName, { required: true, label: "the bank's name" }) : null,
    nickname: validateLength(draft.nickname, BANK_TEXT_LIMITS.nickname),
    holder: validateLength(draft.holder, BANK_TEXT_LIMITS.holder),
    accountNumber: validateAccountNumber(draft.accountNumber),
    ifsc: validateIfsc(draft.ifsc),
    jointHolder: validateLength(draft.jointHolder, BANK_TEXT_LIMITS.jointHolder),
    customerId: validateLength(draft.customerId, BANK_TEXT_LIMITS.customerId),
    branch: validateLength(draft.branch, BANK_TEXT_LIMITS.branch),
    micr: validateMicr(draft.micr),
    branchAddress: validateLength(draft.branchAddress, BANK_TEXT_LIMITS.branchAddress),
    swift: validateSwift(draft.swift),
    upiId: validateUpiId(draft.upiId),
    nominee: validateLength(draft.nominee, BANK_TEXT_LIMITS.nominee),
    openedOn: validateDate(draft.openedOn, { label: "opening date", notInFuture: true, today }),
    balance: validateMoney(draft.balance),
  };
  const errors: BankAccountErrors = {};
  for (const key of BANK_DRAFT_ORDER) {
    const message = checks[key];
    if (message) errors[key] = message;
  }
  return errors;
}
