"use client";

import { useId, useState } from "react";
import { Check, Link2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultDocument } from "@/lib/types";
import { documentTypeLabel, matchesDocumentQuery } from "@/lib/document-types";
import { MAX_LINKS } from "@/lib/relations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inputClass } from "@/components/common/form-field";

type DocumentLinksFieldProps = {
  documents: VaultDocument[];
  linkedIds: string[];
  onChange: (ids: string[]) => void;
};

export function DocumentLinksField({ documents, linkedIds, onChange }: DocumentLinksFieldProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const linked = documents.filter((doc) => linkedIds.includes(doc.id));
  const matches = documents.filter((doc) => matchesDocumentQuery(doc, query));
  const full = linkedIds.length >= MAX_LINKS;

  function toggle(docId: string) {
    if (linkedIds.includes(docId)) onChange(linkedIds.filter((item) => item !== docId));
    else if (!full) onChange([...linkedIds, docId]);
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-muted-foreground">
        Linked documents<span className="font-normal text-muted-foreground"> · optional</span>
      </legend>

      {linked.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Linked documents">
          {linked.map((doc) => (
            <li key={doc.id} className="flex min-w-0 items-center rounded-lg border bg-card pl-3 text-sm">
              <span className="truncate">{doc.title}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground md:size-8"
                aria-label={`Unlink ${doc.title}`}
                onClick={() => toggle(doc.id)}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" variant="outline" className="h-11 w-full md:h-9" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Link2 aria-hidden />
        {open ? "Done linking" : "Link documents"}
      </Button>

      {open && (
        <div id={id} className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={query}
              aria-label="Search documents to link"
              placeholder="Search your documents"
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              className={cn(inputClass, "pl-9")}
            />
          </div>
          <ul className="max-h-64 divide-y overflow-y-auto overscroll-contain rounded-lg border bg-card" aria-label="Documents you can link">
            {matches.map((doc) => {
              const checked = linkedIds.includes(doc.id);
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-disabled={!checked && full}
                    onClick={() => toggle(doc.id)}
                    className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{doc.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{documentTypeLabel(doc)}</span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border",
                        checked ? "border-primary bg-primary text-primary-foreground" : "bg-background"
                      )}
                    >
                      {checked && <Check className="size-3.5" />}
                    </span>
                  </button>
                </li>
              );
            })}
            {matches.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">No documents match.</li>}
          </ul>
          {full && <p className="text-xs text-muted-foreground">You can link up to {MAX_LINKS} items.</p>}
        </div>
      )}
    </fieldset>
  );
}
