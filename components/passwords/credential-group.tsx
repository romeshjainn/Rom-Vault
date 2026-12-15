"use client";

import { Pin } from "lucide-react";
import type { CredentialHealth } from "@/lib/password-health";
import { hostOf, lastUsedLabel, type PlatformGroup } from "@/lib/credentials";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SiteMark } from "@/components/passwords/site-mark";
import { HealthCell } from "@/components/passwords/health-cell";
import { credentialColumns } from "@/components/passwords/credential-columns";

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
            className={cn(
              "min-h-16 min-w-0 rounded-none border-0 py-2.5 transition-colors duration-150 hover:bg-muted/50 hover:no-underline focus-visible:border-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=open]:bg-subtle **:data-[slot=accordion-trigger-icon]:mr-3 md:**:data-[slot=accordion-trigger-icon]:mr-2",
              credentialColumns.row
            )}
          >
            <SiteMark credential={group.credentials[0]} />
            <span className={credentialColumns.name}>
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium">{group.name}</span>
                {pinned && <Pin className="size-3.5 shrink-0 text-primary" role="img" aria-label="Has pinned account" />}
              </span>
              <span className="block truncate text-xs font-normal text-muted-foreground">{count} accounts</span>
            </span>
            <span className={cn("font-normal text-muted-foreground", credentialColumns.username)}>—</span>
            <span className={cn("font-normal text-muted-foreground", credentialColumns.website)}>{hostOf(group.credentials[0].url) || "—"}</span>
            <span className={cn("font-normal", credentialColumns.health)}>
              <HealthCell health={health} group />
            </span>
            <span className={cn("text-xs font-normal text-muted-foreground", credentialColumns.lastUsed)}>{lastUsedLabel(lastUsed)}</span>
            <span aria-hidden className="w-12.5 shrink-0 md:w-7.5" />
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
