"use client";

import type { VaultDocument } from "@/lib/types";
import { documentTypeLabel } from "@/lib/document-types";
import { formatRelative } from "@/lib/format";
import { useItemMeta } from "@/lib/vault-store";
import { DocumentThumb } from "@/components/documents/document-thumb";

type RecentDocumentsProps = {
  documents: VaultDocument[];
  onOpen: (id: string) => void;
};

const LIMIT = 6;

export function RecentDocuments({ documents, onOpen }: RecentDocumentsProps) {
  const meta = useItemMeta();
  const recent = documents
    .flatMap((doc) => {
      const at = meta[doc.id]?.accessedAt;
      return at ? [{ doc, at }] : [];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, LIMIT);

  if (recent.length < 2) return null;

  return (
    <section aria-labelledby="recent-documents" className="space-y-3">
      <h2 id="recent-documents" className="text-sm font-semibold tracking-tight">
        Recently opened
      </h2>
      <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {recent.map(({ doc, at }) => (
          <li key={doc.id} className="shrink-0 snap-start">
            <button
              type="button"
              onClick={() => onOpen(doc.id)}
              aria-label={`Open ${doc.title}, opened ${formatRelative(at)}`}
              className="flex h-14 w-56 items-center gap-3 rounded-xl border bg-card px-2 text-left outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <DocumentThumb document={doc} className="w-14" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{doc.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {documentTypeLabel(doc)}, {formatRelative(at)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
