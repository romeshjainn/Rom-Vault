import { afterEach, describe, expect, it } from "vitest";
import { decryptJson } from "@/lib/crypto/aead";
import { itemAad } from "@/lib/crypto/aad";
import { generateVaultKey } from "@/lib/crypto/keys";
import type { Envelope } from "@/lib/crypto/types";
import type { BankAccount, Transaction } from "@/lib/types";
import { createVaultStore, type VaultStore } from "@/lib/vault-store-core";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "./fake-engine";

const account = (id: string, extra: Partial<BankAccount> = {}): BankAccount => ({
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

const transaction = (id: string, accountId: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  source: "manual",
  target: { collection: "bankAccounts", id: accountId },
  title: "HDFC Bank",
  at: "2026-12-01T10:00:00.000Z",
  device: "web",
  from: 1000,
  to: 51000,
  mode: "set",
  ...extra,
});

let store: VaultStore | null = null;

afterEach(async () => {
  await store?.dispose();
  store = null;
});

async function setup(rows: Awaited<ReturnType<typeof encryptedRow>>[] = [], key?: CryptoKey, onError?: (message: string) => void) {
  const vaultKey = key ?? (await generateVaultKey());
  const engine = createFakeEngine(rows);
  store = createVaultStore({ userId: USER_ID, vaultKey, engine, services: createFakeServices(), finalizeDelayMs: 0, onError });
  await store.hydrate();
  return { key: vaultKey, engine, store };
}

describe("vault store commit", () => {
  it("applies every save in one state update and queues each change in order", async () => {
    const { key, engine, store } = await setup();
    let emits = 0;
    store.subscribe(() => emits++);

    const ok = store.commit([
      { key: "bankAccounts", item: account("acc-1", { balance: 51000 }) },
      { key: "transactions", item: transaction("salary:rem-1:2026-12", "acc-1", { kind: "salary", idempotencyKey: "salary:rem-1:2026-12" }) },
    ]);

    expect(ok).toBe(true);
    expect(emits).toBe(1);
    const { state } = store.getSnapshot();
    expect(state.bankAccounts.map((a) => a.balance)).toEqual([51000]);
    expect(state.transactions.map((t) => t.id)).toEqual(["salary:rem-1:2026-12"]);

    await store.flush();
    expect(engine.enqueued.map((change) => [change.collection, change.id])).toEqual([
      ["bankAccounts", "acc-1"],
      ["transactions", "salary:rem-1:2026-12"],
    ]);
    const change = engine.enqueued[1];
    const payload = await decryptJson<{ data: Transaction }>(key, change.envelope as Envelope, itemAad(USER_ID, change.collection, change.id));
    expect(payload.data.kind).toBe("salary");
  });

  it("does not add balance-change log entries of its own", async () => {
    const key = await generateVaultKey();
    const { engine, store } = await setup([await encryptedRow(key, "bankAccounts", account("acc-1", { balance: 1000 }) as unknown as Record<string, unknown>)], key);

    store.commit([{ key: "bankAccounts", item: account("acc-1", { balance: 2500 }) }]);
    await store.flush();

    expect(store.getSnapshot().state.transactions).toEqual([]);
    expect(engine.enqueued.map((change) => change.collection)).toEqual(["bankAccounts"]);
  });

  it("replaces an existing item that has the same id instead of adding a second one", async () => {
    const key = await generateVaultKey();
    const existing = transaction("txn-1", "acc-1", { to: 1000 });
    const { store } = await setup(
      [
        await encryptedRow(key, "bankAccounts", account("acc-1", { balance: 1000 }) as unknown as Record<string, unknown>),
        await encryptedRow(key, "transactions", existing as unknown as Record<string, unknown>),
      ],
      key
    );

    store.commit([
      { key: "bankAccounts", item: account("acc-1", { balance: 1500, nickname: "Main" }) },
      { key: "transactions", item: { ...existing, to: 1500 } },
    ]);

    const { state } = store.getSnapshot();
    expect(state.bankAccounts).toHaveLength(1);
    expect(state.bankAccounts[0]).toMatchObject({ balance: 1500, nickname: "Main" });
    expect(state.transactions).toHaveLength(1);
    expect(state.transactions[0].to).toBe(1500);
  });

  it.each(["bankAccounts", "transactions"])("undoes the whole batch and says so once when the %s write fails", async (failing) => {
    const key = await generateVaultKey();
    const errors: string[] = [];
    const bank = await encryptedRow(key, "bankAccounts", account("acc-1", { balance: 1000 }) as unknown as Record<string, unknown>);
    const { engine, store } = await setup([bank], key, (message) => errors.push(message));
    const { enqueue } = engine;
    engine.enqueue = async (change) => {
      if (change.collection === failing) throw new Error("full");
      return enqueue(change);
    };

    store.commit([
      { key: "bankAccounts", item: account("acc-1", { balance: 51000 }) },
      { key: "transactions", item: transaction("salary-1", "acc-1") },
    ]);
    await store.flush();

    const { state } = store.getSnapshot();
    expect(state.bankAccounts.map((item) => item.balance)).toEqual([1000]);
    expect(state.transactions).toEqual([]);
    expect(engine.enqueued).toEqual([]);
    expect(errors).toHaveLength(1);
  });

  it("tells the caller whether a batch was stored, without reporting the failure itself", async () => {
    const errors: string[] = [];
    const { engine, store } = await setup([], undefined, (message) => errors.push(message));
    const saves = [
      { key: "bankAccounts" as const, item: account("acc-1", { balance: 51000 }) },
      { key: "transactions" as const, item: transaction("salary-1", "acc-1") },
    ];
    const { enqueue } = engine;
    engine.enqueue = async () => {
      throw new Error("full");
    };
    expect(await store.commitSaved(saves)).toBe(false);
    expect(store.getSnapshot().state).toMatchObject({ bankAccounts: [], transactions: [] });
    expect(errors).toEqual([]);

    engine.enqueue = enqueue;
    expect(await store.commitSaved(saves)).toBe(true);
    expect(engine.enqueued.map((change) => change.id)).toEqual(["acc-1", "salary-1"]);
    expect(await store.commitSaved([])).toBe(false);
  });

  it("rejects the whole batch when any item has no id, and ignores an empty batch", async () => {
    const { engine, store } = await setup();
    let emits = 0;
    store.subscribe(() => emits++);

    expect(store.commit([])).toBe(false);
    expect(
      store.commit([
        { key: "bankAccounts", item: account("acc-1") },
        { key: "transactions", item: transaction("", "acc-1") },
      ])
    ).toBe(false);

    await store.flush();
    expect(emits).toBe(0);
    expect(store.getSnapshot().state.bankAccounts).toEqual([]);
    expect(engine.enqueued).toEqual([]);
  });
});
