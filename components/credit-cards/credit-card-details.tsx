"use client";

import Link from "next/link";
import {
  Check,
  CircleCheck,
  ClipboardCopy,
  Copy,
  CreditCard as CardIcon,
  Eye,
  EyeOff,
  Gift,
  History,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  ReceiptText,
  Repeat,
  Share2,
  StickyNote,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { BankAccount, CardStatement, CreditCard } from "@/lib/types";
import { expiryTextClass, formatDate, formatShortDate } from "@/lib/format";
import { billToneClass, getCardBills, isOpenBill, statementsOf } from "@/lib/card-bills";
import { useToday } from "@/lib/use-today";
import { copyText, useCopy } from "@/lib/use-copy";
import { cardDetailsText, creditCardFace, getCardExpiry, networkLabels } from "@/lib/cards";
import { accountLabel } from "@/lib/selectors";
import { amount, annualFeeLabel, nextDateForDay, ordinal } from "@/lib/credit-cards";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useVault } from "@/lib/vault-store";
import { CvvValue } from "@/components/cards/cvv-value";
import { CopyField } from "@/components/common/copy-field";
import { DetailAccordion, DetailAccordionSection } from "@/components/common/detail-accordion";
import { STRIP_PANEL_ID, stripTabId } from "@/components/common/selectable-strip";
import { RelatedItemsSection } from "@/components/relations/related-items-section";
import { CardUsage } from "@/components/credit-cards/card-usage";
import { BalanceHistory } from "@/components/money/balance-history";

type CreditCardDetailsProps = {
  card: CreditCard;
  autopayAccount?: BankAccount;
  showAmounts: boolean;
  revealed: boolean;
  onRevealedChange: (revealed: boolean) => void;
  onEdit: () => void;
  onMarkPaid: (statement?: CardStatement) => void;
  onEditBill: (statement?: CardStatement) => void;
  onDelete: () => void;
};

