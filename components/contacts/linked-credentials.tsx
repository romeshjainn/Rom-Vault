"use client";

import Link from "next/link";
import { KeyRound } from "lucide-react";
import type { Contact } from "@/lib/types";
import { contactLinkRoleLabels, credentialLinksOfContact } from "@/lib/credentials";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { CopyField } from "@/components/common/copy-field";
import { SiteMark } from "@/components/passwords/site-mark";
import { PasswordField } from "@/components/passwords/password-field";

type LinkedCredentialsProps = { contact: Contact; open: boolean; onNavigate: () => void };

export function LinkedCredentials({ contact, open, onNavigate }: LinkedCredentialsProps) {
  const { credentials, contacts, actions } = useVault();
  const links = credentialLinksOfContact(credentials, contacts, contact.id);
  if (links.length === 0) return null;

  return (
    <section className="space-y-2.5" aria-labelledby="linked-passwords">
      <h3 id="linked-passwords" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
        <KeyRound className="size-4 text-muted-foreground" aria-hidden />
        Saved passwords
      </h3>
      <ul className="space-y-3">
        {links.map(({ credential, roles }) => (
          <li key={credential.id} className="rounded-xl border bg-card px-4 py-3 shadow-card">
            <div className="flex items-center gap-3">
              <SiteMark credential={credential} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{credential.name}</p>
                <p className="truncate text-xs text-muted-foreground">{roles.map((role) => contactLinkRoleLabels[role]).join(" · ")}</p>
              </div>
            </div>
            <dl className="mt-1 divide-y">
              <CopyField label="Username" value={credential.username || undefined} />
              <PasswordField
                key={`${credential.id}-${open}`}
                password={credential.password}
                reveal={() => actions.reveal("credentials", credential.id).then((full) => full?.password)}
                onCopied={() => undefined}
              />
            </dl>
            <Button variant="outline" className="mt-2 h-11 w-full md:h-9" asChild>
              <Link href={`/passwords?id=${encodeURIComponent(credential.id)}`} onClick={onNavigate}>
                View in Passwords
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
