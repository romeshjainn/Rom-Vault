import {
  Award,
  BookOpenCheck,
  CarFront,
  CreditCard,
  FileText,
  Fingerprint,
  Globe,
  GraduationCap,
  HeartPulse,
  IdCard,
  Umbrella,
  Vote,
  type LucideIcon,
} from "lucide-react";
import type { DocumentFieldSpec, DocumentTypeId, VaultDocument } from "@/lib/types";
import { EXPIRY_WINDOW_DAYS, daysUntil, expiryStatusFor, formatDate, needsRenewal, plural, todayIso, type ExpiryStatus } from "@/lib/format";
import {
  aadhaarField,
  drivingLicenceField,
  formatAadhaar,
  formatDrivingLicence,
  isBlank,
  normalizePan,
  normalizePassport,
  normalizeTag,
  normalizeVoterId,
  panField,
  passportField,
  phoneField,
  validateAadhaar,
  validateDate,
  validateDateOfBirth,
  validateDrivingLicence,
  validateLength,
  validatePan,
  validatePassport,
  validatePhone,
  validateVoterId,
  voterIdField,
  type InputAttrs,
  type ValidationError,
} from "@/lib/validation";

export type DocumentTypeConfig = {
  id: DocumentTypeId;
  label: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  tint: string;
  numberLabel: string;
  numberPlaceholder: string;
  numberFormat?: "numeric" | "upper";
  issuerLabel: string;
  issuerPlaceholder: string;
  expires: boolean;
  numberRequired: boolean;
  fields: DocumentFieldSpec[];
};

