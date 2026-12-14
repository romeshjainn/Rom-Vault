import { afterEach, describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "@/lib/backup";
import { BACKUP_COLLECTIONS, parseBackupText } from "@/lib/backup/format";
import type { BackupSourceItem } from "@/lib/backup/types";
import { generateVaultKey } from "@/lib/crypto/keys";
import { VAULT_COLLECTIONS } from "@/lib/sync/schema";
import type { DocumentFile, Preferences } from "@/lib/types";
import { COLLECTION_KEYS, createVaultStore, type CollectionKey, type Collections, type CommitSave, type VaultStore } from "@/lib/vault-store-core";
import { createFakeEngine, createFakeServices, remoteRow } from "../store/fake-engine";
import { PASSWORD, addAttachment, createTestVault, decryptRestoredAttachment, fetcherFor, memoryWriter } from "./fixtures";

const AT = "2026-12-14T10:00:00.000Z";
const OTHER_USER = "11111111-2222-4333-8444-555555555555";

const samples: { [K in Exclude<CollectionKey, "shares">]: Partial<Collections[K][number]> & { id: string } } = {
  documents: { id: "doc-1", type: "passport", title: "Passport", holder: "Test Holder", number: "Z1234567", values: {}, customFields: [], files: [], pinnedAt: AT, updatedAt: AT },
  vehicles: { id: "veh-1", documents: [] },
  bankAccounts: { id: "acc-1", bank: "federal", bankName: "Federal Bank", nickname: "Salary", accountNumber: "50100012345678", balance: 51000, customFields: [] },
  debitCards: { id: "deb-1", network: "discover", number: "6011000990139424", cvv: "123" },
  creditCards: { id: "cre-1", network: "jcb", number: "3530111333300000", cvv: "456", outstanding: 1200 },
  credentials: { id: "cred-1", password: "correct horse battery" },
  contacts: { id: "con-1" },
  notes: { id: "note-1" },
  holdings: { id: "pf-1", kind: "pf", name: "EPF", amount: 240000, pf: { uan: "100000000001", employer: "Acme" } },
  reminders: {
    id: "rem-1",
    title: "Salary",
    date: "2026-12-31",
    files: [],
    urls: [],
    notify: true,
    salary: { amount: 50000, accountId: "acc-1", pf: { employee: 1800, employer: 1800, holdingId: "pf-1" }, alertDays: [1] },
    recharge: { provider: "Jio", validUntil: "2027-01-10" },
    createdAt: AT,
    updatedAt: AT,
  },
  transactions: {
    id: "txn-1",
    source: "manual",
    target: { collection: "holdings", id: "pf-1" },
    title: "EPF",
    at: AT,
    device: "web",
    delta: 3600,
    kind: "pf-contribution",
    idempotencyKey: "salary:rem-1:2026-12:pf",
    pf: { employee: 1800, employer: 1800 },
    links: { reminderId: "rem-1", debtId: "debt-1" },
  },
  debts: { id: "debt-1", direction: "owed-to-me", counterparty: "Ravi", amount: 500, dueDate: "2027-01-01", note: "Lunch", createdAt: AT, updatedAt: AT },
};

const share = { id: "share-1", link: { id: "share-1", url: "https://vault.example/s/t", createdAt: AT, expiresAt: AT, allowDownload: true, views: 0 }, documentIds: ["doc-1"], status: "expired", activity: [] };

const preferences: Preferences = {
  maskByDefault: false,
  pinnedModules: ["passwords"],
  moneyOwed: [{ id: "ow-1", name: "Ravi", amount: 500 }],
  moneyOrder: ["pf-investments", "bank-accounts", "credit-cards", "debit-cards", "wallets", "money-owed"],
  lastBackupAt: AT,
  migrationsApplied: [{ id: "move-owed-to-debts", appliedAt: AT }],
};

const stores: VaultStore[] = [];

afterEach(async () => {
  await Promise.all(stores.splice(0).map((store) => store.dispose()));
});

async function openStore(userId: string, vaultKey: CryptoKey, rows: ReturnType<typeof remoteRow>[]) {
  const engine = createFakeEngine(rows);
  const store = createVaultStore({ userId, vaultKey, engine, services: createFakeServices(), finalizeDelayMs: 0 });
  stores.push(store);
  await store.hydrate();
  return { engine, store };
}

describe("encryption and backup of every collection", () => {
  it("lists the same collections for sync, backup and the store", () => {
    expect([...BACKUP_COLLECTIONS].sort()).toEqual([...VAULT_COLLECTIONS].sort());
    expect([...COLLECTION_KEYS, "profile", "preferences"].sort()).toEqual([...VAULT_COLLECTIONS].sort());
  });

  it("stores only ciphertext and restores everything, with the photo, into another vault", { timeout: 60_000 }, async () => {
    const vault = await createTestVault();
    const avatarId = await addAttachment(vault, "profile");
    const source = vault.attachments[0];
    const avatar: DocumentFile = { id: avatarId, name: "me.jpg", kind: "image", sizeKb: 2, wrappedKey: source.wrapped_key, sha256: source.sha256, sizeBytes: source.size_bytes };

    const { engine, store } = await openStore(vault.userId, vault.vaultKey, []);
    const all = { ...samples, shares: share } as unknown as Record<CollectionKey, { id: string }>;
    expect(store.commit(COLLECTION_KEYS.map((key) => ({ key, item: all[key] }) as CommitSave))).toBe(true);
    store.updateProfile({ name: "Test Holder", avatar });
    for (const [key, value] of Object.entries(preferences)) store.setPreference(key as keyof Preferences, value);
    await store.flush();

    const latest = new Map(engine.enqueued.map((change) => [change.id, change]));
    expect(new Set([...latest.values()].map((change) => change.collection))).toEqual(new Set(VAULT_COLLECTIONS));
    const sent = JSON.stringify([...latest.values()].map((change) => change.envelope));
    for (const secret of ["Ravi", "50100012345678", "correct horse battery", "Acme", "6011000990139424", "me.jpg"]) expect(sent).not.toContain(secret);

    const rows = [...latest.values()].map((change): BackupSourceItem => ({ id: change.id, collection: change.collection, envelope: change.envelope, deleted: false, client_updated_at: AT }));
    const { text, failures } = await createBackup({
      userId: vault.userId,
      vaultKey: vault.vaultKey,
      keyring: vault.keyring,
      rows,
      attachments: vault.attachments,
      fetchAttachment: fetcherFor(vault),
    });
    expect(failures).toEqual([]);
    expect(parseBackupText(text).file.items).toHaveLength(VAULT_COLLECTIONS.length);

    const targetKey = await generateVaultKey();
    const writer = memoryWriter();
    const report = await restoreBackup({ text, password: PASSWORD, userId: OTHER_USER, vaultKey: targetKey, writer });
    expect(report).toMatchObject({ complete: true, failures: [], items: { restored: VAULT_COLLECTIONS.length }, attachments: { restored: 1 } });

    const restoredRows = [...writer.items.values()].map((item) => remoteRow(item.id, item.collection, item.envelope));
    const { store: restored } = await openStore(OTHER_USER, targetKey, restoredRows);
    const { state, undecryptable } = restored.getSnapshot();
    expect(undecryptable).toBe(0);
    for (const key of COLLECTION_KEYS) {
      expect(state[key]).toHaveLength(1);
      expect(await restored.reveal(key, all[key].id)).toEqual(all[key]);
    }
    expect(state.preferences).toEqual(preferences);

    const photo = [...writer.attachments.values()][0];
    expect(state.profile.name).toBe("Test Holder");
    expect(state.profile.avatar).toEqual({ ...avatar, id: photo.id, wrappedKey: photo.wrappedKey, sha256: photo.sha256 });
    expect(await decryptRestoredAttachment(targetKey, OTHER_USER, photo)).toEqual(vault.files.get(avatarId));
  });
});
