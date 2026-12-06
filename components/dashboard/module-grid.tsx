import Link from "next/link";
import {
  BookUser,
  CalendarDays,
  CarFront,
  CreditCard,
  Files,
  Landmark,
  LockKeyhole,
  PiggyBank,
  Plus,
  Share2,
  StickyNote,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { moduleNavItems, type NavItem } from "@/lib/nav";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { DashboardSection } from "@/components/dashboard/dashboard-section";

type ModuleGridProps = { counts: Record<string, number>; className?: string };

const ORDER = [
  "/passwords",
  "/documents",
  "/bank-accounts",
  "/credit-cards",
  "/debit-cards",
  "/money",
  "/notes/dates",
  "/vehicle",
  "/notes",
  "/emails-mobile",
  "/shared",
];

const APP_STYLE: Record<string, { icon: LucideIcon; tint: string }> = {
  "/passwords": { icon: LockKeyhole, tint: "text-cat-password" },
  "/documents": { icon: Files, tint: "text-cat-document" },
  "/bank-accounts": { icon: Landmark, tint: "text-cat-bank" },
  "/credit-cards": { icon: CreditCard, tint: "text-cat-card" },
  "/debit-cards": { icon: WalletCards, tint: "text-cat-insurance" },
  "/money": { icon: PiggyBank, tint: "text-cat-medical" },
  "/notes/dates": { icon: CalendarDays, tint: "text-cat-bill" },
  "/vehicle": { icon: CarFront, tint: "text-cat-vehicle" },
  "/notes": { icon: StickyNote, tint: "text-cat-note" },
  "/emails-mobile": { icon: BookUser, tint: "text-cat-contact" },
  "/shared": { icon: Share2, tint: "text-cat-identity" },
};

const rank = (href: string) => (ORDER.includes(href) ? ORDER.indexOf(href) : ORDER.length);
const modules = [...moduleNavItems].sort((a, b) => rank(a.href) - rank(b.href));

const tileClass =
  "press group flex w-full flex-col items-center gap-1.5 rounded-xl p-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring";
const iconClass =
  "relative flex size-14 items-center justify-center rounded-2xl shadow-card transition-transform duration-150 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 md:size-16";
const labelClass = "line-clamp-2 text-xs leading-tight font-semibold md:text-[13px]";

function ModuleTile({ item, count }: { item: NavItem; count?: number }) {
  const style = APP_STYLE[item.href];
  const Icon = style?.icon ?? item.icon;
  return (
    <Link href={item.href} aria-label={count === undefined ? item.label : `${item.label}, ${count}`} className={tileClass}>
      <span className={cn(iconClass, "bg-current/30 ring-1 ring-current/35 shadow-none", style?.tint ?? item.tint)}>
        <Icon className="size-6 md:size-7" strokeWidth={2} aria-hidden />
        {count !== undefined && count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-[11px] font-bold text-background tabular-nums ring-2 ring-background">
            {count}
          </span>
        )}
      </span>
      <span className={labelClass}>{item.label}</span>
    </Link>
  );
}

export function ModuleGrid({ counts, className }: ModuleGridProps) {
  return (
    <DashboardSection title="Your vault" className={className}>
      <ul className="grid grid-cols-4 gap-x-1 gap-y-3 md:grid-cols-6 md:gap-y-4 xl:grid-cols-12">
        {modules.map((item) => (
          <li key={item.href}>
            <ModuleTile item={item} count={counts[item.href]} />
          </li>
        ))}
        <li>
          <QuickAddMenu align="start">
            <button type="button" className={tileClass}>
              <span className={cn(iconClass, "border-2 border-dashed border-foreground/25 bg-card text-foreground shadow-none")}>
                <Plus className="size-6 md:size-7" aria-hidden />
              </span>
              <span className={labelClass}>Add item</span>
            </button>
          </QuickAddMenu>
        </li>
      </ul>
    </DashboardSection>
  );
}
