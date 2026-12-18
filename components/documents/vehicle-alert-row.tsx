"use client";

import Link from "next/link";
import { Car, Clock, TriangleAlert } from "lucide-react";
import type { ExpiringItem } from "@/lib/selectors";
import { expiryTextClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import { shortExpiryLabel } from "@/components/documents/document-row";

export function VehicleAlertRow({ item }: { item: ExpiringItem }) {
  const StatusIcon = item.status.tone === "expired" ? TriangleAlert : Clock;
  return (
    <li className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-card transition-[border-color] duration-200 hover:border-foreground/15">
      <Link
        href={item.href}
        data-slot="vehicle-alert"
        className="flex min-w-0 items-center gap-3 rounded-xl py-3 pr-3 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring md:gap-4 md:pr-4 md:pl-4"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cat-vehicle/10 text-cat-vehicle">
          <Car className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{item.title}</span>
          <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>
        </span>
        <span className={cn("flex shrink-0 items-center gap-1 text-xs font-medium", expiryTextClass[item.status.tone])}>
          <StatusIcon className="size-3.5" aria-hidden />
          <span aria-hidden className="font-mono tabular-nums sm:hidden">
            {shortExpiryLabel(item.status.days)}
          </span>
          <span className="max-sm:sr-only">{item.status.label}</span>
        </span>
      </Link>
    </li>
  );
}
