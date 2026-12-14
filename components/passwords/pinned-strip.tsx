"use client";

import { KeyRound } from "lucide-react";
import type { Credential } from "@/lib/types";
import { useVault } from "@/lib/vault-store";
import { hostOf } from "@/lib/credentials";
import { SiteMark } from "@/components/passwords/site-mark";
import { QuickCopyButton } from "@/components/passwords/quick-copy-button";

type PinnedStripProps = {
  credentials: Credential[];
  onOpen: (credential: Credential) => void;
  onPasswordCopied: (credential: Credential) => void;
};

export function PinnedStrip({ credentials, onOpen, onPasswordCopied }: PinnedStripProps) {
  const { actions } = useVault();
  return (
    <section className="space-y-2.5" aria-labelledby="pinned-logins">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="pinned-logins" className="text-sm font-semibold tracking-tight">
          Pinned
        </h3>
        <p className="text-xs text-muted-foreground">Tap the key to copy the password</p>
      </div>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-5">
        {credentials.map((credential) => (
          <li
            key={credential.id}
            className="group relative w-44 shrink-0 snap-start rounded-xl border bg-card p-3 shadow-card transition-colors duration-150 hover:border-foreground/15 md:w-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <SiteMark credential={credential} size="sm" />
              <QuickCopyButton
                label="password"
                itemName={credential.name}
                value={credential.password}
                reveal={() => actions.reveal("credentials", credential.id).then((full) => full?.password)}
                icon={KeyRound}
                onCopied={() => onPasswordCopied(credential)}
                className="relative z-10 -mt-1 -mr-1"
              />
            </div>
            <button
              type="button"
              onClick={() => onOpen(credential)}
              className="mt-3 block w-full truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {credential.name}
            </button>
            <p className="truncate text-xs text-muted-foreground">{credential.username || hostOf(credential.url) || "No username"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
