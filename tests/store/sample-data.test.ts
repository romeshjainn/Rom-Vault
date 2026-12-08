import { describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { documentNumberRule, getDocumentType, validateDocumentField } from "@/lib/document-types";
import { validateBankAccountDraft, ifscMismatch, BANK_DRAFT_ORDER, type BankAccountDraft } from "@/lib/banks";
import { groupByPlatform, validateCredentialFields } from "@/lib/credentials";
import { draftFromNote, validateDraft } from "@/lib/notes";
import { reminderDraft, validateReminder } from "@/lib/important-dates";
import { addSampleData, buildSampleData, type SampleData } from "@/lib/sample-data";
import { detectCardNetwork, validateCardExpiry, validateCardNumber } from "@/lib/validation";
import { getSpecFields, validateVehicleForm, vehicleFormValues } from "@/lib/vehicles";
import { validateContact, validateContactLabel } from "@/components/contacts/contact-kinds";
import { createVaultStore } from "@/lib/vault-store-core";
import { createFakeEngine, createFakeServices, USER_ID } from "./fake-engine";

const sample = buildSampleData("Test Holder");
const total = Object.values(sample).reduce((sum, list) => sum + list.length, 0);
const empty = Object.fromEntries(Object.keys(sample).map((key) => [key, []])) as unknown as SampleData;
const ok = (errors: object) => Object.values(errors).filter(Boolean);

describe("sample data", () => {
  it("has unique ids that fit the database", () => {
    const ids = Object.values(sample).flatMap((list) => list.map((item) => item.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length <= 64)).toBe(true);
  });

  it("passes every form's validation so it can be edited and saved", () => {
    for (const doc of sample.documents) {
      expect(documentNumberRule(doc.type).validate(doc.number), doc.title).toBeNull();
      for (const field of getDocumentType(doc.type).fields) {
        expect(validateDocumentField(field, doc.values[field.key] ?? ""), `${doc.title} ${field.key}`).toBeNull();
      }
    }
    for (const item of sample.contacts) {
      expect(validateContact(item.kind, item.value), item.id).toBeUndefined();
      expect(validateContactLabel(item.label), item.id).toBeUndefined();
    }
    for (const item of sample.credentials) {
      expect(ok(validateCredentialFields({ ...item, notes: item.notes ?? "" }).errors), item.id).toEqual([]);
    }
    for (const item of sample.bankAccounts) {
      const draft = Object.fromEntries(BANK_DRAFT_ORDER.map((key) => [key, String(item[key] ?? "")])) as BankAccountDraft;
      expect(validateBankAccountDraft(draft, item.bank), item.id).toEqual({});
      expect(ifscMismatch(item.bank, item.ifsc), item.id).toBe(false);
    }
    for (const item of [...sample.debitCards, ...sample.creditCards]) {
      expect(validateCardNumber(item.number), item.id).toBeNull();
      expect(validateCardExpiry(item.expiry), item.id).toBeNull();
      expect(item, item.id).not.toHaveProperty("cvv");
      expect(detectCardNetwork(item.number), item.id).toBe(item.network);
    }
    for (const item of sample.vehicles) {
      const specKeys = getSpecFields(item.type, item.fuel).map((field) => field.key);
      expect(validateVehicleForm(vehicleFormValues(item), { electric: item.fuel === "Electric", specKeys }), item.id).toEqual({});
    }
    for (const item of sample.notes) expect(validateDraft(draftFromNote(item)), item.id).toEqual({});
    for (const item of sample.reminders) expect(ok(validateReminder(reminderDraft(item))), item.id).toEqual([]);
  });

  it("groups several accounts under one service", () => {
    const sizes = groupByPlatform(sample.credentials, "name").map((group) => ("credentials" in group ? group.credentials.length : 1));
    expect(sizes.filter((size) => size >= 3).length).toBeGreaterThanOrEqual(2);
  });

  it("only adds what is missing, so edits are kept", () => {
    const save = vi.fn();
    expect(addSampleData(empty, sample, save)).toBe(total);
    expect(save).toHaveBeenCalledTimes(total);
    save.mockClear();
    expect(addSampleData({ ...sample, notes: sample.notes.slice(1) }, sample, save)).toBe(1);
    expect(save).toHaveBeenCalledWith("notes", sample.notes[0]);
  });

  it("is encrypted and queued for the database", async () => {
    const engine = createFakeEngine();
    const store = createVaultStore({ userId: USER_ID, vaultKey: await generateVaultKey(), engine, services: createFakeServices() });
    await store.hydrate();
    addSampleData(store.getSnapshot().state, sample, store.save);
    await store.flush();
    expect(engine.enqueued).toHaveLength(total);
    expect(engine.enqueued.every((change) => change.envelope !== null)).toBe(true);
    await store.dispose();
  });
});
