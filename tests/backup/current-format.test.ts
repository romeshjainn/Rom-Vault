import { afterEach, describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "@/lib/backup";
import { parseBackupText } from "@/lib/backup/format";
import type { BankAccount, Debt, Holding, Preferences, Reminder, Transaction, VaultDocument } from "@/lib/types";
import { createVaultStore, type VaultStore } from "@/lib/vault-store-core";
import { createFakeEngine, createFakeServices, remoteRow } from "../store/fake-engine";
import { PASSWORD, addItem, createTestVault, decryptRestoredItem, memoryWriter } from "./fixtures";

const CREATED = "2026-10-01T10:00:00.000Z";
const payload = (data: object) => ({ v: 1, data, createdAt: CREATED });

const bank: BankAccount = {
  id: "acc-1",
  bank: "hdfc",
  bankName: "HDFC Bank",
  nickname: "Salary",
  type: "Salary",
  holder: "Test Holder",
  accountNumber: "50100012345678",
  ifsc: "HDFC0000001",
  branch: "Main",
  balance: 42000,
  balanceHistory: [{ from: 40000, to: 42000, at: "2026-11-30T09:00:00.000Z" }],
  customFields: [],
};

const wallet: Holding = { id: "hold-1", kind: "wallet", name: "Paytm", amount: 350 };

const transaction: Transaction = {
  id: "txn-1",
  source: "sms",
  target: { collection: "bankAccounts", id: "acc-1" },
  title: "HDFC Bank",
  at: "2026-11-30T09:00:00.000Z",
  device: "android",
  from: 40000,
  to: 42000,
  mode: "set",
  direction: "credit",
  amount: 2000,
};

const reminder: Reminder = {
  id: "rem-1",
  title: "Electricity",
  date: "2026-12-20",
  files: [],
  urls: [],
  notify: true,
  bill: { amount: 1200 },
  repeat: { every: "monthly", day: 20 },
  createdAt: CREATED,
  updatedAt: CREATED,
};

const document: VaultDocument = {
  id: "doc-1",
  type: "passport",
  title: "Passport",
  holder: "Test Holder",
  number: "Z1234567",
  issuer: "MEA",
  values: {},
  customFields: [],
  files: [],
  favorite: true,
  updatedAt: CREATED,
};

const preferences: Preferences = { maskByDefault: true, moneyExcluded: ["cash"], moneyOwed: [{ id: "ow-1", name: "Ravi", amount: 500 }], pinnedModules: ["passwords"] };

let store: VaultStore | null = null;

afterEach(async () => {
  await store?.dispose();
  store = null;
});

describe("backups written before the RomOS fields", () => {
  it("still validate, restore and load into the store with no new fields filled in", async () => {
    const vault = await createTestVault();
    await addItem(vault, "bankAccounts", payload(bank), bank.id);
    await addItem(vault, "holdings", payload(wallet), wallet.id);
    await addItem(vault, "transactions", payload(transaction), transaction.id);
    await addItem(vault, "reminders", payload(reminder), reminder.id);
    await addItem(vault, "documents", payload(document), document.id);
    await addItem(vault, "preferences", payload(preferences), "preferences");

    const { text, failures } = await createBackup({ userId: vault.userId, vaultKey: vault.vaultKey, keyring: vault.keyring, rows: vault.rows, attachments: [] });
    expect(failures).toEqual([]);
    expect(parseBackupText(text).file.items).toHaveLength(6);

    const writer = memoryWriter();
    const report = await restoreBackup({ text, password: PASSWORD, userId: vault.userId, vaultKey: vault.vaultKey, writer });
    expect(report.complete).toBe(true);
    expect(report.items).toEqual({ restored: 6, skipped: 0, failed: 0 });

    const rows = [];
    for (const item of writer.items.values()) {
      expect(await decryptRestoredItem(vault.vaultKey, vault.userId, item)).toEqual(vault.plaintexts.get(item.id));
      rows.push(remoteRow(item.id, item.collection, item.envelope));
    }

    store = createVaultStore({ userId: vault.userId, vaultKey: vault.vaultKey, engine: createFakeEngine(rows), services: createFakeServices(), finalizeDelayMs: 0 });
    await store.hydrate();
    const { state, undecryptable } = store.getSnapshot();

    expect(undecryptable).toBe(0);
    expect(state.debts).toEqual([]);
    expect(state.bankAccounts.map((item) => item.id)).toEqual([bank.id]);
    expect(await store.reveal("bankAccounts", bank.id)).toEqual(bank);
    expect(state.holdings).toEqual([wallet]);
    expect(state.transactions).toEqual([transaction]);
    expect(state.transactions[0].kind ?? "balance").toBe("balance");
    expect(state.reminders).toEqual([reminder]);
    expect(state.reminders[0].salary).toBeUndefined();
    expect(state.documents).toEqual([document]);
    expect(state.documents[0].pinnedAt).toBeUndefined();
    expect(state.preferences).toEqual(preferences);
    expect(state.preferences.moneyOrder).toBeUndefined();
    expect(state.preferences.migrationsApplied).toBeUndefined();
    expect(state.preferences.lastBackupAt).toBeUndefined();
    expect(state.profile.avatar).toBeUndefined();
  });
});

describe("backups with debts", () => {
  it("round-trip a debt into the store", async () => {
    const debt: Debt = { id: "ow-1", direction: "i-owe", counterparty: "Ravi", amount: 500, createdAt: CREATED, updatedAt: CREATED };
    const vault = await createTestVault();
    await addItem(vault, "debts", payload(debt), debt.id);
    const { text } = await createBackup({ userId: vault.userId, vaultKey: vault.vaultKey, keyring: vault.keyring, rows: vault.rows, attachments: [] });

    const writer = memoryWriter();
    const report = await restoreBackup({ text, password: PASSWORD, userId: vault.userId, vaultKey: vault.vaultKey, writer });
    expect(report.complete).toBe(true);

    const rows = [...writer.items.values()].map((item) => remoteRow(item.id, item.collection, item.envelope));
    store = createVaultStore({ userId: vault.userId, vaultKey: vault.vaultKey, engine: createFakeEngine(rows), services: createFakeServices(), finalizeDelayMs: 0 });
    await store.hydrate();
    expect(store.getSnapshot().state.debts).toEqual([debt]);
  });
});
