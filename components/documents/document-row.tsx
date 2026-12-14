"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Clock, FileText, ImageIcon, Link2, Maximize2, Pencil, Pin, Share2, Star, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentTypeId, VaultDocument } from "@/lib/types";
import { documentExpiryStatus, documentTypeLabel, getDocumentType, missingPartChip, missingParts } from "@/lib/document-types";
import { expiryTextClass, formatDate, formatFileSize } from "@/lib/format";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { MaskedValue } from "@/components/common/masked-value";
import { DocumentActionsMenu, type DocumentAction } from "@/components/documents/document-actions-menu";

const typeEdge: Record<DocumentTypeId, string> = {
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

type Fact = { label: string; value: string; tone?: string; mono?: boolean; wide?: boolean };

type DocumentRowProps = {
  document: VaultDocument;
  selection?: "selected" | "unselected";
  onOpen: () => void;
  onOpenDocument: (id: string) => void;
  onAction: (action: DocumentAction) => void;
};

export function DocumentRow({ document, selection, onOpen, onOpenDocument, onAction }: DocumentRowProps) {
  const { documents } = useVault();
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const config = getDocumentType(document.type);
  const TypeIcon = config.icon;
  const status = documentExpiryStatus(document);
  const flagged = status && status.tone !== "valid" ? status : null;
  const StatusIcon = flagged?.tone === "expired" ? TriangleAlert : Clock;
  const missing = missingParts(document);
  const selected = selection === "selected";
  const open = expanded && !selection;
  const linked = (document.links ?? []).flatMap((link) => {
    if (link.collection !== "documents") return [];
    const item = documents.find((doc) => doc.id === link.id);
    return item ? [item] : [];
  });
  const candidates: (Fact | null)[] = [
    flagged || status
      ? { label: "Expiry", value: (flagged ?? status)!.label, tone: expiryTextClass[(flagged ?? status)!.tone] }
      : null,
    document.issuedOn ? { label: "Issued on", value: formatDate(document.issuedOn), mono: true } : null,
    document.issuer ? { label: config.issuerLabel, value: document.issuer } : null,
    document.holder ? { label: "Name on document", value: document.holder } : null,
    ...config.fields.map((field): Fact | null => {
      const value = document.values[field.key];
      if (!value) return null;
      return { label: field.label, value: field.type === "date" ? formatDate(value) : value, mono: field.mono || field.type === "date", wide: field.key === "address" };
    }),
    ...document.customFields.map((field) => (field.value ? { label: field.label, value: field.value } : null)),
  ];
  const facts = candidates.filter((fact): fact is Fact => fact !== null);

  return (
    <li
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border bg-card shadow-card transition-[border-color,box-shadow] duration-200 hover:border-foreground/15",
        open && "shadow-popover",
        selected && "border-primary ring-1 ring-primary"
      )}
    >
      <div className="relative flex min-w-0 items-center gap-3 py-3 pl-3 md:gap-4 md:pl-4">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-card shadow-card", typeEdge[document.type] ?? typeEdge.custom)}>
          <TypeIcon className="size-5" aria-hidden />
        </span>

        <button
          type="button"
          data-slot={selection ? undefined : "accordion-trigger"}
          onClick={selection ? onOpen : () => setExpanded((value) => !value)}
          aria-expanded={selection ? undefined : open}
          aria-controls={selection ? undefined : panelId}
          aria-label={selection ? `Select ${document.title}` : undefined}
          aria-pressed={selection ? selected : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          <span className="min-w-0">
            <span data-slot="document-title" className="block truncate text-sm font-semibold">
              {document.title}
            </span>
            <span className={cn("block truncate text-xs font-medium", config.tint)}>{documentTypeLabel(document)}</span>
            {missing.length > 0 && (
              <span className="mt-1 flex flex-wrap gap-1" aria-label="Missing information">
                {missing.slice(0, 4).map((part) => (
                  <span key={part} className="rounded-md border border-dashed px-1.5 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">
                    {missingPartChip(document.type, part)}
                  </span>
                ))}
                {missing.length > 4 && (
                  <span className="rounded-md border border-dashed px-1.5 py-0.5 text-[11px] leading-none font-medium text-muted-foreground">+{missing.length - 4} more</span>
                )}
              </span>
            )}
          </span>
          {document.pinnedAt && <Pin className="size-3.5 shrink-0 fill-primary text-primary" role="img" aria-label="Pinned" />}
          {document.favorite && <Star className="size-3.5 shrink-0 fill-primary text-primary" role="img" aria-label="Favorite" />}
          {flagged && (
            <span className={cn("ml-auto flex shrink-0 items-center gap-1 text-xs font-medium", expiryTextClass[flagged.tone])}>
              <StatusIcon className="size-3.5" aria-hidden />
              <span className="max-sm:sr-only">{flagged.label}</span>
            </span>
          )}
        </button>

        {selection ? (
          <span
            aria-hidden
            className={cn(
              "mx-2.5 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
              selected ? "border-primary bg-primary text-primary-foreground" : "bg-card"
            )}
          >
            {selected && <Check className="size-3.5" />}
          </span>
        ) : (
          <div className="relative z-10 flex shrink-0 items-center pr-1 md:pr-2">
            <Button
              variant="ghost"
              size="icon"
              data-slot="document-row"
              aria-label={`Open ${document.title}`}
              title="Open full preview"
              onClick={onOpen}
              className="size-11 text-muted-foreground hover:text-foreground md:size-8"
            >
              <Maximize2 aria-hidden />
            </Button>
            <DocumentActionsMenu document={document} onAction={onAction} />
            <ChevronDown
              aria-hidden
              className={cn("pointer-events-none mr-2 ml-1 size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none max-md:hidden", open && "rotate-180")}
            />
          </div>
        )}
      </div>

      {open && (
        <div id={panelId} className={cn("mx-3 mb-3 space-y-4 rounded-xl border p-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200 md:mx-4 md:mb-4 md:p-4", panelColor[document.type] ?? panelColor.custom)}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <div className={cn(tileClass, "col-span-2 sm:col-span-1")}>
              <dt className="text-xs text-muted-foreground">{config.numberLabel}</dt>
              <dd>
                {document.number ? (
                  <MaskedValue value={document.number} label={`${config.numberLabel} of ${document.title}`} className="-my-1 -mr-1.5" />
                ) : (
                  <span className="text-sm text-muted-foreground">Not added yet</span>
                )}
              </dd>
            </div>
            {facts.map((fact) => (
              <div key={fact.label} className={cn(tileClass, fact.wide && "col-span-2 sm:col-span-3")}>
                <dt className="truncate text-xs text-muted-foreground">{fact.label}</dt>
                <dd className={cn("text-sm break-words", fact.tone ? cn("font-medium", fact.tone) : "text-foreground", fact.mono && "font-mono tabular-nums")}>
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>

          <PanelSection title="Files" count={document.files.length} empty="No files attached">
            {document.files.map((file) => {
              const FileIcon = file.kind === "pdf" ? FileText : ImageIcon;
              return (
                <li key={file.id} className="min-w-0">
                  <button type="button" onClick={onOpen} aria-label={`Preview ${file.name}`} className={chipClass}>
                    <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", file.kind === "pdf" ? "bg-destructive/10 text-destructive" : "bg-info/10 text-info")}>
                      <FileIcon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatFileSize(file.sizeKb)}</span>
                  </button>
                </li>
              );
            })}
          </PanelSection>

          {linked.length > 0 && (
            <PanelSection title="Linked documents" count={linked.length}>
              {linked.map((item) => {
                const itemConfig = getDocumentType(item.type);
                const ItemIcon = itemConfig.icon;
                return (
                  <li key={item.id} className="min-w-0">
                    <button type="button" onClick={() => onOpenDocument(item.id)} aria-label={`Open linked ${item.title}`} className={chipClass}>
                      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg text-card", typeEdge[item.type] ?? typeEdge.custom)}>
                        <ItemIcon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      <Link2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </PanelSection>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={() => onAction("share")} className="h-11 flex-1 rounded-xl sm:flex-none md:h-9">
              <Share2 aria-hidden />
              Share
            </Button>
            <Button variant="outline" onClick={onOpen} className="h-11 flex-1 rounded-xl bg-card sm:flex-none md:h-9">
              <Maximize2 aria-hidden />
              Full preview
            </Button>
            <Button variant="ghost" onClick={() => onAction("edit")} className="h-11 rounded-xl text-muted-foreground max-sm:flex-1 md:h-9">
              <Pencil aria-hidden />
              Edit
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

const tileClass = "min-w-0";

const panelColor: Record<DocumentTypeId, string> = {
  aadhaar: "border-doc-aadhaar/25 bg-doc-aadhaar/8",
  pan: "border-doc-pan/25 bg-doc-pan/8",
  passport: "border-doc-passport/25 bg-doc-passport/8",
  "driving-license": "border-doc-license/25 bg-doc-license/8",
  "voter-id": "border-doc-voter/25 bg-doc-voter/8",
  certificate: "border-doc-certificate/25 bg-doc-certificate/8",
  marksheet: "border-doc-marksheet/25 bg-doc-marksheet/8",
  medical: "border-cat-medical/25 bg-cat-medical/8",
  insurance: "border-cat-insurance/25 bg-cat-insurance/8",
  custom: "border-cat-document/25 bg-cat-document/8",
};

const chipClass =
  "flex h-12 w-full min-w-0 items-center gap-2.5 rounded-xl border bg-card pr-3 pl-2 text-left text-sm text-card-foreground shadow-card outline-none transition-colors duration-150 hover:border-foreground/15 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring md:h-11";

function PanelSection({ title, count, empty, children }: { title: string; count: number; empty?: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 flex items-baseline gap-1.5 text-xs font-medium text-muted-foreground">
        {title}
        {count > 0 && <span className="tabular-nums">{count}</span>}
      </h4>
      {count > 0 ? <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{children}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}
