import { describe, expect, it, vi } from "vitest";
import { undoBankBalance, withBankBalance } from "@/lib/balances";
import { planReceiveSalary, planSettleDebt, planTransfer, planUndo, type FinancePlan } from "@/lib/finance/plan";
import { localDateIso } from "@/lib/format";
import { planMoneySave, type BalanceEdit } from "@/lib/transactions/balance";
import { account } from "../relations/fixtures";
import { ravi, salary, sms, world, type State } from "./sms-world";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const MINUTE = 60_000;
const START = Date.parse("2026-12-01T06:00:00+05:30");
const OPENING = 100_000;
const AMOUNTS = [100, 200, 300, 500];
const KINDS = ["shop", "repay", "cash", "transfer", "salary", "collect"] as const;

type Movement = { id: string; kind: (typeof KINDS)[number]; at: number; change: number; hasSms: boolean; recorded: boolean };
type Fact = { at: number; balance: number };

function randomFrom(seed: number) {
  let value = seed * 2_654_435_761;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

async function simulate(seed: number, { loseState = false } = {}) {
  const random = randomFrom(seed);
  const chance = (share: number) => random() < share;
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const history: string[] = [];
  const w = world({
    bankAccounts: [
      account("a1", { balance: OPENING, balanceUpdatedOn: new Date(START).toISOString() }),
      account("a2", { balance: OPENING, balanceUpdatedOn: new Date(START).toISOString(), bank: "icici", accountNumber: "999900001111" }),
    ],
    reminders: [],
    debts: [],
  });

  const movements: Movement[] = [];
  const facts: (Fact & { heard: boolean })[] = [{ at: START, balance: OPENING, heard: true }];
  const messages = new Map<number, Movement | undefined>();
  const recordedAs = new Map<string, Movement>();
  let now = START;
  let synced = START;
  let unsettled = false;
  let undoLast: (() => void) | undefined;
  const note = (text: string) => history.push(`${new Date(now + 330 * MINUTE).toISOString().slice(5, 16)} ${text}`);

  const trueBalance = (at: number) => movements.reduce((sum, movement) => sum + (movement.at <= at ? movement.change : 0), OPENING);
  const expected = () => {
    const fact = facts.filter(({ heard }) => heard).reduce((latest, next) => (next.at >= latest.at ? next : latest));
    return movements.reduce((sum, { at, change, hasSms, recorded }) => sum + (at > fact.at && (recorded || (hasSms && at <= synced)) ? change : 0), fact.balance);
  };

  function happen() {
    const kind = pick(movements.some((movement) => movement.kind === "salary") ? KINDS.filter((name) => name !== "salary") : KINDS);
    const credit = kind === "salary" || kind === "collect";
    const hasSms = chance(0.75);
    const amount = kind === "salary" ? 50_000 : pick(AMOUNTS) + (!hasSms && (kind === "cash" || kind === "transfer") ? movements.length + 1 : 0);
    const movement: Movement = { id: `m${movements.length}`, kind, at: now, change: credit ? amount : -amount, hasSms, recorded: false };
    movements.push(movement);
    if (movement.hasSms) {
      const since = facts.at(-1)!.at;
      const unseen = movements.filter((other) => other.at > since && !other.hasSms && !other.recorded);
      const cancelsOut = unseen.length > 0 && unseen.reduce((sum, other) => sum + other.change, 0) === 0;
      const stated = chance(0.3) && !cancelsOut;
      const words = {
        shop: `Rs.${amount}.00 debited from a/c XX5678 to VPA shop@y (UPI Ref No ${now}).`,
        repay: `Rs.${amount}.00 debited from a/c XX5678 to VPA ravi@y (UPI Ref No ${now}).`,
        cash: `Rs.${amount}.00 withdrawn from a/c XX5678 at MAIN ROAD ATM. Ref No ${now}.`,
        transfer: `Rs.${amount}.00 debited from a/c XX5678 to a/c XX1111 (UPI Ref No ${now}).`,
        salary: `Rs.${amount}.00 credited to a/c XX5678 ${pick(["by NEFT", "towards SALARY", "from VPA x@y"])}. Ref No ${now}.`,
        collect: `Rs.${amount}.00 credited to a/c XX5678 from VPA asha@y (UPI Ref No ${now}).`,
      };
      w.inbox.push(sms(words[kind] + (stated ? ` Avl bal Rs ${trueBalance(now)}.00` : ""), now));
      messages.set(now, movement);
      if (stated) facts.push({ at: now, balance: trueBalance(now), heard: false });
    }
    note(`${movement.id} ${kind} ${movement.change}${movement.hasSms ? " sms" : ""}${facts.at(-1)?.at === now ? ` bal ${trueBalance(now)}` : ""}`);
  }

  function saveEdit(to: number, edit: BalanceEdit, id: string) {
    const base = w.state().bankAccounts[0];
    const at = new Date(now).toISOString();
    const plan = planMoneySave({ collection: "bankAccounts", item: withBankBalance(base, to, at), base, shown: base, native: false, edit, id, at });
    if (!plan.save || !plan.entry) return undefined;
    w.apply([
      { key: "bankAccounts", item: plan.save },
      { key: "transactions", item: plan.entry },
    ]);
    const after = w.state().bankAccounts[0].balance;
    return () => {
      const current = w.state().bankAccounts[0];
      if (current.balance !== after) return false;
      const when = new Date(now).toISOString();
      const undo = planMoneySave({ collection: "bankAccounts", item: undoBankBalance(current, base), base: current, shown: current, native: false, edit: { source: "manual", undo: true }, id: `${id}-undo`, at: when });
      w.apply([
        { key: "bankAccounts", item: undo.save! },
        { key: "transactions", item: undo.entry! },
      ]);
      return true;
    };
  }

  function record(movement: Movement) {
    const { id, kind, change } = movement;
    const amount = Math.abs(change);
    const on = localDateIso(new Date(movement.at));
    const context = { now: new Date(now), device: "web" as const };
    if (kind === "shop") {
      const spentId = `spent-${id}-${now}`;
      const undo = saveEdit(w.balance()! - amount, { source: "manual", mode: "spent", delta: -amount }, spentId);
      movement.recorded = true;
      recordedAs.set(spentId, movement);
      note(`record ${id} as Spent`);
      undoLast = undo && (() => {
        if (undo()) {
          movement.recorded = false;
          note(`undo Spent ${id}`);
        }
      });
      return;
    }
    if (kind === "salary") w.apply([{ key: "reminders", item: { ...salary, id, date: on } }]);
    if (kind === "repay" || kind === "collect") w.apply([{ key: "debts", item: { ...ravi, id, amount, direction: kind === "repay" ? "i-owe" : "owed-to-me" } }]);
    const answer = { sameAs: [] as string[], notSame: [] as string[], included: [] as string[], notIncluded: [] as string[] };
    const plan = (state: State): FinancePlan => {
      if (kind === "salary") return planReceiveSalary(state, { reminderId: id, receivedOn: on, amount, ...answer }, context);
      if (kind === "repay" || kind === "collect") return planSettleDebt(state, { debtId: id, amount, on, accountId: "a1", ...answer }, context);
      return planTransfer(state, { fromAccountId: "a1", toAccountId: kind === "cash" ? "cash" : "a2", amount, on, ...answer }, context);
    };
    let result = plan(w.state());
    for (let turn = 0; !result.ok && turn < 20; turn++) {
      const { match, statement } = result;
      if (match) (messages.get(Date.parse(match.at)) === movement ? answer.sameAs : answer.notSame).push(match.id);
      else if (statement) (movement.at <= Date.parse(statement.at) ? answer.included : answer.notIncluded).push(statement.accountId);
      else break;
      note(`  form asked ${match ? `same as ${match.at}` : `in balance ${statement!.balance} of ${statement!.at}`}`);
      result = plan(w.state());
    }
    if (!result.ok) throw new Error(result.reason);
    const { saves, receipt } = result;
    w.apply(saves);
    movement.recorded = true;
    const own = receipt.posted.find((posted) => w.state().transactions.find((entry) => entry.id === posted)?.target.id === "a1");
    if (own) recordedAs.set(own, movement);
    note(`record ${id}${own ? "" : " (linked)"}`);
    undoLast = () => {
      w.apply(planUndo(w.state(), receipt, { now: new Date(now), device: "web" }));
      movement.recorded = false;
      note(`undo ${id}`);
    };
  }

  async function sync() {
    if (loseState && !unsettled && chance(0.15)) {
      w.forget();
      note("state lost");
    }
    await w.sync(now);
    synced = now;
    unsettled = false;
    for (const fact of facts) if (fact.at <= now) fact.heard = true;
    note(`sync -> ${w.balance()}`);
  }

  async function answerAll() {
    for (let turn = 0; w.ask() && turn < 50; turn++) {
      const { kind, fingerprint, postingId } = w.ask()!;
      const message = w.sms()!.records.find((entry) => entry.fingerprint === fingerprint)!;
      const posting = recordedAs.get(postingId);
      const yes = kind === "payment" ? messages.get(message.at) === posting : posting!.at <= message.at;
      w.answer(yes);
      unsettled = true;
      note(`answer ${kind} ${postingId} ${yes}`);
      now += MINUTE;
      await sync();
    }
    const want = expected();
    if (w.balance() !== want) throw new Error(`seed ${seed}: Vault ${w.balance()}, want ${want}\n${history.join("\n")}`);
  }

  for (let step = 0; step < 30; step++) {
    now += MINUTE * (1 + Math.floor(random() * (chance(0.15) ? 900 : 60)));
    const action = random();
    const open = movements.filter((movement) => !movement.recorded && (movement.kind !== "shop" || (localDateIso(new Date(movement.at)) === localDateIso(new Date(now)) && movement.at > Math.max(...facts.filter(({ heard }) => heard).map(({ at }) => at)))));
    if (action < 0.35) happen();
    else if (action < 0.6 && open.length) record(pick(open));
    else if (action < 0.66) {
      const to = trueBalance(now);
      const before = facts.length;
      const undo = saveEdit(to, { source: "manual", mode: "set" }, `set-${step}`);
      if (!undo) continue;
      const fact = { at: now, balance: to, heard: true };
      facts.push(fact);
      note(`set balance ${to} (${before})`);
      undoLast = () => {
        if (!undo()) return;
        facts.splice(facts.indexOf(fact), 1);
        note("undo set balance");
      };
    } else if (action < 0.74 && undoLast) {
      undoLast();
      unsettled = true;
      undoLast = undefined;
    } else {
      await sync();
      if (chance(0.7)) await answerAll();
    }
  }
  now += MINUTE;
  await sync();
  await answerAll();
}

const RUNS = Number(process.env.SMS_PROPERTY_RUNS ?? 100);
const KNOWN_LIMIT = 25;

async function failuresOf(options: { loseState?: boolean }, skipped: number[] = []) {
  const failures: string[] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    if (!skipped.includes(seed)) await simulate(seed, options).catch((error: Error) => failures.push(error.message));
  }
  return failures.length ? `${failures.length} of ${RUNS} failed\n${failures.sort((a, b) => a.length - b.length)[0]}` : "";
}

describe("balance after any order of postings, edits, messages, syncs, undos and answers", () => {
  it("matches an independent record of what really happened", async () => {
    expect(await failuresOf({})).toBe("");
  }, 600_000);

  it("still matches when the phone loses its SMS state", async () => {
    expect(await failuresOf({ loseState: true }, [KNOWN_LIMIT])).toBe("");
  }, 600_000);

  it.fails("known limit: losing the SMS state soon after undoing a payment matched to a message", async () => {
    await simulate(KNOWN_LIMIT, { loseState: true });
  });
});
