// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateVaultKey } from "@/lib/crypto/keys";
import { formatDate, localDateIso, nowIso, todayIso } from "@/lib/format";
import type { Debt, Holding, Reminder, Transaction } from "@/lib/types";
import { account } from "../relations/fixtures";
import { createFakeEngine, createFakeServices, encryptedRow, USER_ID } from "../store/fake-engine";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
  usePathname: () => "/",
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/vault/session-provider", () => ({
  useVaultSession: () => ({ status: "unlocked", userId: USER_ID, getVaultKey: () => null, lock: () => undefined, onLock: () => () => undefined }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), dismiss: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), toast) }));

const { VaultStoreProvider, useVault } = await import("@/lib/vault-store");
const { QuickUpdateView } = await import("@/components/money/quick-update-view");
const { DebtPaymentForm } = await import("@/components/money/debt-payment-form");
const { PfDetail } = await import("@/components/money/pf-detail");
const { SalaryForm } = await import("@/components/important-dates/salary-form");
const { useReceiveSalary } = await import("@/components/important-dates/salary-received-sheet");
const { pfSummary } = await import("@/lib/finance/selectors");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const probe: { vault?: ReturnType<typeof useVault> } = {};
const vault = () => probe.vault!;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  for (const mock of Object.values(toast)) mock.mockClear();
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  window.HTMLElement.prototype.scrollIntoView ??= () => undefined;
  window.HTMLElement.prototype.hasPointerCapture ??= () => false;
  window.HTMLElement.prototype.scrollTo = () => undefined;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

function Probe({ onVault }: { onVault: (value: ReturnType<typeof useVault>) => void }) {
  onVault(useVault());
  return null;
}

type Seed = { bankAccounts?: object[]; holdings?: Holding[]; transactions?: Transaction[]; reminders?: Reminder[]; debts?: Debt[] };

async function render(view: React.ReactNode, seed: Seed) {
  const key = await generateVaultKey();
  const rows = Object.entries(seed).flatMap(([collection, items]) => items.map((item) => encryptedRow(key, collection as "holdings", item as Record<string, unknown>)));
  const engine = createFakeEngine([await encryptedRow(key, "preferences", { maskByDefault: false }, { id: "preferences" }), ...(await Promise.all(rows))]);
  const deps = { userId: USER_ID, getVaultKey: () => key, createEngine: () => engine, createServices: () => createFakeServices() };
  await act(async () => {
    root.render(
      <VaultStoreProvider deps={deps}>
        <Probe onVault={(value) => void (probe.vault = value)} />
        <Ready>{view}</Ready>
      </VaultStoreProvider>
    );
  });
  await until(() => expect(vault().preferences.maskByDefault).toBe(false));
}

function Ready({ children }: { children: React.ReactNode }) {
  return useVault().preferences.maskByDefault ? null : children;
}

const until = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))));
    check();
  }, 5000);

const click = (el: Element) => act(async () => (el as HTMLElement).click());

function button(name: string) {
  const found = [...document.querySelectorAll<HTMLElement>("button")].find((el) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim() === name);
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}

const field = (id: string) => document.getElementById(id) as HTMLInputElement;

