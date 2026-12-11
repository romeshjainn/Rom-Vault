"use client";

import { useState } from "react";
import Link from "next/link";
import { Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/lib/nav";
import { resolvePinnedModules } from "@/lib/pinned-modules";
import { useVault } from "@/lib/vault-store";
import { DashboardSection, dashboardLinkClass } from "@/components/dashboard/dashboard-section";
import { PinPicker } from "@/components/dashboard/pin-picker";

type PinnedModulesProps = { counts: Record<string, number>; className?: string };

function PinnedTile({ item, count }: { item: NavItem; count?: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={count === undefined ? item.label : `${item.label}, ${count}`}
      className="press flex h-full min-h-24 flex-col items-start justify-between gap-3 rounded-xl border bg-card p-3 shadow-card outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none md:p-4"
    >
      <span className={cn("relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-current/10 ring-1 ring-current/15", item.tint)}>
        <Icon className="size-5" strokeWidth={2} aria-hidden />
        {count !== undefined && count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-xs font-bold text-background tabular-nums ring-2 ring-background">
            {count}
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-sm leading-tight font-semibold">{item.label}</span>
    </Link>
  );
}

export function PinnedModules({ counts, className }: PinnedModulesProps) {
  const { preferences, actions } = useVault();
  const { pinned } = resolvePinnedModules(preferences.pinnedModules);
  const [editing, setEditing] = useState(false);

  const editButton = (
    <button type="button" className={dashboardLinkClass} onClick={() => setEditing(true)}>
      Edit pins
    </button>
  );

  function save(hrefs: string[]) {
    actions.setPreference("pinnedModules", hrefs);
    setEditing(false);
  }

  return (
    <DashboardSection title="Pinned" action={pinned.length > 0 ? editButton : undefined} className={className}>
      {pinned.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 md:gap-3">
          {pinned.map((item) => (
            <li key={item.href}>
              <PinnedTile item={item} count={counts[item.href]} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex min-h-14 items-center gap-3 rounded-xl border bg-card py-1.5 pr-2 pl-3 shadow-card">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Pin className="size-4" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">Pin up to 3 apps you use most</p>
          {editButton}
        </div>
      )}
      <PinPicker open={editing} onOpenChange={setEditing} pinned={pinned.map((item) => item.href)} onSave={save} />
    </DashboardSection>
  );
}
