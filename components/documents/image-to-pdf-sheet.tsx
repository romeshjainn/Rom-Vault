"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { DocumentFile, VaultDocument } from "@/lib/types";
import { nowIso, plural } from "@/lib/format";
import { buildPdf } from "@/lib/pdf/to-jpeg";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DetailOverlay } from "@/components/common/detail-overlay";
import { fileErrorMessage } from "@/components/files/file-errors";
import { FileThumbnail } from "@/components/files/file-thumbnail";
import { useAttachFiles } from "@/components/files/use-attach-files";
import { useFileBlob } from "@/components/files/use-file-blob";

type ImageToPdfSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId?: string;
  onShare: (documentId: string, fileId: string) => void;
};

const imagesOf = (doc: VaultDocument) => doc.files.filter((file) => file.kind === "image");

export function ImageToPdfSheet({ open, onOpenChange, documentId, onShare }: ImageToPdfSheetProps) {
  const { documents, actions } = useVault();
  const documentsRef = useRef(documents);
  useEffect(() => {
    documentsRef.current = documents;
  });
  const attach = useAttachFiles();
  const fetchBlob = useFileBlob();
  const candidates = documents.filter((doc) => imagesOf(doc).length > 0);
  const [chosenId, setChosenId] = useState(documentId ?? candidates[0]?.id);
  const doc = documents.find((item) => item.id === chosenId);
  const images = doc ? imagesOf(doc) : [];
  const [orders, setOrders] = useState<Record<string, string[]>>({});
  const [skipped, setSkipped] = useState<Record<string, string[]>>({});
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ documentId: string; file: DocumentFile } | null>(null);

  const order = doc ? [...(orders[doc.id] ?? []).filter((id) => images.some((file) => file.id === id)), ...images.map((file) => file.id).filter((id) => !(orders[doc.id] ?? []).includes(id))] : [];
  const ordered = order.map((id) => images.find((file) => file.id === id)!);
  const off = doc ? (skipped[doc.id] ?? []) : [];
  const selected = ordered.filter((file) => !off.includes(file.id));
  const fileName = (name.trim() || (doc ? `${doc.title} PDF` : "Images")).replace(/\.pdf$/i, "");

  function toggle(id: string) {
    if (!doc) return;
    setSkipped((current) => {
      const list = current[doc.id] ?? [];
      return { ...current, [doc.id]: list.includes(id) ? list.filter((item) => item !== id) : [...list, id] };
    });
  }

  function move(index: number, by: -1 | 1) {
    if (!doc) return;
    const next = [...order];
    const to = index + by;
    if (to < 0 || to >= next.length) return;
    [next[index], next[to]] = [next[to], next[index]];
    setOrders((current) => ({ ...current, [doc.id]: next }));
  }

  async function generate() {
    if (!doc || selected.length === 0) return;
    setBusy(true);
    try {
      const blobs = [];
      for (const file of selected) blobs.push({ blob: await fetchBlob(file) });
      const pdf = await buildPdf(blobs);
      const [stored] = await attach([new File([pdf], `${fileName}.pdf`, { type: "application/pdf" })], doc.id, {
        derivedFrom: selected.map((file) => file.id),
        pages: selected.length,
      });
      const latest = documentsRef.current.find((item) => item.id === doc.id) ?? doc;
      actions.save("documents", { ...latest, files: [...latest.files, stored], updatedAt: nowIso() });
      setMade({ documentId: doc.id, file: stored });
      toast.success("PDF saved", { description: `${stored.name} added to ${doc.title}` });
    } catch (error) {
      toast.error(fileErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <DetailOverlay
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      title="Image to PDF"
      description="Choose the images and their order. The PDF is saved with the document."
      footer={
        made ? (
          <div className="flex w-full gap-2">
            <Button variant="outline" className="h-11 flex-1 md:h-9" onClick={() => onOpenChange(false)}>
              Done
            </Button>
            <Button className="h-11 flex-1 md:h-9" onClick={() => onShare(made.documentId, made.file.id)}>
              <Share2 aria-hidden />
              Share PDF
            </Button>
          </div>
        ) : (
          <Button className="h-11 w-full md:h-9" disabled={busy || selected.length === 0} onClick={() => void generate()}>
            {busy ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <FileText aria-hidden />}
            {busy ? "Creating PDF…" : `Create PDF from ${plural(selected.length, "image")}`}
          </Button>
        )
      }
    >
      {candidates.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No document has an image yet. Add a photo to a document, or scan one, then come back.</p>
      ) : made ? (
        <div className="space-y-2 py-4 text-center">
          <p className="text-sm font-medium">{made.file.name}</p>
          <p className="text-sm text-muted-foreground">Saved in {doc?.title} with {plural(made.file.pages ?? 1, "page")}.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {!documentId && (
            <label className="block space-y-1.5 text-sm">
              <span className="text-muted-foreground">Document</span>
              <Select value={chosenId} onValueChange={setChosenId}>
                <SelectTrigger className="h-11! w-full bg-card md:h-9!" aria-label="Document">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          )}
          <ul className="space-y-2" aria-label="Images">
            {ordered.map((file, index) => {
              const on = !off.includes(file.id);
              return (
                <li key={file.id} className={cn("flex items-center gap-2 rounded-xl border bg-card p-2 shadow-card", !on && "opacity-60")}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={`Include ${file.name}`}
                    onClick={() => toggle(file.id)}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FileThumbnail file={file} className="size-12 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{file.name}</span>
                      <span className="block text-xs text-muted-foreground">{on ? `Page ${selected.indexOf(file) + 1}` : "Left out"}</span>
                    </span>
                  </button>
                  <Button variant="ghost" size="icon" className="size-11 md:size-8" aria-label={`Move ${file.name} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon" className="size-11 md:size-8" aria-label={`Move ${file.name} down`} disabled={index === ordered.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
          <label className="block space-y-1.5 text-sm">
            <span className="text-muted-foreground">PDF name</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder={doc ? `${doc.title} PDF` : "PDF name"} maxLength={80} className="h-11 md:h-9" />
          </label>
        </div>
      )}
    </DetailOverlay>
  );
}