async function type(id: string, value: string) {
  await act(async () => {
    field(id).focus();
    valueSetter.call(field(id), value);
    field(id).dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const press = (el: HTMLElement, key = "Enter") =>
  act(async () => {
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

async function openOptions(triggerId: string) {
  await press(field(triggerId));
  return [...document.querySelectorAll<HTMLElement>("[role=option]")];
}

async function choose(triggerId: string, option: string) {
  const item = (await openOptions(triggerId)).find((el) => el.textContent?.trim().startsWith(option));
  if (!item) throw new Error(`No option "${option}"`);
  await press(item);
}

const submit = (id: string) => act(async () => (document.getElementById(id) as HTMLFormElement).requestSubmit());

const bank = (balance: number) => account("a1", { balance, balanceUpdatedOn: "2026-11-01T00:00:00.000Z" });
const fromSms = (id: string, amount: number, direction: "debit" | "credit"): Transaction => ({
  id,
  source: "sms",
  target: { collection: "bankAccounts", id: "a1" },
  title: "Salary ·· 5678",
  at: nowIso(),
  device: "android",
  direction,
  amount,
});
const pf: Holding = { id: "pf1", kind: "pf", name: "EPF", amount: 10000 };
const salary = (extra: Partial<Reminder> = {}): Reminder => ({
  id: "r1",
  title: "Salary",
  date: todayIso(),
  files: [],
  urls: [],
  notify: true,
  repeat: { every: "monthly", day: Number(todayIso().slice(8)) },
  salary: { amount: 50000, accountId: "a1" },
  createdAt: "2026-11-01",
  updatedAt: "2026-11-01",
  ...extra,
});

describe("3: moving bank money to cash", () => {
  it("posts through the finance engine, asking when a message may be the same withdrawal", async () => {
    await render(<QuickUpdateView />, { bankAccounts: [bank(8000)], transactions: [fromSms("sms-1", 2000, "debit")] });
    await click(button("Move money"));
    await choose("move-to", "Cash");
    await type("move-amount", "2000");
    expect(document.body.textContent).toContain("Is this the same payment?");
    await submit("move-money-form");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("counted twice");
    expect(vault().holdings).toEqual([]);
    await click(button("Same payment"));
    await submit("move-money-form");
    await until(() => expect(vault().holdings).toMatchObject([{ id: "cash", amount: 2000 }]));
    expect(vault().bankAccounts[0].balance).toBe(8000);
    expect(vault().transactions.find(({ id }) => id === "sms-1")).toMatchObject({ kind: "transfer" });
  });
});

describe("4 and 12: recording a debt payment", () => {
  const debt: Debt = { id: "d1", direction: "i-owe", counterparty: "Ravi", amount: 500, createdAt: "x", updatedAt: "x" };

  it("asks about a matching bank message and passes the answer on", async () => {
    const onSubmit = vi.fn();
    await render(<DebtPaymentForm open onOpenChange={() => undefined} debt={debt} onSubmit={onSubmit} />, { bankAccounts: [bank(9500)], transactions: [fromSms("sms-1", 500, "debit")] });
    await choose("debt-pay-account", "Salary");
    expect(document.body.textContent).toContain("A bank message already shows ₹500.00");
    await submit("debt-payment-form");
    expect(onSubmit).not.toHaveBeenCalled();
    await click(button("Different payment"));
    await submit("debt-payment-form");
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ accountId: "a1", amount: 500, sameAs: [], notSame: ["sms-1"] }));
  });

  it("offers cash and wallets, but not PF", async () => {
    const onSubmit = vi.fn();
    await render(<DebtPaymentForm open onOpenChange={() => undefined} debt={debt} onSubmit={onSubmit} />, {
      holdings: [{ id: "cash", kind: "cash", name: "Cash", amount: 900 }, { id: "w1", kind: "wallet", name: "Paytm", amount: 700 }, pf],
    });
    const labels = (await openOptions("debt-pay-account")).map((el) => el.textContent?.trim());
    expect(labels).toEqual(expect.arrayContaining(["Cash", "Paytm"]));
    expect(labels).not.toContain("EPF");
    await press([...document.querySelectorAll<HTMLElement>("[role=option]")].find((el) => el.textContent?.trim() === "Cash")!);
    await submit("debt-payment-form");
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ accountId: "cash" }));
  });
});

describe("5: confirming a salary", () => {
  function Receive() {
    const { receive, overlay } = useReceiveSalary();
    return (
      <>
        <button onClick={receive}>Received</button>
        {overlay}
      </>
    );
  }

  it("starts from the bank message and doesn't credit it again", async () => {
    await render(<Receive />, { bankAccounts: [bank(60250)], reminders: [salary()], transactions: [fromSms("sms-1", 50250, "credit")] });
    await click(button("Received"));
    expect(field("salary-received-amount").value).toBe("50,250");
    expect(document.body.textContent).toContain("Use the bank message for");
    await submit("salary-received-form");
    await until(() => expect(vault().transactions.find(({ id }) => id === "sms-1")).toMatchObject({ kind: "salary" }));
    expect(vault().bankAccounts[0].balance).toBe(60250);
  });

  it("credits separately when told it isn't the salary", async () => {
    await render(<Receive />, { bankAccounts: [bank(60250)], reminders: [salary()], transactions: [fromSms("sms-1", 50250, "credit")] });
    await click(button("Received"));
    await click(field("salary-received-linked"));
    expect(field("salary-received-amount").value).toBe("50,000");
    await submit("salary-received-form");
    await until(() => expect(vault().bankAccounts[0].balance).toBe(110250));
  });
});

