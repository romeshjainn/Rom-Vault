"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultDocument } from "@/lib/types";
import { getDocumentType } from "@/lib/document-types";
import { useVault } from "@/lib/vault-store";

type DocumentNumberProps = { document: VaultDocument; className?: string };

export function DocumentNumber({ document, className }: DocumentNumberProps) {
  const { preferences } = useVault();
  const [shown, setShown] = useState(false);
  if (!document.number) return null;

  const maskable = preferences.maskByDefault;
  const revealed = shown || !maskable;
  const numberLabel = getDocumentType(document.type).numberLabel;
  const value = revealed ? document.number : `•••• ${document.number.replace(/[^a-z0-9]/gi, "").slice(-4)}`;

  return (
    <span className={cn("relative z-10 flex min-w-0 items-center gap-0.5", className)}>
      <span className="truncate font-mono text-xs text-muted-foreground tabular-nums">{value}</span>
      {maskable && (
        <button
          type="button"
          aria-pressed={shown}
          aria-label={`${shown ? "Hide" : "Show"} ${numberLabel} of ${document.title}`}
          onClick={() => setShown((current) => !current)}
          className="-my-3 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:-my-1 md:size-7"
        >
          {shown ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
        </button>
      )}
    </span>
  );
}