export const documentTypes: DocumentTypeConfig[] = [
  {
    id: "aadhaar",
    label: "Aadhaar",
    description: "12-digit UIDAI identity number",
    icon: Fingerprint,
    accent: "bg-doc-aadhaar/10 text-doc-aadhaar",
    tint: "text-doc-aadhaar",
    numberLabel: "Aadhaar number",
    numberPlaceholder: "0000 0000 0000",
    numberFormat: "numeric",
    issuerLabel: "Issued by",
    issuerPlaceholder: "UIDAI",
    expires: false,
    numberRequired: true,
    fields: [
      { key: "dob", label: "Date of birth", type: "date", half: true },
      { key: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"], half: true },
      { key: "mobile", label: "Linked mobile", type: "tel", placeholder: "+91 98765 43210", mono: true },
      { key: "address", label: "Address", placeholder: "Flat, street, city, PIN" },
    ],
  },
  {
    id: "pan",
    label: "PAN",
    description: "Permanent Account Number",
    icon: CreditCard,
    accent: "bg-doc-pan/10 text-doc-pan",
    tint: "text-doc-pan",
    numberLabel: "PAN",
    numberPlaceholder: "ABCDE1234F",
    numberFormat: "upper",
    issuerLabel: "Issued by",
    issuerPlaceholder: "Income Tax Department",
    expires: false,
    numberRequired: true,
    fields: [
      { key: "fatherName", label: "Father's name", placeholder: "As printed on card" },
      { key: "dob", label: "Date of birth", type: "date", half: true },
      { key: "category", label: "PAN holder type", type: "select", options: ["Individual", "HUF", "Company", "Firm", "Trust"], half: true },
    ],
  },
  {
    id: "passport",
    label: "Passport",
    description: "Travel document issued by MEA",
    icon: Globe,
    accent: "bg-doc-passport/10 text-doc-passport",
    tint: "text-doc-passport",
    numberLabel: "Passport number",
    numberPlaceholder: "Z1234567",
    numberFormat: "upper",
    issuerLabel: "Place of issue",
    issuerPlaceholder: "Mumbai",
    expires: true,
    numberRequired: true,
    fields: [
      { key: "nationality", label: "Nationality", placeholder: "Indian", half: true },
      { key: "fileNumber", label: "File number", placeholder: "MU1068...", mono: true, half: true },
      { key: "dob", label: "Date of birth", type: "date", half: true },
      { key: "placeOfBirth", label: "Place of birth", placeholder: "Pune", half: true },
    ],
  },
  {
    id: "driving-license",
    label: "Driving Licence",
    description: "State transport authority licence",
    icon: CarFront,
    accent: "bg-doc-license/10 text-doc-license",
    tint: "text-doc-license",
    numberLabel: "Licence number",
    numberPlaceholder: "MH01 20150012345",
    numberFormat: "upper",
    issuerLabel: "Issuing RTO",
    issuerPlaceholder: "RTO Mumbai Central",
    expires: true,
    numberRequired: true,
    fields: [
      { key: "classes", label: "Vehicle classes", placeholder: "LMV, MCWG" },
      { key: "dob", label: "Date of birth", type: "date", half: true },
      { key: "bloodGroup", label: "Blood group", type: "select", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], half: true },
    ],
  },
  {
    id: "voter-id",
    label: "Voter ID",
    description: "EPIC card by Election Commission",
    icon: Vote,
    accent: "bg-doc-voter/10 text-doc-voter",
    tint: "text-doc-voter",
    numberLabel: "Voter ID number (EPIC)",
    numberPlaceholder: "ABC1234567",
    numberFormat: "upper",
    issuerLabel: "Issued by",
    issuerPlaceholder: "Election Commission of India",
    expires: false,
    numberRequired: true,
    fields: [
      { key: "constituency", label: "Assembly constituency", placeholder: "Andheri West" },
      { key: "part", label: "Part number", placeholder: "142", inputMode: "numeric", mono: true, half: true },
      { key: "dob", label: "Date of birth", type: "date", half: true },
    ],
  },
  {
    id: "certificate",
    label: "Certificate",
    description: "Degree, birth, course or other certificate",
    icon: Award,
    accent: "bg-doc-certificate/10 text-doc-certificate",
    tint: "text-doc-certificate",
    numberLabel: "Certificate number",
    numberPlaceholder: "Registration or serial no.",
    issuerLabel: "Issued by",
    issuerPlaceholder: "University or authority",
    expires: false,
    numberRequired: false,
    fields: [
      { key: "course", label: "Course or title", placeholder: "B.Tech, Computer Engineering" },
      { key: "grade", label: "Grade or result", placeholder: "First class", half: true },
      { key: "year", label: "Year", placeholder: "2016", inputMode: "numeric", mono: true, half: true },
    ],
  },
  {
    id: "marksheet",
    label: "Marksheet",
    description: "Board or semester marks statement",
    icon: BookOpenCheck,
    accent: "bg-doc-marksheet/10 text-doc-marksheet",
    tint: "text-doc-marksheet",
    numberLabel: "Roll / seat number",
    numberPlaceholder: "M123456",
    issuerLabel: "Board or university",
    issuerPlaceholder: "CBSE",
    expires: false,
    numberRequired: false,
    fields: [
      { key: "exam", label: "Examination", placeholder: "Class XII (AISSCE)" },
      { key: "score", label: "Score", placeholder: "91.4%", mono: true, half: true },
      { key: "year", label: "Year", placeholder: "2012", inputMode: "numeric", mono: true, half: true },
    ],
  },
  {
    id: "medical",
    label: "Medical record",
    description: "Prescription, report or health card",
    icon: HeartPulse,
    accent: "bg-cat-medical/10 text-cat-medical",
    tint: "text-cat-medical",
    numberLabel: "Record number",
    numberPlaceholder: "e.g. MRN 10293",
    issuerLabel: "Hospital or doctor",
    issuerPlaceholder: "City Hospital",
    expires: true,
    numberRequired: false,
    fields: [],
  },
  {
    id: "insurance",
    label: "Insurance",
    description: "Health, life, home or travel policy",
    icon: Umbrella,
    accent: "bg-cat-insurance/10 text-cat-insurance",
    tint: "text-cat-insurance",
    numberLabel: "Policy number",
    numberPlaceholder: "e.g. 12345678",
    issuerLabel: "Insurance company",
    issuerPlaceholder: "e.g. LIC",
    expires: true,
    numberRequired: false,
    fields: [{ key: "cover", label: "Cover amount", placeholder: "e.g. 5,00,000", mono: true }],
  },
  {
    id: "custom",
    label: "Other",
    description: "Any other document, with your own fields",
    icon: FileText,
    accent: "bg-cat-document/10 text-cat-document",
    tint: "text-cat-document",
    numberLabel: "Document number",
    numberPlaceholder: "Optional",
    issuerLabel: "Issued by",
    issuerPlaceholder: "Optional",
    expires: true,
    numberRequired: false,
    fields: [],
  },
];

