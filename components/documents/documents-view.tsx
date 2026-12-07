"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, SearchX, Upload } from "lucide-react";
import { toast } from "sonner";
import { ShareRequestError } from "@/lib/sharing/client";
import type { DocumentFile, Share, VaultDocument } from "@/lib/types";
import {
  allDocumentTags,
  documentExpiryStatus,
  documentTags,
  documentTypes,
  matchesDocumentQuery,
  missingParts,
  needsDocumentRenewal,
  nextTitle,
  sortDocuments,
  type DocumentSort,
} from "@/lib/document-types";
import { formatDateTime, plural } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useBackHandler } from "@/lib/native/back-navigation";
import { hasLink } from "@/lib/relations";
import { byId, isShareLive } from "@/lib/selectors";
import { vehiclePapers } from "@/lib/vehicles";
import { useVault, useTrackAccess } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { FormOverlay } from "@/components/common/form-overlay";
import { ALL_TAGS, DocumentToolbar, type DocumentFilter } from "@/components/documents/document-toolbar";
import { DocumentDetailSheet } from "@/components/documents/document-detail-sheet";
import type { DocumentAction } from "@/components/documents/document-actions-menu";
import { DocumentCategories } from "@/components/documents/document-categories";
import { DocumentList } from "@/components/documents/document-list";
import { RecentDocuments } from "@/components/documents/recent-documents";
import { DocumentForm, type DocumentSubmit, type DocumentTemplate } from "@/components/documents/document-form";
import { storedFileRef } from "@/components/files/attachment-ref";
import { useDownloadFiles } from "@/components/files/use-download-files";
import { ShareDocumentSheet } from "@/components/documents/share-document-sheet";
import { SelectionBar } from "@/components/documents/selection-bar";
import { VehiclePapers } from "@/components/documents/vehicle-papers";

type DocumentsViewProps = {
  initialId?: string;
  startAdding?: boolean;
};

type Panel = "detail" | "edit" | "add" | "delete" | "share" | "revoke" | "bulk-delete" | null;

type ShareTarget = { ids: string[]; fromDetail: boolean; key: number; revoke?: Share };

const FORM_ID = "document-form";
const OVERLAY_EXIT_MS = 200;

function matchesFilter(doc: VaultDocument, filter: DocumentFilter) {
  if (filter === "all") return true;
  if (filter === "favorites") return Boolean(doc.favorite);
  if (filter === "expired") return documentExpiryStatus(doc)?.tone === "expired";
  if (filter === "attention") return needsDocumentRenewal(doc) && documentExpiryStatus(doc)?.tone !== "expired";
  if (filter === "incomplete") return missingParts(doc).length > 0;
  return doc.type === filter;
}

const smartLabels: Record<"all" | "favorites" | "expired" | "attention" | "incomplete", string> = {
  all: "All documents",
  favorites: "Favorites",
  expired: "Expired",
  attention: "Due soon",
  incomplete: "Missing info",
};

function filterLabel(filter: DocumentFilter) {
  if (filter in smartLabels) return smartLabels[filter as keyof typeof smartLabels];
  return documentTypes.find((type) => type.id === filter)?.label ?? "Documents";
}

const emptyFilterCopy: Partial<Record<DocumentFilter, { title: string; description: string }>> = {
  favorites: { title: "No favorites yet", description: "Open a document and tap the star to keep it here." },
  expired: { title: "Nothing has expired", description: "Every document with an expiry date is still valid." },
  attention: { title: "Nothing is due soon", description: "Documents close to their expiry date will show up here." },
  incomplete: { title: "Everything is complete", description: "All documents have their number, expiry date and file." },
};

function panelFor(initialId: string | undefined, startAdding: boolean | undefined): Panel {
  if (startAdding) return "add";
  return initialId ? "detail" : null;
}

