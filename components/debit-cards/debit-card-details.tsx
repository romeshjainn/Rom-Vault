import { useCallback } from "react";
import Link from "next/link";
import { ChevronRight, CreditCard, Gauge, ListPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BankAccount, DebitCard } from "@/lib/types";
import { getCardExpiry, networkLabels, type CardFace } from "@/lib/cards";
import { expiryTextClass, formatInr } from "@/lib/format";
import { accountLabel } from "@/lib/selectors";
import { useVault } from "@/lib/vault-store";
import { Badge } from "@/components/ui/badge";
import { BankMark } from "@/components/cards/bank-mark";
import { CardActions } from "@/components/cards/card-actions";
import { CopyField } from "@/components/common/copy-field";
import { MaskedValue } from "@/components/common/masked-value";
import { DetailAccordion, DetailAccordionSection } from "@/components/common/detail-accordion";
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-col justify-center py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 min-w-0">{children}</dd>
    </div>
  );
}

export function DebitCardDetails({ card, face, name, account, onEdit, onDelete }: DebitCardDetailsProps) {
  const expiry = getCardExpiry(card.expiry);
  const hasLimits = card.atmLimit != null || card.posLimit != null;
  const { actions } = useVault();
  const revealNumber = useCallback(() => actions.reveal("debitCards", card.id).then((item) => item?.number ?? null), [actions, card.id]);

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
        <dl className="divide-y px-4 py-2 md:px-5">
          <Row label="Card number">
            <MaskedValue value={card.number} label="card number" reveal={revealNumber} />
          </Row>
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

      <h3 className="pt-1 text-sm font-semibold tracking-tight">More details</h3>

      <DetailAccordion>
        <DetailAccordionSection value="card" title="Card type" icon={CreditCard} meta={networkLabels[card.network]}>
          <dl className="grid grid-cols-3 gap-x-4">
            <CopyField label="Network" value={networkLabels[card.network]} copyable={false} />
            <CopyField label="Card type" value={card.tier} copyable={false} />
            <CopyField label="Contactless" value={card.contactless ? "On" : "Off"} copyable={false} />
          </dl>
        </DetailAccordionSection>
        {hasLimits && (
          <DetailAccordionSection value="limits" title="Daily limits" icon={Gauge}>
            <dl className="grid grid-cols-2 gap-x-4">
              <CopyField label="ATM withdrawal" value={card.atmLimit != null ? formatInr(card.atmLimit) : undefined} mono copyable={false} />
              <CopyField label="Shopping & online" value={card.posLimit != null ? formatInr(card.posLimit) : undefined} mono copyable={false} />
            </dl>
          </DetailAccordionSection>
        )}
        {card.customFields.length > 0 && (
          <DetailAccordionSection value="custom" title="Custom fields" icon={ListPlus} meta={card.customFields.length}>
            <dl className="divide-y">
              {card.customFields.map((field) => (
                <CopyField key={field.id} label={field.label} value={field.value} />
              ))}
            </dl>
          </DetailAccordionSection>
        )}
      </DetailAccordion>

      <RelatedItemsSection
        hideImplicit={["bankAccounts"]}
        item={{ collection: "debitCards", id: card.id }}
        title="Related items"
        className="rounded-xl border bg-card p-4 shadow-card md:p-5"
      />
    </div>
  );
}
