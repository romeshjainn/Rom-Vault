"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, ImageIcon, Plus, ScanLine, UploadCloud, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentFile } from "@/lib/types";
import { formatFileSize } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ATTACHMENT_ACCEPT } from "@/components/files/attachment-ref";
import { FileThumbnail } from "@/components/files/file-thumbnail";
import { FileViewer } from "@/components/files/file-viewer";
import { UploadRow } from "@/components/files/upload-row";
import { useAttachmentActions } from "@/components/files/use-attachment-actions";
import { useUploadQueue } from "@/components/files/use-upload-queue";
import { DocumentScanner } from "@/components/scanner/document-scanner";

type FileDropzoneProps = {
  files: DocumentFile[];
  onChange: (files: DocumentFile[]) => void;
  onBusyChange?: (busy: boolean) => void;
};

export function FileDropzone({ files, onChange, onBusyChange }: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const id = useId();
  const inputId = `${id}-files`;
  const galleryId = `${id}-gallery`;
  const filesRef = useRef(files);
  const uploadedHere = useRef(new Set<string>());
  const { remove } = useAttachmentActions();
  const queue = useUploadQueue({
    onUploaded: (file) => {
      uploadedHere.current.add(file.id);
      const next = [...filesRef.current, file];
      filesRef.current = next;
      onChange(next);
    },
  });
  const hasFiles = files.length > 0 || queue.entries.length > 0;
  const count = files.length;

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    onBusyChange?.(queue.busy);
  }, [queue.busy, onBusyChange]);

  function moveUp(index: number) {
    if (index <= 0) return;
    const next = [...filesRef.current];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    filesRef.current = next;
    onChange(next);
  }

  function add(list: FileList | null) {
    queue.add(list);
  }

  function removeFile(file: DocumentFile) {
    const next = filesRef.current.filter((item) => item.id !== file.id);
    filesRef.current = next;
    onChange(next);
    if (uploadedHere.current.delete(file.id)) void remove(file).catch(() => undefined);
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">
        Files {count > 0 && <span className="font-normal text-muted-foreground tabular-nums">{count}</span>}
      </legend>
      <p className="-mt-2 text-xs text-muted-foreground">Add the front and back. The first file shows first.</p>

      {hasFiles && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {files.map((file, index) => {
            return (
              <li
                key={file.id}
                className="flex min-w-0 items-center gap-3 rounded-lg border bg-card py-1.5 pr-1 pl-1.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
              >
                <button
                  type="button"
                  aria-label={`Preview ${file.name}`}
                  onClick={() => setViewingId(file.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FileThumbnail file={file} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{file.name}</span>
                    <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                      {file.kind === "pdf" ? "PDF" : "Image"} · {formatFileSize(file.sizeKb)}
                    </span>
                  </span>
                </button>
                {index > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-muted-foreground md:size-8"
                    aria-label={`Move ${file.name} earlier`}
                    onClick={() => moveUp(index)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground md:size-8"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeFile(file)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
          {queue.entries.map((entry) => (
            <li key={entry.id} className="min-w-0">
              <UploadRow entry={entry} onCancel={queue.cancel} onRetry={queue.retry} onDismiss={queue.dismiss} />
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
        <button type="button" onClick={() => setScanning(true)} className="press flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border bg-card text-sm font-medium shadow-card hover:bg-muted/50 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ScanLine className="size-5 text-primary" aria-hidden />
          Scan document
        </button>
        <div className="md:hidden">
          <input
            id={galleryId}
            type="file"
            accept="image/*"
            multiple
            className="peer sr-only"
            onChange={(event) => {
              add(event.target.files);
              event.target.value = "";
            }}
          />
          <label
            htmlFor={galleryId}
            className="press flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border bg-card text-sm font-medium shadow-card hover:bg-muted/50 peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
          >
            <ImageIcon className="size-5 text-primary" aria-hidden />
            From gallery
          </label>
        </div>
      </div>

      <input
        id={inputId}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="peer sr-only"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer items-center rounded-xl border border-dashed bg-subtle text-left transition-colors duration-150 hover:border-foreground/20 hover:bg-muted/40 peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
          hasFiles ? "min-h-12 gap-3 px-3 py-2" : "flex-col px-4 py-4 text-center md:py-7",
          dragging && "border-primary bg-primary/5"
        )}
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground shadow-card",
            hasFiles ? "size-8" : "size-11"
          )}
        >
          {hasFiles ? <Plus className="size-4" aria-hidden /> : <UploadCloud className="size-5" aria-hidden />}
        </span>
        <span className={cn("min-w-0", !hasFiles && "mt-3")}>
          <span className="block text-sm font-medium">
            {hasFiles ? (
              "Add more files"
            ) : (
              <>
                <span className="md:hidden">Choose a file</span>
                <span className="hidden md:inline">
                  Drop files here or <span className="text-primary">browse</span>
                </span>
              </>
            )}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">PDF or image · encrypted · up to 25 MB each</span>
        </span>
      </label>
      <FileViewer files={files} activeId={viewingId} onActiveChange={setViewingId} />
      <DocumentScanner open={scanning} onOpenChange={setScanning} onFiles={(scanned) => queue.add(scanned)} />
    </fieldset>
  );
}
