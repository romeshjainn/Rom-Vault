import Link from "next/link";
import { ChevronRight, CreditCard, ListPlus, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BankAccount, DebitCard } from "@/lib/types";
import { getCardExpiry, networkLabels, type CardFace } from "@/lib/cards";
import { expiryTextClass } from "@/lib/format";
import { accountLabel } from "@/lib/selectors";
import { Badge } from "@/components/ui/badge";
import { BankMark } from "@/components/cards/bank-mark";
import { CardControlsDetails } from "@/components/cards/card-controls-details";
import { CardActions } from "@/components/cards/card-actions";
import { CopyField } from "@/components/common/copy-field";
import { STRIP_PANEL_ID, stripTabId } from "@/components/common/selectable-strip";
import { RelatedItemsSection } from "@/components/relations/related-items-section";

type DebitCardDetailsProps = {
  card: DebitCard;
  face: CardFace;
  name: string;
  account?: BankAccount;
  onEdit: () => void;
  onDelete: () => void;
};

export function DebitCardDetails({ card, face, name, account, onEdit, onDelete }: DebitCardDetailsProps) {
  const expiry = getCardExpiry(card.expiry);

  return (
    <div
      id={STRIP_PANEL_ID}
      role="tabpanel"
      aria-labelledby={stripTabId(card.id)}
      className="space-y-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
    >
      <section aria-label="Card details" className="rounded-xl border bg-card shadow-card">
        <div className="flex items-center gap-2 px-4 pt-4 md:px-5">
          <h2 className="truncate text-base font-semibold tracking-tight">{name}</h2>
          {expiry && expiry.tone !== "valid" && (
            <Badge variant="outline" className={cn("shrink-0", expiryTextClass[expiry.tone])}>
              {expiry.label}
            </Badge>
          )}
        </div>
        <p className="px-4 pt-1 text-xs text-muted-foreground md:px-5">Tap the card to see its number, CVV and PIN</p>
        <dl className="divide-y px-4 py-2 md:px-5">
          <div className="divide-y">
            <CopyField label="Expiry" value={card.expiry} mono />
          </div>
        </dl>

        <div className="border-t p-2 md:px-3">
          {account ? (
            <Link
              href={`/bank-accounts?id=${account.id}`}
              className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <BankMark bank={account.bank} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted-foreground">Linked account</span>
                <span className="block truncate font-mono text-sm font-medium tabular-nums">{accountLabel(account)}</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          ) : (
            <p className="flex min-h-14 items-center px-2 text-sm text-muted-foreground">Linked account was removed</p>
          )}
        </div>
        <CardActions face={face} name={name} onEdit={onEdit} onDelete={onDelete} className="border-t p-3 md:px-5" />
      </section>

      <div className="divide-y rounded-xl border bg-card shadow-card">
        <section aria-labelledby="dc-card" className="space-y-2 px-4 py-4 md:px-5">
          <h3 id="dc-card" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <CreditCard className="size-4 text-muted-foreground" aria-hidden />
            Card type
          </h3>
          <dl className="grid grid-cols-2 gap-x-4">
            <CopyField label="Network" value={networkLabels[card.network]} copyable={false} />
            <CopyField label="Card type" value={card.tier} copyable={false} />
          </dl>
        </section>

        <section aria-labelledby="dc-controls" className="space-y-2 px-4 py-4 md:px-5">
          <h3 id="dc-controls" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
            Controls and limits
          </h3>
          <CardControlsDetails card={card} />
        </section>

        {card.customFields.length > 0 && (
          <section aria-labelledby="dc-custom" className="space-y-2 px-4 py-4 md:px-5">
            <h3 id="dc-custom" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <ListPlus className="size-4 text-muted-foreground" aria-hidden />
              Custom fields
            </h3>
            <dl className="divide-y">
              {card.customFields.map((field) => (
                <CopyField key={field.id} label={field.label} value={field.value} />
              ))}
            </dl>
          </section>
        )}

        <RelatedItemsSection
          hideImplicit={["bankAccounts"]}
          item={{ collection: "debitCards", id: card.id }}
          title="Related items"
          className="px-4 py-4 md:px-5"
        />
      </div>
    </div>
  );
}