export function DocumentsView({ initialId, startAdding }: DocumentsViewProps) {
  const { documents, vehicles, shares, profile, actions } = useVault();
  const router = useRouter();
  const downloadFiles = useDownloadFiles();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DocumentFilter>("all");
  const [sort, setSort] = useState<DocumentSort>("urgency");
  const [tagFilter, setTagFilter] = useState(ALL_TAGS);
  const [selecting, setSelecting] = useState(false);
  const deleteFromMenu = useRef(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel>(panelFor(initialId, startAdding));
  const [subjectId, setSubjectId] = useState<string | null>(initialId ?? null);
  const [form, setForm] = useState<{ mode: "add" | "edit"; key: number; template?: DocumentTemplate }>({ mode: "add", key: 0 });
  const deleted = useRef(false);
  const [share, setShare] = useState<ShareTarget>({ ids: [], fromDetail: false, key: 0 });
  const [link, setLink] = useState({ initialId, startAdding });

  if (link.initialId !== initialId || link.startAdding !== startAdding) {
    setLink({ initialId, startAdding });
    if (startAdding || initialId) {
      setSubjectId(initialId ?? null);
      setForm((current) => ({ mode: "add", key: current.key + 1 }));
      setPanel(panelFor(initialId, startAdding));
    }
  }

  const found = byId(documents, subjectId ?? undefined) ?? null;
  const [held, setHeld] = useState<VaultDocument | null>(found);
  if (found && found !== held) setHeld(found);
  const subject = found ?? held;
  useTrackAccess("documents", found?.id, panel === "detail");

  const reportedMissing = useRef<string | null>(null);
  useEffect(() => {
    if (!initialId || startAdding || reportedMissing.current === initialId) return;
    if (documents.some((doc) => doc.id === initialId)) return;
    reportedMissing.current = initialId;
    toast.error("Document not found", { description: "It may have been deleted." });
    router.replace("/documents", { scroll: false });
  }, [initialId, startAdding, documents, router]);

  const shareDocs = share.ids.map((id) => byId(documents, id)).filter((doc): doc is VaultDocument => Boolean(doc));
  const liveShares = shares.filter(isShareLive);
  const liveCount = (id: string) => liveShares.filter((item) => item.documentIds.includes(id)).length;

  const counts = useMemo(() => {
    const result = { all: documents.length } as Record<DocumentFilter, number>;
    for (const key of ["favorites", "expired", "attention", "incomplete"] as const) result[key] = documents.filter((doc) => matchesFilter(doc, key)).length;
    for (const type of documentTypes) result[type.id] = documents.filter((doc) => doc.type === type.id).length;
    return result;
  }, [documents]);

  const tags = useMemo(() => allDocumentTags(documents), [documents]);
  const activeTag = tagFilter !== ALL_TAGS && tags.includes(tagFilter) ? tagFilter : ALL_TAGS;

  const visible = useMemo(() => {
    const matched = documents.filter(
      (doc) =>
        matchesFilter(doc, filter) && (activeTag === ALL_TAGS || documentTags(doc).includes(activeTag)) && matchesDocumentQuery(doc, query)
    );
    return sortDocuments(matched, sort);
  }, [documents, query, filter, activeTag, sort]);
  const filtered = Boolean(query.trim()) || filter !== "all" || activeTag !== ALL_TAGS;

  const papers = filter === "all" && activeTag === ALL_TAGS && !selecting ? vehiclePapers(vehicles, query) : [];

  const visiblePicked = picked.filter((id) => visible.some((doc) => doc.id === id));

  function switchTo(next: Panel) {
    setPanel(null);
    window.setTimeout(() => setPanel(next), OVERLAY_EXIT_MS);
  }

  function changeQuery(value: string) {
    setQuery(value);
    setPicked([]);
  }

  function changeFilter(value: DocumentFilter) {
    setFilter(value);
    setPicked([]);
  }

  function changeTag(value: string) {
    setTagFilter(value);
    setPicked([]);
  }

  function resetFilters() {
    changeQuery("");
    setFilter("all");
    setTagFilter(ALL_TAGS);
  }

  function clearDeepLink() {
    if (initialId || startAdding) router.replace("/documents", { scroll: false });
  }

  function closePanel() {
    setPanel(null);
    clearDeepLink();
  }

  function setSelectMode(value: boolean) {
    setSelecting(value);
    setPicked([]);
  }

  useBackHandler(selecting, () => {
    setSelectMode(false);
    return "handled";
  });

  function open(id: string) {
    if (selecting) {
      setPicked((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
      return;
    }
    setSubjectId(id);
    setPanel("detail");
  }

  function openAdd(template?: DocumentTemplate) {
    setForm((current) => ({ mode: "add", key: current.key + 1, template }));
    setPanel("add");
  }

  function templateFrom(doc: VaultDocument): DocumentTemplate {
    const { type, holder, issuer, set, customTypeLabel } = doc;
    const values: Record<string, string> = doc.values.course ? { course: doc.values.course } : {};
    return { type, holder, issuer, set, customTypeLabel, values, title: nextTitle(doc.title) };
  }

  function addToSet(set: string) {
    const last = documents
      .filter((doc) => doc.set === set)
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
      .at(-1);
    openAdd(last && templateFrom(last));
  }

  function syncLinks(id: string, linkedIds: string[]) {
    const self = { collection: "documents" as const, id };
    for (const doc of documents) {
      if (doc.id === id || linkedIds.includes(doc.id)) continue;
      if (hasLink(doc.links, self) || hasLink(byId(documents, id)?.links, { collection: "documents", id: doc.id })) {
        actions.unlink(self, { collection: "documents", id: doc.id });
      }
    }
    const refs = linkedIds.map((docId) => ({ collection: "documents" as const, id: docId }));
    if (refs.length > 0) actions.link(self, refs);
  }

  function openEdit() {
    setForm((current) => ({ mode: "edit", key: current.key + 1 }));
    switchTo("edit");
  }

  function download(doc: VaultDocument) {
    return downloadFiles(doc.files);
  }

  function openShare(ids: string[], fromDetail: boolean) {
    setShare((current) => ({ ids, fromDetail, key: current.key + 1 }));
    if (fromDetail) switchTo("share");
    else setPanel("share");
  }

  function closeShare() {
    if (share.fromDetail && subject && byId(documents, subject.id)) switchTo("detail");
    else setPanel(null);
  }

  function discardFiles(files: DocumentFile[]) {
    const ids = files.filter((file) => storedFileRef(file)).map((file) => file.id);
    if (ids.length === 0) return;
    void actions
      .discardAttachments(ids)
      .then((failed) => {
        if (failed > 0)
          toast.warning(`Couldn't delete ${plural(failed, "removed file")} yet`, { description: "Vault will try again the next time it syncs." });
      })
      .catch(() => undefined);
  }

  function save(doc: VaultDocument, { linkedIds, addAnother }: DocumentSubmit) {
    const editing = form.mode === "edit";
    const current = byId(documents, doc.id);
    const next: VaultDocument = current ? { ...doc, links: current.links, favorite: current.favorite } : doc;
    actions.save("documents", next);
    syncLinks(doc.id, linkedIds);
    haptic("success");
    setSubjectId(doc.id);
    if (current) discardFiles(current.files.filter((file) => !next.files.some((kept) => kept.id === file.id)));
    if (editing) {
      toast.success(`${doc.title} saved`);
      switchTo("detail");
    } else {
      toast.success(`${doc.title} added`, { description: plural(doc.files.length, "file") + " attached" });
      if (addAnother) openAdd(templateFrom(doc));
      else closePanel();
    }
  }

  function toggleFavorite(doc: VaultDocument) {
    const favorite = !doc.favorite;
    actions.save("documents", { ...doc, favorite: favorite || undefined });
    toast.success(favorite ? `${doc.title} added to favorites` : `${doc.title} removed from favorites`);
  }

  function confirmDelete() {
    if (!subject) return;
    reportedMissing.current = subject.id;
    const undo = actions.remove("documents", subject.id);
    setSubjectId(null);
    setPicked((ids) => ids.filter((id) => id !== subject.id));
    deleted.current = true;
    toast.success(`${subject.title} deleted`, { action: { label: "Undo", onClick: undo } });
  }

  function confirmBulkDelete() {
    const undo = visiblePicked.map((id) => actions.remove("documents", id));
    setSelectMode(false);
    setPanel(null);
    toast.success(`${plural(undo.length, "document")} deleted`, {
      action: { label: "Undo", onClick: () => undo.forEach((restore) => restore()) },
    });
  }

  function confirmRevoke() {
    if (!share.revoke) return;
    actions
      .revokeShare(share.revoke.id)
      .then(() => toast("Link revoked", { description: "It no longer opens for anyone." }))
      .catch((error: unknown) =>
        toast.error("Couldn't revoke the link", {
          description: error instanceof ShareRequestError ? error.message : "Check your connection and try again.",
        })
      );
  }

  function runAction(id: string, action: DocumentAction) {
    const doc = byId(documents, id);
    if (!doc) return;
    if (action === "open") open(id);
    else if (action === "download") void download(doc);
    else if (action === "share") openShare([id], false);
    else if (action === "favorite") toggleFavorite(doc);
    else {
      setSubjectId(id);
      if (action === "edit") {
        setForm((current) => ({ mode: "edit", key: current.key + 1 }));
        setPanel("edit");
      } else {
        deleteFromMenu.current = true;
        setPanel("delete");
      }
    }
  }

  const subjectShares = subject ? liveCount(subject.id) : 0;
  const editing = form.mode === "edit";
  const formOpen = panel === "add" || panel === "edit";

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-6">
      <DocumentToolbar
        query={query}
        onQueryChange={changeQuery}
        total={documents.length}
        sort={sort}
        onSortChange={setSort}
        tags={tags}
        tag={activeTag}
        onTagChange={changeTag}
        onAdd={() => openAdd()}
        selecting={selecting}
        onSelectingChange={setSelectMode}
      />

      {documents.length > 0 && (
        <DocumentCategories
          filter={filter}
          counts={counts}
          onFilterChange={changeFilter}
          className="lg:sticky lg:top-20 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start"
        />
      )}

      <div className="min-w-0 space-y-8 lg:col-start-2">
        {documents.length === 0 ? (
          <EmptyState icon={FileText} title="No documents yet" description="Upload a scan or photo of your Aadhaar, PAN or passport to keep it one tap away.">
            <Button onClick={() => openAdd()} className="h-11 md:h-9">
              <Upload aria-hidden />
              Upload document
            </Button>
          </EmptyState>
        ) : (
          <>
            {!filtered && !selecting && <RecentDocuments documents={documents} onOpen={open} />}

            <section aria-labelledby="documents-heading" className="space-y-4">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h2 id="documents-heading" className="text-sm font-semibold tracking-tight">
                  {query.trim() ? "Search results" : filterLabel(filter)}
                </h2>
                <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                  {plural(visible.length, "document")}
                  {activeTag !== ALL_TAGS && ` tagged #${activeTag}`}
                </p>
                {filtered && visible.length > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="-my-3 min-h-11 rounded-sm px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring md:my-0 md:min-h-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              {visible.length === 0 && query.trim() && papers.length > 0 ? null : visible.length === 0 ? (
                query.trim() || activeTag !== ALL_TAGS || !emptyFilterCopy[filter] ? (
                  <EmptyState
                    icon={SearchX}
                    title={query.trim() ? `No results for “${query.trim()}”` : "No documents match these filters"}
                    description="Try a different name, number or tag, or clear your filters."
                  >
                    <Button variant="outline" onClick={resetFilters} className="h-11 md:h-9">
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState icon={FileText} title={emptyFilterCopy[filter]!.title} description={emptyFilterCopy[filter]!.description}>
                    <Button variant="outline" onClick={resetFilters} className="h-11 md:h-9">
                      Show all documents
                    </Button>
                  </EmptyState>
                )
              ) : (
                <DocumentList
                  documents={visible}
                  stacked={!selecting && !filtered}
                  selectedIds={selecting ? picked : undefined}
                  onOpen={open}
                  onAction={runAction}
                  onAddToSet={addToSet}
                />
              )}
            </section>
          </>
        )}

        <VehiclePapers papers={papers} />

        {selecting && (
          <SelectionBar
            count={visiblePicked.length}
            total={visible.length}
            onSelectAll={() => setPicked(visible.map((doc) => doc.id))}
            onClear={() => setPicked([])}
            onShare={() => openShare(visiblePicked, false)}
            onDelete={() => setPanel("bulk-delete")}
            onCancel={() => setSelectMode(false)}
          />
        )}
      </div>

      <DocumentDetailSheet
        document={subject}
        open={panel === "detail"}
        onOpenChange={(isOpen) => (isOpen ? setPanel("detail") : closePanel())}
        onNavigate={closePanel}
        onToggleFavorite={() => subject && toggleFavorite(subject)}
        onEdit={openEdit}
        onShare={() => subject && openShare([subject.id], true)}
        onDownload={() => subject && void download(subject)}
        onDelete={() => switchTo("delete")}
      />

      <FormOverlay
        open={formOpen}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          if (editing) switchTo("detail");
          else closePanel();
        }}
        title={editing && subject ? `Edit ${subject.title}` : "Add document"}
        description={editing ? undefined : "Add a photo or file, then choose the type."}
        formId={FORM_ID}
        submitLabel={editing ? "Save changes" : "Add document"}
      >
        <DocumentForm
          key={form.key}
          id={FORM_ID}
          document={editing ? (subject ?? undefined) : undefined}
          holder={profile.name}
          tagSuggestions={tags}
          template={editing ? undefined : form.template}
          onSubmit={save}
        />
      </FormOverlay>

      <ShareDocumentSheet
        key={share.key}
        documents={shareDocs}
        open={panel === "share"}
        onOpenChange={(isOpen) => (isOpen ? setPanel("share") : closeShare())}
        onCreated={() => {
          if (!share.fromDetail) setSelectMode(false);
        }}
        onRevoke={(target) => {
          setShare((current) => ({ ...current, revoke: target }));
          switchTo("revoke");
        }}
      />

      <ConfirmDeleteDialog
        open={panel === "delete"}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          const fromMenu = deleteFromMenu.current;
          deleteFromMenu.current = false;
          if (deleted.current) {
            deleted.current = false;
            closePanel();
          } else if (fromMenu) setPanel(null);
          else switchTo("detail");
        }}
        title={`Delete ${subject?.title ?? "document"}?`}
        description={
          subject
            ? `Its details and ${plural(subject.files.length, "file")}${
                subjectShares > 0
                  ? ` will be removed, and ${plural(subjectShares, "active share link")} that ${subjectShares === 1 ? "includes" : "include"} it will be revoked`
                  : " will be removed"
              }.`
            : ""
        }
        onConfirm={confirmDelete}
      />

      <ConfirmDeleteDialog
        open={panel === "bulk-delete"}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPanel(null);
        }}
        title={`Delete ${plural(visiblePicked.length, "document")}?`}
        description={`Their details and files will be removed. ${
          visiblePicked.some((id) => liveCount(id) > 0) ? "Active share links that include them will be revoked. " : ""
        }You can undo right after deleting.`}
        onConfirm={confirmBulkDelete}
      />

      <ConfirmDeleteDialog
        open={panel === "revoke"}
        onOpenChange={(isOpen) => {
          if (!isOpen) switchTo("share");
        }}
        title="Revoke this link?"
        description={
          share.revoke
            ? `${share.revoke.link.url.replace("https://", "")} will stop working for anyone who has it. It was set to expire ${formatDateTime(share.revoke.link.expiresAt)}.`
            : ""
        }
        confirmLabel="Revoke"
        onConfirm={confirmRevoke}
      />
    </div>
  );
}
