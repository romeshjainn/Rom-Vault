import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { entriesTotal, type MoneyEntry } from "@/lib/money";
import { CategoryTag, type CategoryTagType } from "@/components/money/category-tag";
import { Amount } from "@/components/money/amount";
import { MoneyRow } from "@/components/money/money-row";

type MoneySectionProps = {
  id: string;
  label: string;
  icon: LucideIcon;
  tint: string;
  entries: MoneyEntry[];
  emptyText: string;
  show: boolean;
  onEdit?: (entry: MoneyEntry) => void;
  onDelete?: (entry: MoneyEntry) => void;
  onOpen?: (entry: MoneyEntry) => void;
  tag?: CategoryTagType;
  footer?: React.ReactNode;
  children?: React.ReactNode;
};

export function MoneySection({ id, label, icon: Icon, tint, entries, emptyText, show, onEdit, onDelete, onOpen, tag, footer, children }: MoneySectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4 md:pl-5">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg bg-current/10", tint)}>
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <h2 id={`${id}-heading`} className="text-sm leading-tight font-semibold tracking-tight">
            {label}
          </h2>
          {tag && <CategoryTag type={tag} />}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {entries.length > 0 && <Amount value={entriesTotal(entries)} show={show} className="text-sm font-semibold whitespace-nowrap" />}
          <span className="flex size-11 items-center justify-center md:size-9">{children}</span>
        </span>
      </div>
      {entries.length > 0 ? (
        <ul className="divide-y border-t">
          {entries.map((entry) => (
            <MoneyRow key={entry.id} entry={entry} show={show} onEdit={onEdit} onDelete={onDelete} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <p className="border-t px-4 py-4 text-sm text-muted-foreground md:px-5">{emptyText}</p>
      )}
      {footer}
    </section>
  );
}