describe("5: confirming a salary with more than one likely credit", () => {
  function Receive() {
    const { receive, overlay } = useReceiveSalary();
    return (
      <>
        <button onClick={receive}>Received</button>
        {overlay}
      </>
    );
  }

  it("shows every choice the save needs after the suggestion is turned off", async () => {
    await render(<Receive />, { bankAccounts: [bank(109250)], reminders: [salary()], transactions: [fromSms("sms-1", 50250, "credit"), fromSms("sms-2", 49000, "credit")] });
    await click(button("Received"));
    await click(field("salary-received-linked"));
    expect(document.body.textContent).toContain("A bank message already shows ₹49,000.00");
    await submit("salary-received-form");
    expect(document.querySelector("[role=alert]")?.textContent).toContain("counted twice");
    await click(button("Different payment"));
    await submit("salary-received-form");
    await until(() => expect(vault().bankAccounts[0].balance).toBe(159250));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("names the month being recorded", async () => {
    await render(<Receive />, { bankAccounts: [bank(0)], reminders: [salary({ date: "2026-09-01", repeat: { every: "monthly", day: 1 } })] });
    await click(button("Received"));
    expect(document.body.textContent).toContain("September 2026 salary, due 01-09-2026");
  });
});

describe("a balance that may already include the payment", () => {
  it("asks in the form and records it without changing the balance", async () => {
    await render(<QuickUpdateView />, { bankAccounts: [account("a1", { balance: 8000, balanceUpdatedOn: nowIso() })] });
    await click(button("Move money"));
    await choose("move-to", "Cash");
    await type("move-amount", "2000");
    expect(document.body.textContent).toContain("Does it already include this?");
    await submit("move-money-form");
    expect(vault().holdings).toEqual([]);
    await click(button("Already included"));
    await submit("move-money-form");
    await until(() => expect(vault().holdings).toMatchObject([{ id: "cash", amount: 2000 }]));
    expect(vault().bankAccounts[0].balance).toBe(8000);
  });
});

describe("7 and 11: editing a salary", () => {
  const form = (reminder: Reminder, onSave: () => void) => <SalaryForm open onOpenChange={() => undefined} reminder={reminder} onSave={onSave} />;

  it("keeps day 31 when only the amount changes", async () => {
    const onSave = vi.fn();
    await render(form(salary({ date: "2027-02-28", repeat: { every: "monthly", day: 31 } }), onSave), { bankAccounts: [bank(0)] });
    await type("salary-amount", "55000");
    await submit("salary-form");
    expect(onSave.mock.calls[0][0]).toMatchObject({ date: "2027-02-28", repeat: { day: 31 }, salary: { amount: 55000 } });
  });

  it("takes the total salary and saves what is left after PF", async () => {
    const onSave = vi.fn();
    const reminder = salary({ salary: { amount: 50000, accountId: "a1", pf: { employee: 1800, holdingId: "pf1" } } });
    await render(form(reminder, onSave), { bankAccounts: [bank(0)], holdings: [pf] });
    expect((field("salary-amount") as HTMLInputElement).value.replace(/,/g, "")).toBe("51800");
    await type("salary-amount", "61800");
    await submit("salary-form");
    expect(onSave.mock.calls[0][0]).toMatchObject({ salary: { amount: 60000, pf: { employee: 1800 } } });
  });

  it("asks for a PF account when the saved one was deleted", async () => {
    const onSave = vi.fn();
    const reminder = salary({ salary: { amount: 50000, accountId: "a1", pf: { employee: 1800, holdingId: "gone" } } });
    await render(form(reminder, onSave), { bankAccounts: [bank(0)], holdings: [pf] });
    expect(document.body.textContent).toContain("was deleted");
    await submit("salary-form");
    expect(onSave).not.toHaveBeenCalled();
    await choose("salary-holding", "EPF");
    await submit("salary-form");
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ salary: expect.objectContaining({ pf: { employee: 1800, holdingId: "pf1" } }) }), undefined);
  });
});

describe("skipping a salary month", () => {
  function Skip() {
    const { skip } = useReceiveSalary();
    return <button onClick={skip}>Skip</button>;
  }

  it("moves to next month without recording money, and undo restores it", async () => {
    await render(<Skip />, { bankAccounts: [bank(0)], reminders: [salary({ date: "2026-12-07", repeat: { every: "monthly", day: 7 } })] });
    const balance = vault().bankAccounts[0].balance;
    await click(button("Skip"));
    await until(() => expect(vault().reminders[0].date).toBe("2027-01-07"));
    expect(vault().bankAccounts[0].balance).toBe(balance);
    expect(vault().transactions).toEqual([]);
    const [, options] = toast.success.mock.calls.at(-1)!;
    await act(async () => options.action.onClick());
    await until(() => expect(vault().reminders[0].date).toBe("2026-12-07"));
  });
});

describe("9 and 10: PF history", () => {
  it("records a quick update as a PF adjustment and undoes it", async () => {
    await render(<QuickUpdateView />, { holdings: [pf] });
    await type("quick-pf1", "12000");
    await press(field("quick-pf1"));
    await until(() => expect(pfSummary(vault(), "pf1")).toMatchObject({ balance: 12000, adjustments: [{ from: 10000, to: 12000 }] }));
    await click(button("Undo EPF"));
    await until(() => expect(pfSummary(vault(), "pf1")).toMatchObject({ balance: 10000, adjustments: [] }));
  });

  it("shows the local day", async () => {
    const at = new Date(2026, 11, 14, 2).toISOString();
    const entry: Transaction = { id: "t1", source: "manual", target: { collection: "holdings", id: "pf1" }, title: "EPF", at, device: "web", kind: "pf-contribution", pf: { employee: 1 } };
    const noop = () => undefined;
    await render(<PfDetail holding={pf} open onOpenChange={noop} show onContribute={noop} onAdjust={noop} onEdit={noop} onDelete={noop} />, { holdings: [pf], transactions: [entry] });
    expect(document.body.textContent).toContain(formatDate(localDateIso(new Date(at))));
  });
});
