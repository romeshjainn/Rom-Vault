import { moduleNavItems, type NavItem } from "@/lib/nav";

export const MAX_PINNED_MODULES = 3;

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

const rank = (href: string) => (ORDER.includes(href) ? ORDER.indexOf(href) : ORDER.length);

export const orderedModules: NavItem[] = [...moduleNavItems].sort((a, b) => rank(a.href) - rank(b.href));

export function resolvePinnedModules(hrefs: readonly unknown[] | undefined): { pinned: NavItem[]; rest: NavItem[] } {
  const unique = [...new Set(Array.isArray(hrefs) ? hrefs : [])];
  const pinned = unique
    .flatMap((href) => orderedModules.filter((item) => item.href === href))
    .slice(0, MAX_PINNED_MODULES);
  const rest = orderedModules.filter((item) => !pinned.includes(item));
  return { pinned, rest };
}
