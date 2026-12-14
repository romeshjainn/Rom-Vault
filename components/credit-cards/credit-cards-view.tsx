"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard as CardIcon, Plus, SearchX } from "lucide-react";
import { toast } from "sonner";
import type { CardNetwork, CreditCard } from "@/lib/types";
import { plural } from "@/lib/format";
import { owedOf } from "@/lib/credit-cards";
import { sumMoney } from "@/lib/money";
import { byId } from "@/lib/selectors";
import { withBillingDays } from "@/lib/card-bills";
import { haptic } from "@/lib/haptics";
import { useSettled } from "@/lib/use-settled";
import { useVault, useTrackAccess } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/common/filter-chip";
import { toastWithUndo } from "@/components/common/undo-toast";
import { EmptyState } from "@/components/common/empty-state";
import { CreditCardCarousel } from "@/components/credit-cards/credit-card-carousel";
import { CreditCardDetails } from "@/components/credit-cards/credit-card-details";
import { CreditCardFormSheet } from "@/components/credit-cards/credit-card-form-sheet";
import { CardKindSwitch } from "@/components/cards/card-kind-switch";
import { useCardReveal } from "@/components/cards/use-card-reveal";
import { useBillActions } from "@/components/credit-cards/use-bill-actions";
import { Amount } from "@/components/money/amount";
import { useShowAmounts } from "@/components/money/use-show-amounts";
import { AmountsToggle } from "@/components/money/amounts-toggle";

type CreditCardsViewProps = { initialId?: string; startAdding?: boolean };

type NetworkFilter = "all" | "visa" | "mastercard" | "rupay" | "amex" | "other";

const NETWORK_FILTERS: { id: NetworkFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "visa", label: "Visa" },
  { id: "mastercard", label: "Mastercard" },
  { id: "rupay", label: "RuPay" },
  { id: "amex", label: "Amex" },
  { id: "other", label: "Other" },
];

const NAMED_NETWORKS: CardNetwork[] = ["visa", "mastercard", "rupay", "amex"];

function matchesFilter(card: CreditCard, filter: NetworkFilter) {
  if (filter === "all") return true;
  if (filter === "other") return !card.network || !NAMED_NETWORKS.includes(card.network);
  return card.network === filter;
}

export function CreditCardsView({ initialId, startAdding = false }: CreditCardsViewProps) {
  const { creditCards: cards, bankAccounts, actions } = useVault();
  const router = useRouter();
  const billing = useBillActions();
  const [showAmounts] = useShowAmounts();
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const [prevInitialId, setPrevInitialId] = useState(initialId);
  const [filter, setFilter] = useState<NetworkFilter>("all");
  const reveal = useCardReveal("creditCards");
  const [formOpen, setFormOpen] = useState(startAdding);
  const [prevStartAdding, setPrevStartAdding] = useState(startAdding);
  const [editing, setEditing] = useState<CreditCard | undefined>();

  if (initialId !== prevInitialId) {
    setPrevInitialId(initialId);
    if (initialId) {
      setSelectedId(initialId);
      setFilter("all");
    }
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

  const withDues = cards.filter((card) => owedOf(card) > 0).length;
  const shown = cards.filter((card) => matchesFilter(card, filter));
  const selected = byId(shown, selectedId) ?? shown[0];
  const settledId = useSettled(selected?.id);
  useTrackAccess("creditCards", settledId === selected?.id ? settledId : undefined);

  function select(id: string) {
    setSelectedId(id);
    reveal.hide();
  }

  function chooseFilter(next: NetworkFilter) {
    setFilter(next);
    reveal.hide();
  }

  function openForm(card?: CreditCard) {
    setEditing(card);
    setFormOpen(true);
  }

  function handleSave(card: CreditCard) {
    actions.save("creditCards", editing ? withBillingDays(editing, card) : card);
    if (!matchesFilter(card, filter)) setFilter("all");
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

  if (cards.length === 0) {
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
              <Amount value={sumMoney(cards.map(owedOf))} show={showAmounts} className="font-semibold text-foreground" /> owed across{" "}
              {plural(cards.length, "card")}
              {withDues > 0 && ` · ${withDues} with dues`}
            </p>
            <AmountsToggle className="max-sm:-mr-2" />
            <Button variant="outline" className="ml-2 h-11 px-3 max-md:hidden md:h-9" onClick={() => openForm()}>
              <Plus aria-hidden />
              Add card
            </Button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by network"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0"
        >
          {NETWORK_FILTERS.map(({ id, label }) => (
            <FilterChip key={id} active={filter === id} onClick={() => chooseFilter(id)}>
              {label}
            </FilterChip>
          ))}
        </div>

        {selected ? (
          <>
            <section aria-label="Credit cards" className="min-w-0">
              <CreditCardCarousel cards={shown} selectedId={selected.id} reveal={reveal} showAmounts={showAmounts} onSelect={select} />
            </section>

            <CreditCardDetails
              key={selected.id}
              card={selected}
              autopayAccount={selected.autopay ? byId(bankAccounts, selected.autopayAccountId) : undefined}
              showAmounts={showAmounts}
              onEdit={() => openForm(selected)}
              onMarkPaid={(statement) => billing.markPaid(selected, statement)}
              onEditBill={(statement) => billing.editBill(selected, statement)}
              onDelete={() => requestDelete(selected)}
            />
          </>
        ) : (
          <EmptyState icon={SearchX} title="No cards on this network" description="None of your credit cards use the selected network.">
            <Button variant="outline" className="h-11 px-4 md:h-9" onClick={() => chooseFilter("all")}>
              Show all cards
            </Button>
          </EmptyState>
        )}
      </div>
      {overlays}
    </>
  );
}
