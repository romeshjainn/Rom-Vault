"use client";

import { FilterChip } from "@/components/common/filter-chip";
import { useEffect, useRef } from "react";
import { CalendarClock, Copy, Search, ShieldAlert, X, type LucideIcon } from "lucide-react";
import type { HealthIssue } from "@/lib/password-health";
import { cn } from "@/lib/utils";
import type { CredentialCategory } from "@/lib/types";
import { categoryIds, credentialCategories, type CredentialSort } from "@/lib/credentials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type PasswordFilter = CredentialCategory | "all" | "attention" | HealthIssue;

const issueChips: Record<HealthIssue, { label: string; icon: LucideIcon }> = {
  weak: { label: "Weak", icon: ShieldAlert },
  reused: { label: "Reused", icon: Copy },
  old: { label: "Older than a year", icon: CalendarClock },
};

type PasswordsToolbarProps = {
  query: string;
  onQueryChange: (query: string) => void;
  filter: PasswordFilter;
  onFilterChange: (filter: PasswordFilter) => void;
  counts: Record<PasswordFilter, number>;
  sort: CredentialSort;
  onSortChange: (sort: CredentialSort) => void;
};

const sortLabels: Record<CredentialSort, string> = { name: "Name", lastUsed: "Last used" };

export function PasswordsToolbar({ query, onQueryChange, filter, onFilterChange, counts, sort, onSortChange }: PasswordsToolbarProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || event.metaKey || event.ctrlKey || target.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const chips: { id: PasswordFilter; label: string; icon?: LucideIcon }[] = [
    { id: "all", label: "All" },
    ...(counts.attention > 0 || filter === "attention" ? [{ id: "attention" as const, label: "Needs attention", icon: ShieldAlert }] : []),
    ...(filter === "weak" || filter === "reused" || filter === "old" ? [{ id: filter, ...issueChips[filter] }] : []),
    ...categoryIds
      .filter((id) => counts[id] > 0 || filter === id)
      .map((id) => ({ id, label: credentialCategories[id].label, icon: credentialCategories[id].icon })),
  ];

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            ref={searchRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search logins…"
            autoComplete="off"
            enterKeyHint="search"
            aria-label="Search passwords"
            className="h-11 bg-card pr-11 pl-9 md:pr-9 text-base md:h-9 md:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {!query && (
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border bg-muted px-1.5 font-mono text-xs leading-5 text-muted-foreground lg:block">
              /
            </kbd>
          )}
          {query && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onQueryChange("")}
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 my-auto size-11 text-muted-foreground active:not-aria-[haspopup]:translate-y-0 md:right-1 md:size-7"
            >
              <X aria-hidden />
            </Button>
          )}
        </div>
        <Select value={sort} onValueChange={(value) => onSortChange(value as CredentialSort)}>
          <SelectTrigger aria-label="Sort logins" className="h-11! w-32 shrink-0 bg-card text-base md:h-9! md:w-36 md:text-sm">
            <span className="hidden text-muted-foreground sm:inline">Sort:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {(Object.keys(sortLabels) as CredentialSort[]).map((id) => (
              <SelectItem key={id} value={id}>
                {sortLabels[id]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div
        role="group"
        aria-label="Filter logins"
        className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
      >
        {chips.map((chip) => {
          const active = filter === chip.id;
          const Icon = chip.icon;
          return (
            <FilterChip
              key={chip.id}
              active={active}
              onClick={() => onFilterChange(chip.id)}
            >
              {Icon && <Icon className="size-3.5" aria-hidden />}
              {chip.label}
              <span className={cn("font-mono text-xs tabular-nums", active ? "text-background/70" : "text-muted-foreground")}>
                {counts[chip.id]}
              </span>
            </FilterChip>
          );
        })}
      </div>
    </div>
  );
}
