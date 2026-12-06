"use client";

import { useState } from "react";
import { Check, CircleCheck, Clock, Eye, EyeOff, Paperclip, Star, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentTypeId, VaultDocument } from "@/lib/types";
import { documentExpiryStatus, documentTypeLabel, getDocumentType } from "@/lib/document-types";
import { expiryTextClass, formatDate, formatFileSize, plural } from "@/lib/format";
import { useVault } from "@/lib/vault-store";
import { DocumentActionsMenu, type DocumentAction } from "@/components/documents/document-actions-menu";

type DocumentCardProps = {
  document: VaultDocument;
  selection?: "selected" | "unselected";
  onOpen: () => void;
  onAction: (action: DocumentAction) => void;
};

export const typeEdge: Record<DocumentTypeId, string> = {
  aadhaar: "bg-doc-aadhaar",
  pan: "bg-doc-pan",
  passport: "bg-doc-passport",
  "driving-license": "bg-doc-license",
  "voter-id": "bg-doc-voter",
  certificate: "bg-doc-certificate",
  marksheet: "bg-doc-marksheet",
  medical: "bg-cat-medical",
  insurance: "bg-cat-insurance",
  custom: "bg-cat-document",
};

export function documentFacts(document: VaultDocument) {
  const status = documentExpiryStatus(document);
  const date = status
    ? status.tone === "valid"
      ? status.label
      : `Expires ${formatDate(document.expiresOn)}`
    : document.issuedOn
      ? `Issued ${formatDate(document.issuedOn)}`
      : `Updated ${formatDate(document.updatedAt)}`;
  const sizeKb = document.files.reduce((total, file) => total + file.sizeKb, 0);
  const files = document.files.length === 0 ? "No file" : `${plural(document.files.length, "file")}, ${formatFileSize(sizeKb)}`;
  return { status, flagged: status && status.tone !== "valid" ? status : null, date, files };
}

export function DocumentCard({ document, selection, onOpen, onAction }: DocumentCardProps) {
  const { preferences } = useVault();
  const [shown, setShown] = useState(false);
  const config = getDocumentType(document.type);
  const TypeIcon = config.icon;
  const { status, flagged, date, files } = documentFacts(document);
  const StatusIcon = flagged ? (flagged.tone === "expired" ? TriangleAlert : Clock) : status ? CircleCheck : null;
  const selected = selection === "selected";
  const maskable = Boolean(document.number) && preferences.maskByDefault;
  const revealed = shown || !preferences.maskByDefault;
  const number = document.number
    ? revealed
      ? document.number
      : `•••• ${document.number.replace(/[^a-z0-9]/gi, "").slice(-4)}`
    : "";

  return (
    <li
      className={cn(
        "group relative flex min-w-0 overflow-hidden rounded-xl border bg-card shadow-card transition-[border-color,box-shadow] duration-200 hover:border-foreground/15 hover:shadow-popover",
        selected && "border-primary ring-1 ring-primary hover:border-primary"
      )}
    >
      <span aria-hidden className={cn("w-1 shrink-0", typeEdge[document.type] ?? typeEdge.custom)} />

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-3 pr-2 pl-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", config.accent)}>
            <TypeIcon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              data-slot="document-row"
              onClick={onOpen}
              aria-label={selection ? `Select ${document.title}` : `Open ${document.title}`}
              aria-pressed={selection ? selected : undefined}
              className="block max-w-full text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span data-slot="document-title" className="truncate text-sm font-semibold">
                  {document.title}
                </span>
                {document.favorite && <Star className="size-3.5 shrink-0 fill-primary text-primary" role="img" aria-label="Favorite" />}
              </span>
            </button>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              <span className={cn("font-medium", config.tint)}>{documentTypeLabel(document)}</span>
              {document.holder && ` · ${document.holder}`}
            </p>
          </div>
          {selection ? (
            <span
              aria-hidden
              className={cn(
                "mt-2 mr-2 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                selected ? "border-primary bg-primary text-primary-foreground" : "bg-card"
              )}
            >
              {selected && <Check className="size-3.5" />}
            </span>
          ) : (
            <DocumentActionsMenu document={document} onAction={onAction} className="relative z-10 -mt-1 md:mt-0.5" />
          )}
        </div>

        <div className="flex min-w-0 items-center gap-3 pr-1 text-xs tabular-nums">
          <span className="flex h-8 min-w-0 shrink items-center gap-0.5 rounded-md bg-subtle pl-2">
            <span className="sr-only">{config.numberLabel} </span>
            <span className={cn("truncate", number ? "font-mono font-medium tracking-wide" : "pr-2 text-muted-foreground")}>
              {number || "No number"}
            </span>
            {maskable ? (
              <button
                type="button"
                aria-pressed={shown}
                aria-label={`${shown ? "Hide" : "Show"} ${config.numberLabel} of ${document.title}`}
                onClick={() => setShown((value) => !value)}
                className="relative z-10 -my-1.5 flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:my-0 md:size-8"
              >
                {shown ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
              </button>
            ) : (
              number && <span className="w-2" />
            )}
          </span>
          <span className={cn("flex min-w-0 items-center gap-1", flagged ? cn("font-medium", expiryTextClass[flagged.tone]) : "text-muted-foreground")}>
            {StatusIcon && <StatusIcon className={cn("size-3.5 shrink-0", !flagged && "text-success")} aria-hidden />}
            <span className="truncate">{flagged ? flagged.label : date}</span>
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground" title={files}>
            <Paperclip className="size-3.5" aria-hidden />
            <span className="sr-only">{files}</span>
            <span aria-hidden>{document.files.length}</span>
          </span>
        </div>
      </div>
    </li>
  );
}
