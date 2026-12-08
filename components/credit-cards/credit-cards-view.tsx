"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard as CardIcon, Plus } from "lucide-react";
import { toast } from "sonner";
import type { CreditCard } from "@/lib/types";
import { plural } from "@/lib/format";
import { sumMoney } from "@/lib/money";
import { byId } from "@/lib/selectors";
import { withBillingDays } from "@/lib/card-bills";
import { haptic } from "@/lib/haptics";
import { useAutoHide } from "@/lib/use-auto-hide";
import { useSettled } from "@/lib/use-settled";
import { useVault, useTrackAccess } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { toastWithUndo } from "@/components/common/undo-toast";
import { EmptyState } from "@/components/common/empty-state";
import { CreditCardCarousel } from "@/components/credit-cards/credit-card-carousel";
import { CreditCardDetails } from "@/components/credit-cards/credit-card-details";
import { CreditCardFormSheet } from "@/components/credit-cards/credit-card-form-sheet";
import { CardKindSwitch } from "@/components/cards/card-kind-switch";
import { useBillActions } from "@/components/credit-cards/use-bill-actions";
import { Amount } from "@/components/money/amount";
import { useShowAmounts } from "@/components/money/use-show-amounts";
import { AmountsToggle } from "@/components/money/amounts-toggle";

type CreditCardsViewProps = { initialId?: string; startAdding?: boolean };

export function CreditCardsView({ initialId, startAdding = false }: CreditCardsViewProps) {
  const { creditCards: cards, bankAccounts, actions } = useVault();
  const router = useRouter();
  const billing = useBillActions();
  const [showAmounts] = useShowAmounts();
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const [prevInitialId, setPrevInitialId] = useState(initialId);
  const [revealed, setRevealed] = useState<{ id: string; number: string } | undefined>();
  const revealing = useRef<string | undefined>(undefined);
  useAutoHide(revealed !== undefined, () => setRevealed(undefined));
  const [formOpen, setFormOpen] = useState(startAdding);
  const [prevStartAdding, setPrevStartAdding] = useState(startAdding);
  const [editing, setEditing] = useState<CreditCard | undefined>();

  if (initialId !== prevInitialId) {
    setPrevInitialId(initialId);
    if (initialId) setSelectedId(initialId);
  }
  if (startAdding !== prevStartAdding) {
    setPrevStartAdding(startAdding);
    if (startAdding) {
      setEditing(undefined);
      setFormOpen(true);
    }
  }

  useEffect(() => {
    if (startAdding && !formOpen) router.replace("/credit-cards", { scroll: false });
  }, [startAdding, formOpen, router]);

  const selected = byId(cards, selectedId) ?? cards[0];
  const settledId = useSettled(selected?.id);
  useTrackAccess("creditCards", settledId === selected?.id ? settledId : undefined);

  function select(id: string) {
    setSelectedId(id);
    revealing.current = undefined;
    setRevealed(undefined);
  }

  function revealNumber(card: CreditCard) {
    const failed = () => toast.error("Couldn't open the card number", { description: "Unlock your vault and try again." });
    revealing.current = card.id;
    actions.reveal("creditCards", card.id).then((full) => {
      if (revealing.current !== card.id) return;
      if (full?.number) setRevealed({ id: card.id, number: full.number });
      else failed();
    }, failed);
  }

  function openForm(card?: CreditCard) {
    setEditing(card);
    setFormOpen(true);
  }

  function handleSave(card: CreditCard) {
    actions.save("creditCards", editing ? withBillingDays(editing, card) : card);
    select(card.id);
    setFormOpen(false);
    haptic("success");
    toast.success(editing ? `${card.nickname} saved` : `${card.nickname} added`);
  }

  function requestDelete(card: CreditCard) {
    const undo = actions.remove("creditCards", card.id);
    toastWithUndo(`${card.nickname} deleted`, undo);
  }

  const overlays = (
    <>
      {billing.overlay}
      <CreditCardFormSheet open={formOpen} onOpenChange={setFormOpen} card={editing} onSave={handleSave} />
    </>
  );

  if (!selected) {
    return (
      <div className="space-y-4">
        <CardKindSwitch />
        <EmptyState
          icon={CardIcon}
          title="No credit cards yet"
          description="Add a card with just its name and what you owe. Available credit is worked out for you."
        >
          <Button className="h-11 px-4 md:h-9" onClick={() => openForm()}>
            <Plus aria-hidden />
            Add credit card
          </Button>
        </EmptyState>
        {overlays}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4 md:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="w-full sm:w-auto">
            <CardKindSwitch />
          </div>
          <div className="flex min-w-0 items-center gap-1 max-sm:w-full max-sm:justify-between">
            <p className="min-w-0 text-sm text-muted-foreground">
              <Amount value={sumMoney(cards.map((card) => card.outstanding))} show={showAmounts} className="font-semibold text-foreground" /> owed across{" "}
              {plural(cards.length, "card")}
            </p>
            <AmountsToggle className="max-sm:-mr-2" />
            <Button variant="outline" className="ml-2 h-11 px-3 max-md:hidden md:h-9" onClick={() => openForm()}>
              <Plus aria-hidden />
              Add card
            </Button>
          </div>
        </div>

        <section aria-label="Credit cards" className="min-w-0">
          <CreditCardCarousel cards={cards} selectedId={selected.id} revealed={revealed} onSelect={select} />
        </section>

        <CreditCardDetails
          key={selected.id}
          card={selected}
          autopayAccount={selected.autopay ? byId(bankAccounts, selected.autopayAccountId) : undefined}
          showAmounts={showAmounts}
          revealed={revealed?.id === selected.id}
          onRevealedChange={(show) => (show ? revealNumber(selected) : setRevealed(undefined))}
          onEdit={() => openForm(selected)}
          onMarkPaid={(statement) => billing.markPaid(selected, statement)}
          onEditBill={(statement) => billing.editBill(selected, statement)}
          onDelete={() => requestDelete(selected)}
        />
      </div>
      {overlays}
    </>
  );
}
