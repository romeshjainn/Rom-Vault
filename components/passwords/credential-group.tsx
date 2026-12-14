"use client";

import { Pin } from "lucide-react";
import type { CredentialHealth } from "@/lib/password-health";
import { lastUsedLabel, type PlatformGroup } from "@/lib/credentials";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SiteMark } from "@/components/passwords/site-mark";
import { HealthIndicator } from "@/components/passwords/health-indicator";

type CredentialGroupProps = {
  group: PlatformGroup;
  health?: Pick<CredentialHealth, "weak" | "reused" | "old">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
};

export function CredentialGroup({ group, health, open, onOpenChange, children }: CredentialGroupProps) {
  const count = group.credentials.length;
  const pinned = group.credentials.some((credential) => credential.favorite);
  const lastUsed = group.credentials
    .map((credential) => credential.lastUsedAt)
    .filter(Boolean)
    .sort()
    .at(-1);

  return (
    <li>
      <Accordion type="single" collapsible value={open ? group.key : ""} onValueChange={(value) => onOpenChange(value === group.key)}>
        <AccordionItem value={group.key}>
          <AccordionTrigger
            aria-label={[`${group.name}, ${count} accounts`, health?.weak && "has a weak password", health?.reused && "has a reused password", health?.old && "has a password over a year old"].filter(Boolean).join(", ")}
            className="min-h-16 min-w-0 items-center gap-3 rounded-none border-0 px-3 py-2.5 transition-colors duration-150 hover:bg-muted/50 hover:no-underline focus-visible:border-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=open]:bg-subtle md:px-4 **:data-[slot=accordion-trigger-icon]:mr-2.5 md:**:data-[slot=accordion-trigger-icon]:mr-2"
          >
            <SiteMark credential={group.credentials[0]} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{group.name}</span>
                <span className="shrink-0 rounded-md bg-muted px-1.5 max-md:hiddenfont-mono text-xs leading-5 text-muted-foreground tabular-nums">
                  {count}
                </span>
                {pinned && <Pin className="size-3.5 shrink-0 text-primary" role="img" aria-label="Has pinned account" />}
              </span>
              <span className="flex min-w-0 items-center gap-2 md:hidden">
                <HealthIndicator health={health} display="compact" group />
                <span className="truncate text-xs font-normal text-muted-foreground">{count} accounts</span>
              </span>
            </span>
            <span className="hidden w-36 shrink-0 font-normal md:block">
              <span className="block text-sm text-muted-foreground">{count} accounts</span>
              <HealthIndicator health={health} display="text" />
            </span>
            <span className="hidden w-24 shrink-0 truncate text-right text-xs font-normal text-muted-foreground tabular-nums lg:block">
              {lastUsedLabel(lastUsed)}
            </span>
            <span aria-hidden className="w-12 shrink-0 md:w-16" />
          </AccordionTrigger>
          <AccordionContent className="pb-0 [&_p]:mb-0!">
            <ul aria-label={`${group.name} accounts`} className="divide-y border-t bg-subtle">
              {children}
            </ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </li>
  );
}
