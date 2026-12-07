"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { quickAddMain, quickAddMore, type QuickAddItem } from "@/lib/nav";
import { useIsDesktop } from "@/lib/use-media-query";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type QuickAddMenuProps = {
  children: React.ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
};

function ItemIcon({ item, className }: { item: QuickAddItem; className: string }) {
  const Icon = item.icon;
  return (
    <span className={cn("flex shrink-0 items-center justify-center bg-current/10", item.tint, className)}>
      <Icon className={className.includes("size-12") ? "size-6" : "size-4"} aria-hidden />
    </span>
  );
}

export function QuickAddMenu({ children, align = "end", side = "bottom" }: QuickAddMenuProps) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);

  if (isDesktop) {
    const renderItem = (item: QuickAddItem) => (
      <DropdownMenuItem key={item.href} asChild className="min-h-9 gap-3 px-2">
        <Link href={item.href}>
          <ItemIcon item={item} className="size-7 rounded-md" />
          {item.label}
        </Link>
      </DropdownMenuItem>
    );
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align={align} side={side} sideOffset={8} className="w-60 p-1.5">
          <DropdownMenuLabel className="px-2 text-xs font-medium text-muted-foreground">Add to Vault</DropdownMenuLabel>
          {quickAddMain.map(renderItem)}
          <DropdownMenuSeparator />
          {quickAddMore.map(renderItem)}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) haptic();
        setOpen(next);
      }}
    >
      <DrawerTrigger asChild>{children}</DrawerTrigger>
      <DrawerContent className="max-h-[92dvh]!">
        <DrawerHeader className="pb-2 text-left!">
          <DrawerTitle className="text-lg font-semibold tracking-tight">Add to Vault</DrawerTitle>
          <DrawerDescription>What would you like to save?</DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ul className="list-in grid grid-cols-3 gap-2">
            {quickAddMain.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="press flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border bg-card p-2 text-center text-sm font-medium shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ItemIcon item={item} className="size-12 rounded-2xl" />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="pt-4 pb-1 text-xs font-medium text-muted-foreground">More</p>
          <ul>
            {quickAddMore.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="press flex min-h-12 items-center gap-3 rounded-xl px-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ItemIcon item={item} className="size-9 rounded-xl" />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