export function CreditCardDetails({
  card,
  autopayAccount,
  showAmounts,
  revealed,
  onRevealedChange,
  onEdit,
  onMarkPaid,
  onEditBill,
  onDelete,
}: CreditCardDetailsProps) {
  const face = creditCardFace(card);
  const expiry = getCardExpiry(card.expiry);
  const bills = getCardBills(card, useToday());
  const statements = statementsOf(card);
  const history = card.balanceHistory ?? [];
  const digits = card.number.replace(/\D/g, "");
  const summary = cardDetailsText(face, card.nickname);
  const { copied, copy } = useCopy();
  const { maskByDefault } = useVault().preferences;

  async function share() {
    if (navigator.share) {
      await navigator.share({ title: card.nickname, text: summary }).catch(() => undefined);
      return;
    }
    await copyText(summary, "Card summary");
  }

  return (
    <div
      id={STRIP_PANEL_ID}
      role="tabpanel"
      aria-labelledby={stripTabId(card.id)}
      className="space-y-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
    >
      <section aria-label={`${card.nickname} quick access`} className="overflow-hidden rounded-xl border bg-card shadow-card">
        <div className="flex flex-wrap items-center gap-2 p-2">
          <div className="grid basis-full grid-cols-2 gap-2 sm:flex sm:basis-auto">
            {maskByDefault && (
              <Button
                variant="secondary"
                className="h-11 px-3 md:h-9"
                aria-pressed={revealed}
                disabled={!digits}
                onClick={() => onRevealedChange(!revealed)}
              >
                {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                {revealed ? "Hide number" : "Show number"}
              </Button>
            )}
            <Button variant="secondary" className="h-11 px-3 md:h-9" disabled={!digits} onClick={() => copy(digits, "Card number")}>
              {copied ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
              Copy number
            </Button>
          </div>
          <div className="flex h-11 min-w-0 items-center gap-2 rounded-md bg-secondary pl-3 max-sm:flex-1 md:h-9">
            <span className="text-sm text-muted-foreground">CVV</span>
            <div className="min-w-0 flex-1">
              <CvvValue value={card.cvv} />
            </div>
          </div>
          {expiry && expiry.tone !== "valid" && (
            <Badge variant="outline" className={cn("shrink-0", expiryTextClass[expiry.tone])}>
              {expiry.label}
            </Badge>
          )}
          <div className="ml-auto flex shrink-0">
            <Button variant="ghost" size="icon" className="size-11 text-muted-foreground hover:text-foreground md:size-9" aria-label={`Edit ${card.nickname}`} onClick={onEdit}>
              <Pencil aria-hidden />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-11 text-muted-foreground hover:text-foreground md:size-9" aria-label={`More actions for ${card.nickname}`}>
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuItem className="min-h-11 md:min-h-8" onSelect={() => copyText(summary, "Card summary")}>
                  <ClipboardCopy aria-hidden />
                  Copy summary
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 md:min-h-8" onSelect={share}>
                  <Share2 aria-hidden />
                  Share summary
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 md:min-h-8" variant="destructive" onSelect={onDelete}>
                  <Trash2 aria-hidden />
                  Delete card
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="space-y-4 border-t px-4 py-4 md:px-5">
          <ul className="space-y-4">
            {bills.map((bill) => {
              const open = isOpenBill(bill);
              const { statement } = bill;
              const primary = (open && statement) || (bill.tone === "idle" && card.outstanding > 0);
              return (
                <li key={bill.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <div className="min-w-0">
                    {open && (
                      <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                        {bill.amount === undefined ? <span className="font-sans text-sm font-medium text-muted-foreground">Bill amount not added</span> : amount(bill.amount, showAmounts)}
                      </p>
                    )}
                    <p className={cn("mt-0.5 flex items-center gap-1 text-sm font-medium", billToneClass[bill.tone])}>
                      {bill.tone === "autopay" && <Repeat className="size-3.5" aria-hidden />}
                      {bill.tone === "paid" && <CircleCheck className="size-3.5" aria-hidden />}
                      {bill.dueDate ? `${bill.label}, ${formatShortDate(bill.dueDate)}` : bill.label}
                    </p>
                    {bill.carried && <p className="mt-0.5 text-xs text-destructive">{formatShortDate(bill.carried.statementDate)} bill not paid</p>}
                  </div>
                  <div className={cn("flex gap-2", primary && "max-sm:w-full")}>
                    {open && statement && (
                      <Button className="h-11 px-3 max-sm:flex-1 md:h-9" onClick={() => onMarkPaid(statement)}>
                        <CircleCheck aria-hidden />
                        Mark paid
                      </Button>
                    )}
                    {bill.tone === "idle" && card.outstanding > 0 && (
                      <Button variant="outline" className="h-11 px-3 max-sm:flex-1 md:h-9" onClick={() => onMarkPaid()}>
                        <CircleCheck aria-hidden />
                        Clear amount owed
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      className="h-11 px-3 text-muted-foreground hover:text-foreground md:h-9"
                      onClick={() => onEditBill(statement)}
                    >
                      {statement ? <Pencil aria-hidden /> : <Plus aria-hidden />}
                      {statement ? "Edit bill" : "Add bill"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <CardUsage card={card} show={showAmounts} />
        </div>
      </section>

      <Accordion type="single" collapsible className="rounded-xl border bg-card px-4 shadow-card md:px-5">
        <AccordionItem value="more">
          <AccordionTrigger className="min-h-12 items-center py-3 hover:no-underline">More details</AccordionTrigger>
          <AccordionContent className="pb-2">
            <DetailAccordion className="rounded-none border-0 border-t bg-transparent px-0">
              <DetailAccordionSection value="billing" title="Billing" icon={ReceiptText} meta={card.autopay ? "Autopay on" : undefined}>
                <dl className="divide-y">
                  <div className="grid grid-cols-2 gap-x-4">
                    <CopyField
                      label="Statement date"
                      value={card.statementDay === undefined ? undefined : `${ordinal(card.statementDay)}, next ${formatShortDate(nextDateForDay(card.statementDay))}`}
                      copyable={false}
                    />
                    <CopyField label="Payment due" value={card.dueDay === undefined ? undefined : `${ordinal(card.dueDay)} of the month`} copyable={false} />
                  </div>
                  <CopyField label="Minimum due" value={card.minimumDue > 0 ? amount(card.minimumDue, showAmounts) : "Not added"} copyable={false} />
                  <div className="flex min-h-12 flex-col justify-center py-2">
                    <dt className="text-xs text-muted-foreground">Autopay</dt>
                    <dd className="mt-0.5 truncate text-sm font-medium">
                      {!card.autopay ? (
                        "Off"
                      ) : autopayAccount ? (
                        <>
                          From{" "}
                          <Link
                            href={`/bank-accounts?id=${autopayAccount.id}`}
                            className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            {accountLabel(autopayAccount)}
                          </Link>
                        </>
                      ) : (
                        "On, account not set"
                      )}
                    </dd>
                  </div>
                </dl>
              </DetailAccordionSection>

              {statements.length > 0 && (
                <DetailAccordionSection value="bills" title="Bill history" icon={ReceiptText} meta={statements.length}>
                  <ul className="divide-y">
                    {statements.map((statement) => (
                      <li key={statement.id}>
                        <button
                          type="button"
                          onClick={() => onEditBill(statement)}
                          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-sm py-2 text-left outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="sr-only">Edit bill</span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">{formatDate(statement.statementDate)}</span>
                            <span className={cn("block text-xs", statement.paidOn ? "text-success" : "text-muted-foreground")}>
                              {statement.paidOn
                                ? `Paid ${formatShortDate(statement.paidOn)}`
                                : statement.amount > 0
                                  ? `Not paid, due ${formatShortDate(statement.dueDate)}`
                                  : "Nothing to pay"}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-sm tabular-nums">{amount(statement.amount, showAmounts)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </DetailAccordionSection>
              )}

              {history.length > 0 && (
                <DetailAccordionSection value="history" title="Balance history" icon={History} meta={history.length}>
                  <BalanceHistory history={history} show={showAmounts} />
                </DetailAccordionSection>
              )}

              <DetailAccordionSection value="benefits" title="Benefits" icon={Gift}>
                <dl className="grid grid-cols-2 gap-x-4">
                  <CopyField label="Rewards" value={card.rewards} copyable={false} />
                  <CopyField label="Annual fee" value={annualFeeLabel(card.annualFee)} copyable={false} />
                </dl>
              </DetailAccordionSection>

              <DetailAccordionSection value="card" title="Card type and holder" icon={CardIcon}>
                <dl className="divide-y">
                  <CopyField label="Cardholder name" value={card.holder} />
                  <div className="grid grid-cols-3 gap-x-4">
                    <CopyField label="Network" value={card.network && networkLabels[card.network]} copyable={false} />
                    <CopyField label="Card type" value={card.tier} copyable={false} />
                    <CopyField label="Contactless" value={card.contactless ? "Yes" : "No"} copyable={false} />
                  </div>
                </dl>
              </DetailAccordionSection>

              {card.customFields.length > 0 && (
                <DetailAccordionSection value="custom" title="Custom fields" icon={ListPlus} meta={card.customFields.length}>
                  <dl className="divide-y">
                    {card.customFields.map((field) => (
                      <CopyField key={field.id} label={field.label} value={field.value} />
                    ))}
                  </dl>
                </DetailAccordionSection>
              )}

              {card.notes && (
                <DetailAccordionSection value="notes" title="Notes" icon={StickyNote}>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{card.notes}</p>
                </DetailAccordionSection>
              )}
            </DetailAccordion>

            <RelatedItemsSection
              hideImplicit={["bankAccounts"]}
              item={{ collection: "creditCards", id: card.id }}
              title="Related items"
              className="border-t pt-4 pb-2"
            />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