export function getDocumentType(id: DocumentTypeId) {
  return documentTypes.find((type) => type.id === id) ?? documentTypes[documentTypes.length - 1];
}

export type DocumentCategory = { id: string; label: string; icon: LucideIcon; types: DocumentTypeId[] };

export const documentCategories: DocumentCategory[] = [
  { id: "identity", label: "Identity", icon: IdCard, types: ["aadhaar", "pan", "passport", "driving-license", "voter-id"] },
  { id: "education", label: "Education", icon: GraduationCap, types: ["certificate", "marksheet"] },
  { id: "health", label: "Health and insurance", icon: HeartPulse, types: ["medical", "insurance"] },
  { id: "other", label: "Other", icon: FileText, types: ["custom"] },
];

export const DOCUMENT_LIMITS = { holder: 120, issuer: 120, number: 40, customTypeLabel: 40, set: 60, field: 200 } as const;

export const REMINDER_OPTIONS = [7, 15, 30, 60, 90, 180] as const;

export function documentTypeLabel(doc: Pick<VaultDocument, "type" | "customTypeLabel">) {
  const label = doc.type === "custom" ? doc.customTypeLabel?.trim() : undefined;
  return label || getDocumentType(doc.type).label;
}

export type DocumentNumberRule = {
  input: InputAttrs;
  hint?: string;
  format: (value: string) => string;
  normalize: (value: string) => string;
  validate: (value: string) => ValidationError;
};

const upper = (value: string) => value.toUpperCase();

function genericRule(placeholder?: string): DocumentNumberRule {
  return {
    input: { type: "text", autoComplete: "off", autoCorrect: "off", spellCheck: false, maxLength: DOCUMENT_LIMITS.number, placeholder },
    format: (value) => value,
    normalize: (value) => value.trim(),
    validate: (value) => validateLength(value, DOCUMENT_LIMITS.number),
  };
}

export function documentNumberRule(type: DocumentTypeId): DocumentNumberRule {
  switch (type) {
    case "aadhaar":
      return { ...aadhaarField, format: formatAadhaar, normalize: formatAadhaar, validate: (value) => validateAadhaar(value) };
    case "pan":
      return { ...panField, format: upper, normalize: normalizePan, validate: (value) => validatePan(value) };
    case "passport":
      return { ...passportField, format: upper, normalize: normalizePassport, validate: (value) => validatePassport(value) };
    case "driving-license":
      return { ...drivingLicenceField, format: upper, normalize: formatDrivingLicence, validate: (value) => validateDrivingLicence(value) };
    case "voter-id":
      return { ...voterIdField, format: upper, normalize: normalizeVoterId, validate: (value) => validateVoterId(value) };
    default:
      return genericRule(type === "custom" ? undefined : getDocumentType(type).numberPlaceholder);
  }
}

export function documentFieldInput(field: DocumentFieldSpec): InputAttrs {
  if (field.type === "tel") return { ...phoneField.input, placeholder: field.placeholder };
  if (field.type === "date") return { type: "date" };
  if (field.key === "year") return { type: "text", inputMode: "numeric", autoComplete: "off", maxLength: 4, placeholder: field.placeholder };
  return { type: "text", inputMode: field.inputMode, autoComplete: "off", maxLength: DOCUMENT_LIMITS.field, placeholder: field.placeholder };
}

export function validateDocumentField(field: DocumentFieldSpec, value: string, today = todayIso()): ValidationError {
  if (isBlank(value)) return null;
  const text = value.trim();
  if (field.type === "tel") return validatePhone(text);
  if (field.key === "dob") return validateDateOfBirth(text, { today });
  if (field.type === "date") return validateDate(text, { label: field.label.toLowerCase() });
  if (field.key === "year") {
    if (!/^\d{4}$/.test(text)) return "Enter a 4-digit year, like 2016";
    const year = Number(text);
    return year < 1900 || year > Number(today.slice(0, 4)) ? `Enter a year between 1900 and ${today.slice(0, 4)}` : null;
  }
  if (field.type === "select") return field.options?.includes(text) ? null : "Choose one of the options";
  if (field.inputMode === "numeric" && !/^\d+$/.test(text)) return "Use digits only";
  return validateLength(text, DOCUMENT_LIMITS.field);
}

