"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { allNavItems } from "@/lib/nav";
import { useItemMeta, useVault } from "@/lib/vault-store";
import { getRecentItems } from "@/lib/selectors";
import { formatRelative } from "@/lib/format";
import { countResults, normalizeSearch, searchTokens, searchVault } from "@/components/layout/vault-search";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

const addActions = allNavItems.filter((item) => item.addLabel);

function matchesLabel(label: string, tokens: string[]) {
  const text = normalizeSearch(label);
  return tokens.every((token) => text.includes(token));
}

const noopSubscribe = () => () => undefined;
const isApplePlatform = () => /mac|iphone|ipad/i.test(navigator.userAgent);

const itemClass = "min-h-11 gap-3 md:min-h-10";

function ItemChip({ icon: Icon, tint }: { icon: LucideIcon; tint: string }) {
  return (
    <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md bg-current/10", tint)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function CommandSearch({ className }: { className?: string }) {
  const router = useRouter();
  const state = useVault();
  const meta = useItemMeta();
  const apple = useSyncExternalStore(noopSubscribe, isApplePlatform, () => true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const go = (href: string) => {
    changeOpen(false);
    router.push(href);
  };

  const tokens = searchTokens(query);
  const searching = tokens.length > 0;
  const groups = open && searching ? searchVault(state, query, { masked: state.preferences.maskByDefault }) : [];
  const recent = open && !searching ? getRecentItems(state, meta, 5) : [];
  const navMatches = searching ? allNavItems.filter((item) => matchesLabel(item.label, tokens)) : allNavItems;
  const addMatches = searching ? addActions.filter((item) => matchesLabel(item.addLabel ?? "", tokens)) : addActions;
  const total = countResults(groups);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "hidden h-10 items-center gap-2.5 rounded-xl border border-transparent bg-muted/60 pr-2.5 pl-3.5 text-sm text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 md:flex",
          className,
        )}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 text-left">Search your vault</span>
        <kbd className="rounded-md border bg-background px-1.5 font-mono text-xs leading-5">{apple ? "⌘K" : "Ctrl K"}</kbd>
      </button>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="size-11 text-muted-foreground md:hidden"
        aria-label="Search vault"
      >
        <Search className="size-5" aria-hidden />
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={changeOpen}
        title="Search your vault"
        description="Find documents, vehicles, cards, accounts, passwords, notes and contacts"
        className="top-4 max-w-[calc(100%-2rem)] sm:max-w-lg md:top-1/4"
      >
        <Command shouldFilter={false} loop>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search names, tags, notes, numbers…"
            aria-label="Search your vault"
            className="h-9 text-base md:text-sm"
          />
          <p className="sr-only" role="status" aria-live="polite">
            {searching ? (total === 0 ? "No matching items" : `${total} matching ${total === 1 ? "item" : "items"}`) : ""}
          </p>
          <CommandList className="max-h-[60dvh] md:max-h-96">
            <CommandEmpty className="px-4 py-8 text-center text-sm text-muted-foreground">
              No results for <span className="font-medium text-foreground">“{query.trim()}”</span>
              <span className="mt-1 block text-xs">Try a name, tag, bank, last four digits or a word from a note.</span>
            </CommandEmpty>
            {recent.length > 0 && (
              <CommandGroup heading="Recent">
                {recent.map((item) => (
                  <CommandItem key={item.id} value={`recent:${item.id}`} onSelect={() => go(item.href)} className={itemClass}>
                    <ItemChip icon={item.icon} tint={item.tint} />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate text-sm font-medium">{item.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{item.section}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatRelative(item.at)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {groups.map((group) => (
              <CommandGroup key={group.collection} heading={group.heading}>
                {group.results.map((result) => (
                  <CommandItem key={result.key} value={result.key} onSelect={() => go(result.href)} className={itemClass}>
                    <ItemChip icon={result.icon} tint={result.tint} />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate text-sm font-medium">{result.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{result.match ?? result.subtitle}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {addMatches.length > 0 && (
              <CommandGroup heading="Add">
                {addMatches.map((item) => (
                  <CommandItem key={item.href} value={`add:${item.href}`} onSelect={() => go(`${item.href}?new=1`)} className={itemClass}>
                    <ItemChip icon={item.icon} tint={item.tint} />
                    <span className="truncate text-sm">{item.addLabel}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {navMatches.length > 0 && (
              <CommandGroup heading="Go to">
                {navMatches.map((item) => (
                  <CommandItem key={item.href} value={`nav:${item.href}`} onSelect={() => go(item.href)} className={itemClass}>
                    <ItemChip icon={item.icon} tint={item.tint} />
                    <span className="truncate text-sm">{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
