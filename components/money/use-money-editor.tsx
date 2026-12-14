"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Holding } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import { ADD_KINDS, type AddKind, type MoneyEntry, type MoneySource } from "@/lib/money";
import type { SameAnswer } from "@/lib/finance/history";
import { useFinance } from "@/lib/finance/use-finance";
import { byId } from "@/lib/selectors";
import { todayIso } from "@/lib/format";
import { useVault } from "@/lib/vault-store";
import { toastWithUndo } from "@/components/common/undo-toast";
import { MoneyItemForm } from "@/components/money/money-item-form";
import { MoveMoneyForm } from "@/components/money/move-money-form";

const MOVE_TOAST_ID = "move-money";

type Form = { type: "item"; kinds: AddKind[]; holding?: Holding } | { type: "move" };

export function useMoneyEditor(startAdding = false) {
  const { bankAccounts, holdings, actions } = useVault();
  const router = useRouter();
  const finance = useFinance();
  const addableKinds = ADD_KINDS.filter((kind) => kind !== "cash" || !holdings.some((holding) => holding.kind === "cash"));
  const quickAddKinds: AddKind[] = ["wallet", ...addableKinds.filter((kind) => kind !== "wallet")];
  const [form, setForm] = useState<Form>({ type: "item", kinds: startAdding ? quickAddKinds : addableKinds });
  const [open, setOpen] = useState(startAdding);
  const [session, setSession] = useState(0);
  const [prevStartAdding, setPrevStartAdding] = useState(startAdding);

  useEffect(() => () => void toast.dismiss(MOVE_TOAST_ID), []);

  function openForm(next: Form) {
    setForm(next);
    setSession((value) => value + 1);
    setOpen(true);
  }

  if (startAdding !== prevStartAdding) {
    setPrevStartAdding(startAdding);
    if (startAdding) openForm({ type: "item", kinds: quickAddKinds });
  }

  useEffect(() => {
    if (startAdding && !open) router.replace("/money", { scroll: false });
  }, [startAdding, open, router]);

  function saveItem(item: MoneySource) {
    let message = "Bank account added";
    if (item.type === "bank") {
      actions.save("bankAccounts", { ...item.account, primary: bankAccounts.length === 0 });
    } else if (item.type === "card") {
      actions.save("creditCards", item.card);
      message = `${item.card.nickname} added`;
    } else {
      message = `${item.holding.name} ${byId(holdings, item.holding.id) ? "saved" : "added"}`;
      actions.save("holdings", item.holding);
    }
    setOpen(false);
    haptic("success");
    toast.success(message);
  }

  async function move(from: MoneyEntry, to: MoneyEntry, amount: number, answer: SameAnswer) {
    const result = await finance.transfer({ fromAccountId: from.id, toAccountId: to.id, amount, on: todayIso(), ...answer });
    if (!result.ok) {
      toast.error(result.reason, { id: MOVE_TOAST_ID });
      return;
    }
    setOpen(false);
    haptic("success");
    if (result.duplicate) toast.info("That transfer is already recorded", { id: MOVE_TOAST_ID });
    else toast.success(`Moved from ${from.title} to ${to.title}`, { id: MOVE_TOAST_ID, action: { label: "Undo", onClick: result.undo } });
  }

  const overlays = (
    <>
      {form.type === "item" && (
        <MoneyItemForm key={session} open={open} onOpenChange={setOpen} holding={form.holding} kinds={form.kinds} onSave={saveItem} />
      )}
      {form.type === "move" && <MoveMoneyForm key={session} open={open} onOpenChange={setOpen} onMove={move} />}
    </>
  );

  return {
    overlays,
    add: (kinds: AddKind[] = addableKinds) => openForm({ type: "item", kinds }),
    move: () => openForm({ type: "move" }),
    edit: ({ source }: MoneyEntry) => {
      if (source.type === "holding") openForm({ type: "item", kinds: [source.holding.kind], holding: source.holding });
    },
    requestDelete: ({ source }: MoneyEntry) => {
      if (source.type !== "holding") return;
      const undo = actions.remove("holdings", source.holding.id);
      toastWithUndo(`${source.holding.name} deleted`, undo);
    },
  };
}