export function reminderWindow(doc: Pick<VaultDocument, "reminderDays">) {
  const days = doc.reminderDays;
  return typeof days === "number" && Number.isInteger(days) && days >= 0 && days <= 365 ? days : EXPIRY_WINDOW_DAYS;
}

export function documentExpiryStatus(doc: Pick<VaultDocument, "expiresOn" | "reminderDays">, today = todayIso()): ExpiryStatus | null {
  if (!doc.expiresOn) return null;
  const days = daysUntil(doc.expiresOn, today);
  if (Number.isNaN(days)) return null;
  const windowDays = reminderWindow(doc);
  if (days > windowDays) return { tone: "valid", days, label: `Valid till ${formatDate(doc.expiresOn)}` };
  return expiryStatusFor(days, doc.expiresOn, windowDays);
}

export function reminderLabel(doc: Pick<VaultDocument, "expiresOn" | "reminderDays">) {
  if (!doc.expiresOn) return undefined;
  const days = reminderWindow(doc);
  return days === 0 ? "On the expiry date" : `${plural(days, "day")} before expiry`;
}

export type MissingPart = "number" | "expiry" | "file" | `field:${string}`;

export const missingPartLabel: Record<"number" | "expiry" | "file", string> = { number: "number", expiry: "expiry date", file: "file" };

const OPTIONAL_FIELDS: Partial<Record<DocumentTypeId, string[]>> = {
  aadhaar: ["mobile", "address"],
  pan: ["category"],
  passport: ["fileNumber", "placeOfBirth"],
  "driving-license": ["bloodGroup"],
  "voter-id": ["part"],
  certificate: ["grade"],
  insurance: ["cover"],
};

const SHORT_FIELD_NAMES: Record<string, string> = { dob: "DOB", fileNumber: "file no." };

export function isFieldPart(part: MissingPart): part is `field:${string}` {
  return part.startsWith("field:");
}

export function missingPartName(type: DocumentTypeId, part: MissingPart) {
  if (!isFieldPart(part)) return missingPartLabel[part];
  const key = part.slice(6);
  const field = getDocumentType(type).fields.find((item) => item.key === key);
  return field ? field.label.toLowerCase() : key;
}

export function missingPartChip(type: DocumentTypeId, part: MissingPart) {
  if (!isFieldPart(part)) return `No ${missingPartLabel[part] === "expiry date" ? "expiry" : missingPartLabel[part]}`;
  const key = part.slice(6);
  return `No ${SHORT_FIELD_NAMES[key] ?? missingPartName(type, part)}`;
}

export function missingParts(doc: Pick<VaultDocument, "type" | "number" | "expiresOn" | "files"> & { values?: Record<string, string> }): MissingPart[] {
  const config = getDocumentType(doc.type);
  const missing: MissingPart[] = [];
  if (config.numberRequired && !doc.number?.trim()) missing.push("number");
  if (config.expires && config.id !== "custom" && config.id !== "medical" && !doc.expiresOn) missing.push("expiry");
  if (doc.values) {
    const optional = OPTIONAL_FIELDS[config.id] ?? [];
    for (const field of config.fields) {
      if (optional.includes(field.key)) continue;
      if (!doc.values[field.key]?.trim()) missing.push(`field:${field.key}`);
    }
  }
  if (!doc.files?.length) missing.push("file");
  return missing;
}

export const MAX_PINNED_DOCUMENTS = 5;

export function isPinned(doc: Pick<VaultDocument, "pinnedAt">) {
  return Boolean(doc.pinnedAt);
}

export function pinnedCount(docs: Pick<VaultDocument, "pinnedAt">[]) {
  return docs.filter(isPinned).length;
}

export function canPinDocument(docs: Pick<VaultDocument, "pinnedAt">[], doc: Pick<VaultDocument, "pinnedAt">) {
  return isPinned(doc) || pinnedCount(docs) < MAX_PINNED_DOCUMENTS;
}

export const PIN_LIMIT_MESSAGE = `You can pin up to ${MAX_PINNED_DOCUMENTS} documents. Unpin one first.`;

export function pinnedFirst<T extends Pick<VaultDocument, "pinnedAt">>(docs: T[]): T[] {
  return [...docs.filter(isPinned), ...docs.filter((doc) => !isPinned(doc))];
}

export function needsDocumentRenewal(doc: Pick<VaultDocument, "expiresOn" | "reminderDays">) {
  return needsRenewal(documentExpiryStatus(doc)?.tone);
}

