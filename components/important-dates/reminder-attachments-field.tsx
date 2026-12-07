"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Link2, Paperclip, X } from "lucide-react";
import type { DocumentFile } from "@/lib/types";
import { formatFileSize } from "@/lib/format";
import { domainOf } from "@/lib/notes";
import { MAX_REMINDER_LINKS } from "@/lib/important-dates";
import { normalizeUrl, urlField, validateUrl } from "@/lib/validation/url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inputClass } from "@/components/common/form-field";
import { ATTACHMENT_ACCEPT } from "@/components/files/attachment-ref";
import { FileThumbnail } from "@/components/files/file-thumbnail";
import { FileViewer } from "@/components/files/file-viewer";
import { UploadRow } from "@/components/files/upload-row";
import { useAttachmentActions } from "@/components/files/use-attachment-actions";
import { useUploadQueue } from "@/components/files/use-upload-queue";

type ReminderAttachmentsFieldProps = {
  files: DocumentFile[];
  urls: string[];
  link: string;
  linkError: string | null;
  onFilesChange: (files: DocumentFile[]) => void;
  onUrlsChange: (urls: string[]) => void;
  onLinkChange: (link: string) => void;
  onLinkError: (error: string | null) => void;
  onBusyChange: (busy: boolean) => void;
};

export function ReminderAttachmentsField({
  files,
  urls,
  link,
  linkError,
  onFilesChange,
  onUrlsChange,
  onLinkChange,
  onLinkError,
  onBusyChange,
}: ReminderAttachmentsFieldProps) {
  const id = useId();
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  const uploadedHere = useRef(new Set<string>());
  const { remove } = useAttachmentActions();
  const queue = useUploadQueue({
    onUploaded: (file) => {
      uploadedHere.current.add(file.id);
      change([...filesRef.current, file]);
    },
  });

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    onBusyChange(queue.busy);
  }, [queue.busy, onBusyChange]);

  function change(next: DocumentFile[]) {
    filesRef.current = next;
    onFilesChange(next);
  }

  function removeFile(file: DocumentFile) {
    change(filesRef.current.filter((item) => item.id !== file.id));
    if (uploadedHere.current.delete(file.id)) void remove(file).catch(() => undefined);
  }

  function addLink() {
    const error = validateUrl(link, { required: true });
    const url = normalizeUrl(link);
    if (error || !url) {
      onLinkError(error ?? "Enter a valid link, like example.com");
      return;
    }
    if (!urls.includes(url)) onUrlsChange([...urls, url]);
    onLinkChange("");
    setLinking(false);
  }

  function toggleLink() {
    if (linking) {
      onLinkChange("");
      onLinkError(null);
    }
    setLinking(!linking);
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-muted-foreground">
        Attachments<span className="font-normal text-muted-foreground"> · optional</span>
      </legend>

      {(files.length > 0 || urls.length > 0 || queue.entries.length > 0) && (
        <ul className="space-y-2">
          {files.map((file) => {
            return (
              <li key={file.id} className="flex min-w-0 items-center gap-3 rounded-lg border bg-card p-1">
                <button
                  type="button"
                  aria-label={`Preview ${file.name}`}
                  onClick={() => setViewingId(file.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FileThumbnail file={file} />
                  <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                </button>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{formatFileSize(file.sizeKb)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground md:size-8"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeFile(file)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
          {urls.map((url) => (
            <li key={url} className="flex min-w-0 items-center gap-3 rounded-lg border bg-card py-1 pr-1 pl-3">
              <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm">{domainOf(url)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-muted-foreground md:size-8"
                aria-label={`Remove link to ${domainOf(url)}`}
                onClick={() => onUrlsChange(urls.filter((item) => item !== url))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
          {queue.entries.map((entry) => (
            <li key={entry.id} className="min-w-0">
              <UploadRow entry={entry} onCancel={queue.cancel} onRetry={queue.retry} onDismiss={queue.dismiss} />
            </li>
          ))}
        </ul>
      )}

      {linking && (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <Input
              {...urlField.input}
              autoFocus
              value={link}
              aria-label="Link"
              aria-invalid={linkError ? true : undefined}
              aria-describedby={linkError ? `${id}-link-error` : undefined}
              onChange={(event) => {
                onLinkChange(event.target.value);
                onLinkError(null);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                addLink();
              }}
              className={inputClass}
            />
            <Button type="button" variant="outline" className="h-11 px-3 md:h-9" onClick={addLink}>
              Add
            </Button>
          </div>
          {linkError && (
            <p id={`${id}-link-error`} className="text-xs text-destructive">
              {linkError}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            queue.add(event.target.files);
            event.target.value = "";
          }}
        />
        <Button type="button" variant="outline" className="h-11 flex-1 md:h-9" onClick={() => inputRef.current?.click()}>
          <Paperclip aria-hidden />
          Image or PDF
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1 md:h-9"
          aria-expanded={linking}
          disabled={urls.length >= MAX_REMINDER_LINKS && !linking}
          onClick={toggleLink}
        >
          <Link2 aria-hidden />
          {linking ? "Cancel link" : "Link"}
        </Button>
      </div>
      <FileViewer files={files} activeId={viewingId} onActiveChange={setViewingId} />
    </fieldset>
  );
}
