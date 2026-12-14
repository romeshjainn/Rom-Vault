"use client";

import { useCallback } from "react";
import { uploadAttachment } from "@/lib/files/attachments";
import type { DocumentFile } from "@/lib/types";
import { documentFileFromAttachment } from "@/components/files/attachment-ref";
import { VaultLockedError } from "@/components/files/use-attachment-actions";
import { useFilesContext } from "@/components/files/use-files-context";

export function useAttachFiles() {
  const { userId, vaultKey, supabase, queue } = useFilesContext();

  return useCallback(
    async (files: File[], itemId: string | null, extra: Partial<Pick<DocumentFile, "derivedFrom" | "pages">> = {}): Promise<DocumentFile[]> => {
      if (!userId || !vaultKey) throw new VaultLockedError();
      const stored: DocumentFile[] = [];
      for (const file of files) {
        const attachment = await uploadAttachment({ file, userId, vaultKey, supabase, queue, itemId });
        stored.push({ ...documentFileFromAttachment(attachment), ...extra });
      }
      return stored;
    },
    [userId, vaultKey, supabase, queue],
  );
}