const CAMERA_NAME = /^(img|image|photo|picture|pxl|dsc|dcim|scan|screenshot|whatsapp image|document|file)?[\s_-]*[\d\s_.:-]*(at\b.*)?$/i;

export function titleFromFileName(name: string) {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (base.length < 3 || CAMERA_NAME.test(base)) return "";
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 80).trim();
}

export function describeMissing(parts: MissingPart[], type?: DocumentTypeId) {
  const labels = parts.map((part) => (isFieldPart(part) ? missingPartName(type ?? "custom", part) : missingPartLabel[part]));
  if (labels.length === 0) return "";
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Missing ${list}`;
}

export type DocumentSort = "urgency" | "recent" | "name" | "expiry";

export const documentSortLabels: Record<DocumentSort, string> = { urgency: "Most urgent", recent: "Recently updated", name: "Name", expiry: "Expiry date" };

export function sortDocuments<T extends Pick<VaultDocument, "title" | "updatedAt" | "expiresOn" | "reminderDays">>(docs: T[], sort: DocumentSort): T[] {
  const byName = (a: T, b: T) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
  const sorted = [...docs];
  const recent = (a: T, b: T) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || byName(a, b);
  if (sort === "name") return sorted.sort(byName);
  if (sort === "urgency") {
    const days = new Map(sorted.map((doc) => [doc, needsDocumentRenewal(doc) ? documentExpiryStatus(doc)!.days : Number.MAX_SAFE_INTEGER]));
    return sorted.sort((a, b) => days.get(a)! - days.get(b)! || recent(a, b));
  }
  if (sort === "expiry")
    return sorted.sort((a, b) => {
      if (a.expiresOn && b.expiresOn) return a.expiresOn.localeCompare(b.expiresOn) || byName(a, b);
      if (a.expiresOn) return -1;
      if (b.expiresOn) return 1;
      return byName(a, b);
    });
  return sorted.sort(recent);
}

export function documentTags(doc: Pick<VaultDocument, "tags">): string[] {
  return Array.isArray(doc.tags) ? doc.tags.filter((tag): tag is string => typeof tag === "string" && tag.length > 0) : [];
}

export function allDocumentTags(docs: Pick<VaultDocument, "tags">[]) {
  const counts = new Map<string, number>();
  for (const doc of docs) for (const tag of documentTags(doc)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

export function allDocumentSets(docs: Pick<VaultDocument, "set">[]) {
  return [...new Set(docs.flatMap((doc) => doc.set ?? []))].sort((a, b) => a.localeCompare(b));
}

export function groupDocumentSets<T extends Pick<VaultDocument, "set" | "title">>(docs: T[]): { set?: string; docs: T[] }[] {
  const groups: { set?: string; docs: T[] }[] = [];
  for (const doc of docs) {
    const group = doc.set ? groups.find((item) => item.set === doc.set) : undefined;
    if (group) group.docs.push(doc);
    else groups.push({ set: doc.set, docs: [doc] });
  }
  return groups.map((group) =>
    group.docs.length > 1
      ? { ...group, docs: [...group.docs].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })) }
      : { docs: group.docs }
  );
}

export function nextTitle(title: string) {
  return /\d+$/.test(title) ? title.replace(/\d+$/, (digits) => String(Number(digits) + 1)) : title;
}

export function matchesDocumentQuery(doc: VaultDocument, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tags = documentTags(doc);
  if (q.startsWith("#")) {
    const tag = normalizeTag(q);
    return tag.length > 0 && tags.some((item) => item.includes(tag));
  }
  const haystack = [
    doc.title,
    doc.holder,
    doc.issuer,
    documentTypeLabel(doc),
    doc.set,
    getDocumentType(doc.type).label,
    ...tags,
    ...Object.values(doc.values ?? {}),
    ...(doc.customFields ?? []).flatMap((field) => [field.label, field.value]),
  ]
    .filter((part): part is string => typeof part === "string")
    .join(" ")
    .toLowerCase();
  if (q.split(/\s+/).every((word) => haystack.includes(word))) return true;
  const compact = q.replace(/[\s-]/g, "");
  return compact.length > 0 && (doc.number ?? "").replace(/[\s-]/g, "").toLowerCase().includes(compact);
}
