import type { BankAccount, Contact, Credential, CreditCard, DebitCard, NoteItem, Vehicle, VaultDocument } from "@/lib/types";
import type { LinkableState } from "@/lib/relations";

export const doc = (id: string, extra: Partial<VaultDocument> = {}): VaultDocument => ({
  id,
  type: "passport",
  title: "Passport",
  holder: "Test Holder",
  number: "Z1234567",
  issuer: "MEA",
  values: {},
  customFields: [],
  files: [],
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

export const vehicle = (id: string, extra: Partial<Vehicle> = {}): Vehicle => ({
  id,
  type: "car",
  tone: "blue",
  nickname: "Daily",
  make: "Maruti",
  model: "Swift",
  variant: "VXi",
  fuel: "Petrol",
  colour: "White",
  registrationNumber: "KA01AB1234",
  specs: {},
  registration: { rto: "", registeredOn: "", validTill: "", chassisNumber: "", engineNumber: "", vehicleClass: "" },
  ownership: { owner: "", serial: "", purchasedOn: "", dealer: "" },
  insurance: { provider: "", policyNumber: "", plan: "", idv: "", premium: "", ncb: "", validTill: "" },
  service: { lastServiceOn: "", nextServiceOn: "", workshop: "" },
  customFields: [],
  documents: [],
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

export const account = (id: string, extra: Partial<BankAccount> = {}): BankAccount => ({
  id,
  bank: "hdfc",
  bankName: "HDFC Bank",
  nickname: "Salary",
  type: "Savings",
  holder: "Test Holder",
  accountNumber: "50100012345678",
  ifsc: "HDFC0000001",
  branch: "Main",
  customFields: [],
  ...extra,
});

export const debitCard = (id: string, accountId: string, extra: Partial<DebitCard> = {}): DebitCard => ({
  id,
  accountId,
  nickname: "",
  number: "4111111111111111",
  expiry: "12/29",
  network: "visa",
  tier: "Platinum",
  contactless: true,
  customFields: [],
  ...extra,
});

export const creditCard = (id: string, autopayAccountId?: string, extra: Partial<CreditCard> = {}): CreditCard => ({
  id,
  nickname: "Rewards",
  bank: "hdfc",
  bankName: "HDFC Bank",
  holder: "Test Holder",
  number: "5500000000000004",
  expiry: "10/30",
  network: "mastercard",
  tier: "Regalia",
  contactless: true,
  creditLimit: 100000,
  outstanding: 0,
  minimumDue: 0,
  statementDay: 5,
  dueDay: 25,
  autopay: Boolean(autopayAccountId),
  autopayAccountId,
  customFields: [],
  ...extra,
});

export const credential = (id: string, extra: Partial<Credential> = {}): Credential => ({
  id,
  name: "Mail",
  url: "https://mail.example",
  username: "me",
  password: "correct horse battery staple",
  category: "email",
  favorite: false,
  customFields: [],
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  passwordChangedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

export const contact = (id: string, extra: Partial<Contact> = {}): Contact => ({
  id,
  kind: "email",
  value: "me@example.com",
  label: "Personal",
  addedOn: "2026-11-01",
  ...extra,
});

export const note = (id: string, extra: Partial<NoteItem> = {}): NoteItem => ({
  id,
  type: "note",
  title: "Note",
  tags: [],
  pinned: false,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...extra,
});

export function linkableState(partial: Partial<LinkableState> = {}): LinkableState {
  return {
    documents: [],
    vehicles: [],
    bankAccounts: [],
    debitCards: [],
    creditCards: [],
    credentials: [],
    contacts: [],
    notes: [],
    ...partial,
  };
}
