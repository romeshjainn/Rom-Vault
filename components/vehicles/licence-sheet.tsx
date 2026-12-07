"use client";

import { useState } from "react";
import { IdCard, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultDocument } from "@/lib/types";
import { getExpiryStatus, lastFour } from "@/lib/format";
import { renewalToneStyles } from "@/lib/vehicles";
import { Button } from "@/components/ui/button";
import { DocumentDetailSheet } from "@/components/documents/document-detail-sheet";
import { useDownloadFiles } from "@/components/files/use-download-files";

type LicenceSheetProps = { licence: VaultDocument };

export function LicenceSheet({ licence }: LicenceSheetProps) {
  const [open, setOpen] = useState(false);
  const downloadFiles = useDownloadFiles();
  const status = getExpiryStatus(licence.expiresOn);
  const tone = renewalToneStyles[status?.tone ?? "missing"];
  const ending = lastFour(licence.number);
  const needsRenewal = status?.tone === "expired" || status?.tone === "urgent" || status?.tone === "soon";

  return (
    <>
      <Button
        variant="outline"
        aria-label={`Driving licence ending ${ending}${status ? `, ${status.label}` : ""}`}
        onClick={() => setOpen(true)}
        className="h-11 gap-2 px-3 md:h-9"
      >
        <IdCard aria-hidden />
        Licence
        <span className="font-mono text-xs text-muted-foreground tabular-nums">••{ending}</span>
        {needsRenewal && <TriangleAlert className={cn("size-3.5", tone.text)} aria-hidden />}
      </Button>
      <DocumentDetailSheet
        document={licence}
        open={open}
        onOpenChange={setOpen}
        onDownload={() => void downloadFiles(licence.files)}
      />
    </>
  );
}
