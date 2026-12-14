"use client";

import { FileText, Share2 } from "lucide-react";
import type { DocumentFile } from "@/lib/types";
import { formatFileSize, plural } from "@/lib/format";
import { Button } from "@/components/ui/button";

export function derivedFiles(files: DocumentFile[]) {
  return files.filter((file) => file.derivedFrom && file.derivedFrom.length > 0);
}

type GeneratedPdfsProps = { files: DocumentFile[]; onShare?: (fileId: string) => void };

export function GeneratedPdfs({ files, onShare }: GeneratedPdfsProps) {
  const generated = derivedFiles(files);
  if (generated.length === 0) return null;
  return (
    <section aria-labelledby="generated-pdfs-heading" className="space-y-2">
      <h3 id="generated-pdfs-heading" className="text-xs font-medium text-muted-foreground">
        Generated PDFs
      </h3>
      <ul className="space-y-2">
        {generated.map((file) => {
          const sources = file.derivedFrom!.map((id) => files.find((item) => item.id === id)?.name).filter(Boolean);
          return (
            <li key={file.id} className="flex items-center gap-3 rounded-xl border bg-card p-2.5 pl-3 shadow-card">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <FileText className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{file.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  From {plural(file.derivedFrom!.length, "image")}
                  {sources.length > 0 && sources.length <= 2 ? `: ${sources.join(", ")}` : ""} · {formatFileSize(file.sizeKb)}
                </span>
              </span>
              {onShare && (
                <Button variant="outline" size="icon" className="size-11 shrink-0 bg-card md:size-8" aria-label={`Share ${file.name}`} onClick={() => onShare(file.id)}>
                  <Share2 aria-hidden />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
