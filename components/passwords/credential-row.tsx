"use client";

import { KeyRound, Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Credential } from "@/lib/types";
import type { CredentialHealth } from "@/lib/password-health";
import { useVault } from "@/lib/vault-store";
import { hostOf, lastUsedLabel } from "@/lib/credentials";
import { SiteMark } from "@/components/passwords/site-mark";
import { HealthCell } from "@/components/passwords/health-cell";
import { credentialColumns } from "@/components/passwords/credential-columns";
import { QuickCopyButton } from "@/components/passwords/quick-copy-button";

type CredentialRowProps = {
  credential: Credential;
  health?: CredentialHealth;
  onOpen: () => void;
  onPasswordCopied: () => void;
  menu: React.ReactNode;
  variant?: "default" | "account";
};

export function CredentialRow({ credential, health, onOpen, onPasswordCopied, menu, variant = "default" }: CredentialRowProps) {
  const { actions } = useVault();
  const account = variant === "account";
  const host = hostOf(credential.url);

  return (
    <li
      className={cn(
        "group relative py-2.5 press hover:bg-muted/50",
        credentialColumns.row,
        account ? "min-h-14" : "min-h-16"
      )}
    >
      {account ? <span className={credentialColumns.mark} aria-hidden /> : <SiteMark credential={credential} />}
      <div className={credentialColumns.name}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpen}
            className="truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {credential.name}
          </button>
          {credential.favorite && <Pin className="size-3.5 shrink-0 text-primary" role="img" aria-label="Pinned" />}
        </div>
        <p className="truncate text-xs text-muted-foreground md:hidden">{credential.username || "No username"}</p>
      </div>
      <p className={cn("text-sm text-muted-foreground", credentialColumns.username)}>{credential.username || "—"}</p>
      <p className={cn("text-sm text-muted-foreground", credentialColumns.website)}>{host || "—"}</p>
      <div className={credentialColumns.health}>
        <HealthCell health={health} />
      </div>
      <p className={cn("text-xs text-muted-foreground", credentialColumns.lastUsed)}>{lastUsedLabel(credential.lastUsedAt)}</p>

      <div className={cn("relative z-10", credentialColumns.actions)}>
        <QuickCopyButton
          label="password"
          itemName={credential.name}
          value={credential.password}
          reveal={() => actions.reveal("credentials", credential.id).then((full) => full?.password)}
          icon={KeyRound}
          onCopied={onPasswordCopied}
        />
        {menu}
      </div>
    </li>
  );
}
