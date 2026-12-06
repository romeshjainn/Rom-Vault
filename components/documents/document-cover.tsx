"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AlertCircle, FileX2, ImageOff, Loader2, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentTypeId, VaultDocument } from "@/lib/types";
import { getDocumentType } from "@/lib/document-types";
import { PdfPages } from "@/components/files/pdf-pages";
import { useFilePreview } from "@/components/files/use-file-preview";

const typeColor: Record<DocumentTypeId, { surface: string; edge: string }> = {
  aadhaar: { surface: "bg-doc-aadhaar/10", edge: "bg-doc-aadhaar" },
  pan: { surface: "bg-doc-pan/10", edge: "bg-doc-pan" },
  passport: { surface: "bg-doc-passport/10", edge: "bg-doc-passport" },
  "driving-license": { surface: "bg-doc-license/10", edge: "bg-doc-license" },
  "voter-id": { surface: "bg-doc-voter/10", edge: "bg-doc-voter" },
  certificate: { surface: "bg-doc-certificate/10", edge: "bg-doc-certificate" },
  marksheet: { surface: "bg-doc-marksheet/10", edge: "bg-doc-marksheet" },
  medical: { surface: "bg-cat-medical/10", edge: "bg-cat-medical" },
  insurance: { surface: "bg-cat-insurance/10", edge: "bg-cat-insurance" },
  custom: { surface: "bg-cat-document/10", edge: "bg-cat-document" },
};

type DocumentCoverProps = {
  document: VaultDocument;
  size?: "tile" | "row";
  className?: string;
};

function useSeen(element: Element | null) {
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!element || seen) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setSeen(true);
    }, { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, seen]);

  return seen;
}

function Notice({ icon: Icon, label, tone, row }: { icon: LucideIcon; label: string; tone?: string; row: boolean }) {
  return (
    <span className={cn("flex flex-col items-center justify-center gap-1.5 px-3 text-center text-muted-foreground", tone)}>
      <Icon className={row ? "size-4" : "size-5"} aria-hidden />
      {!row && <span className="text-xs leading-tight font-medium">{label}</span>}
    </span>
  );
}

export function DocumentCover({ document, size = "tile", className }: DocumentCoverProps) {
  const [element, setElement] = useState<HTMLSpanElement | null>(null);
  const [brokenUrl, setBrokenUrl] = useState("");
  const seen = useSeen(element);
  const file = document.files[0];
  const { state, stored, locked } = useFilePreview(seen ? file : undefined);
  const config = getDocumentType(document.type);
  const TypeIcon = config.icon;
  const row = size === "row";
  const color = typeColor[document.type] ?? typeColor.custom;

  let content: React.ReactNode;
  if (!file) {
    content = (
      <span className="flex flex-col items-center justify-center gap-2 px-3 text-center">
        <span className={cn("flex items-center justify-center rounded-full", config.accent, row ? "size-8" : "size-11")}>
          <TypeIcon className={row ? "size-4" : "size-5"} aria-hidden />
        </span>
        {!row && <span className="text-xs font-medium text-muted-foreground">No file attached</span>}
      </span>
    );
  } else if (!stored) {
    content = <Notice icon={FileX2} label="File unavailable" row={row} />;
  } else if (locked) {
    content = <Notice icon={Lock} label="Unlock to preview" row={row} />;
  } else if (state.status === "error") {
    content = <Notice icon={AlertCircle} label="Preview failed" tone="text-destructive" row={row} />;
  } else if (state.status === "ready") {
    if (!state.previewable || state.url === brokenUrl) {
      content = <Notice icon={ImageOff} label="No preview for this format" row={row} />;
    } else if (state.kind === "pdf") {
      const fallback = <Notice icon={Loader2} label="Rendering…" row={row} />;
      content = (
        <span className="absolute inset-0 overflow-hidden bg-white">
          <PdfPages blob={state.blob} name={file.name} thumbnail={fallback} />
        </span>
      );
    } else {
      const { url } = state;
      content = (
        <Image
          src={url}
          alt=""
          fill
          unoptimized
          sizes={row ? "64px" : "(min-width: 1280px) 280px, (min-width: 768px) 33vw, 50vw"}
          onError={() => setBrokenUrl(url)}
          className="object-cover motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200"
        />
      );
    }
  } else {
    content = <Loader2 className="size-4 text-muted-foreground/70 motion-safe:animate-spin" aria-hidden />;
  }

  return (
    <span
      ref={setElement}
      aria-hidden
      className={cn("relative flex items-center justify-center overflow-hidden", color.surface, className)}
    >
      {content}
      <span className={cn("absolute inset-x-0 bottom-0", row ? "h-0.5" : "h-1", color.edge)} />
    </span>
  );
}
