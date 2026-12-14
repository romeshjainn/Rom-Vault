import type { CreditCard } from "@/lib/types";
import { getCardBills, isOpenBill, lastPaymentDueDate, type BillTone } from "@/lib/card-bills";
import { owedOf } from "@/lib/credit-cards";

export type CardDues = {
  kind: "due" | "owed" | "clear";
  amount: number;
  tone: BillTone;
  autopay: boolean;
  lastDue?: string;
};

export function cardDues(card: CreditCard, today: string): CardDues {
  const open = getCardBills(card, today).find(isOpenBill);
  const base = { autopay: Boolean(card.autopay), lastDue: lastPaymentDueDate(card, today) };
  if (open?.amount !== undefined && open.amount > 0) return { ...base, kind: "due", amount: open.amount, tone: open.tone };
  const owed = owedOf(card);
  if (owed > 0) return { ...base, kind: "owed", amount: owed, tone: open?.tone ?? "idle" };
  return { ...base, kind: "clear", amount: 0, tone: "paid" };
}

export function duesWord(dues: CardDues, overdue: boolean) {
  if (dues.kind === "clear") return "No dues";
  if (overdue) return "overdue";
  return dues.kind === "due" ? "due" : "owed";
}
