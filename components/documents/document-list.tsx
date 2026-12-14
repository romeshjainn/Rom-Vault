"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Layers, Pin, Plus } from "lucide-react";
import type { VaultDocument } from "@/lib/types";
import { documentCategories, groupDocumentSets, isPinned } from "@/lib/document-types";
import { plural } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { DocumentAction } from "@/components/documents/document-actions-menu";
import { DocumentRow } from "@/components/documents/document-row";

type DocumentListProps = {
  documents: VaultDocument[];
  stacked: boolean;
  selectedIds?: string[];
  onOpen: (id: string) => void;
  onAction: (id: string, action: DocumentAction) => void;
  onAddToSet: (set: string) => void;
};

const listClass = "flex flex-col gap-2.5";

export function DocumentList({ documents, stacked, selectedIds, onOpen, onAction, onAddToSet }: DocumentListProps) {
  const [openSets, setOpenSets] = useState<string[]>([]);

  const row = (doc: VaultDocument) => (
    <DocumentRow
      key={doc.id}
      document={doc}
      selection={selectedIds && (selectedIds.includes(doc.id) ? "selected" : "unselected")}
      onOpen={() => onOpen(doc.id)}
      onOpenDocument={onOpen}
      onAction={(action) => onAction(doc.id, action)}
    />
  );

  if (!stacked) return <ul className={listClass}>{documents.map(row)}</ul>;

  const toggle = (set: string) => setOpenSets((sets) => (sets.includes(set) ? sets.filter((entry) => entry !== set) : [...sets, set]));

  const rows = (docs: VaultDocument[]) =>
    groupDocumentSets(docs).map(({ set, docs: members }) => {
      if (!set) return row(members[0]);
      const open = openSets.includes(set);
      return (
        <li key={`set:${set}`} className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-card">
          <div className="relative flex min-w-0 items-center gap-3 py-3 pl-3 md:gap-4 md:pl-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Layers className="size-5" aria-hidden />
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? `Close set ${set}` : `Open set ${set}, ${plural(members.length, "document")}`}
              onClick={() => toggle(set)}
              className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              <span className="block truncate text-sm font-medium">{set}</span>
              <span className="mt-0.5 block truncate text-sm text-muted-foreground">{plural(members.length, "document")} in this set</span>
            </button>
            {open && (
              <Button variant="ghost" className="relative z-10 h-11 text-muted-foreground md:h-8" onClick={() => onAddToSet(set)}>
                <Plus aria-hidden />
                <span className="max-sm:sr-only">Add to set</span>
              </Button>
            )}
            {open ? (
              <ChevronDown className="mr-3 size-4 shrink-0 text-muted-foreground" aria-hidden />
            ) : (
              <ChevronRight className="mr-3 size-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
          </div>
          {open && <ul className="flex flex-col gap-2 border-t bg-subtle p-2.5">{members.map(row)}</ul>}
        </li>
      );
    });

  const pinned = documents.filter(isPinned);
  const groups = documentCategories
    .map((category) => ({ category, docs: documents.filter((doc) => !isPinned(doc) && category.types.includes(doc.type)) }))
    .filter((group) => group.docs.length > 0);

  return (
    <div className="space-y-8">
      {pinned.length > 0 && (
        <section aria-labelledby="group-pinned">
          <h3 id="group-pinned" className="mb-2.5 flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Pin className="size-3.5 text-primary" aria-hidden />
            Pinned
            <span className="font-normal text-muted-foreground tabular-nums">{pinned.length}</span>
          </h3>
          <ul className={listClass}>{pinned.map(row)}</ul>
        </section>
      )}
      {groups.map(({ category, docs }) => (
        <section key={category.id} aria-labelledby={`group-${category.id}`}>
          <h3 id={`group-${category.id}`} className="mb-2.5 flex items-baseline gap-2 text-sm font-semibold tracking-tight">
            {category.label}
            <span className="font-normal text-muted-foreground tabular-nums">{docs.length}</span>
          </h3>
          <ul className={listClass}>{rows(docs)}</ul>
        </section>
      ))}
    </div>
  );
}
