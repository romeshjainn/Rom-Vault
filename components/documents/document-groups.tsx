"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultDocument } from "@/lib/types";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export type DocumentGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  docs: VaultDocument[];
  attention?: boolean;
};

type DocumentGroupsProps = {
  groups: DocumentGroup[];
  open: string[];
  onOpenChange: (open: string[]) => void;
  children: (group: DocumentGroup) => React.ReactNode;
};

function preview(docs: VaultDocument[]) {
  return [...new Set(docs.map((doc) => doc.set || doc.title))].join(", ");
}

export function DocumentGroups({ groups, open, onOpenChange, children }: DocumentGroupsProps) {
  return (
    <Accordion type="multiple" value={open} onValueChange={onOpenChange} className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2 lg:gap-4">
      {groups.map((group) => {
        const Icon = group.icon;
        return (
          <AccordionItem
            key={group.id}
            value={group.id}
            className={cn("min-w-0 rounded-xl border bg-card not-last:border-b", group.attention && "lg:col-span-2")}
          >
            <AccordionTrigger className="min-h-16 min-w-0 items-center gap-3 rounded-xl px-3 py-3 hover:no-underline md:px-4 **:data-[slot=accordion-trigger-icon]:ml-0">
              <span
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg",
                  group.attention ? "bg-warning/10 text-warning" : "bg-muted text-muted-foreground"
                )}
              >
                <Icon className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-semibold tracking-tight">{group.label}</span>
                  <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">{group.docs.length}</span>
                </span>
                <span className="block truncate text-xs font-normal text-muted-foreground group-aria-expanded/accordion-trigger:hidden">
                  {preview(group.docs)}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-3 pb-1.5 md:px-4 md:pt-1 md:pb-4 [&_p:not(:last-child)]:mb-0">{children(group)}</AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
