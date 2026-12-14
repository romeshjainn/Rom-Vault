"use client";

import { useCallback } from "react";
import { attachmentBlob, downloadAttachment } from "@/lib/files/attachments";
import type { DocumentFile } from "@/lib/types";
import { storedFileRef } from "@/components/files/attachment-ref";
import { VaultLockedError } from "@/components/files/use-attachment-actions";
import { useFilesContext } from "@/components/files/use-files-context";

export function useFileBlob() {
  const { userId, vaultKey, supabase, cache } = useFilesContext();

  return useCallback(
    async (file: DocumentFile): Promise<Blob> => {
      const ref = storedFileRef(file);
      if (!ref) throw new Error(`${file.name} isn't uploaded yet.`);
      if (!userId || !vaultKey) throw new VaultLockedError();
      const decrypted = await downloadAttachment({ attachment: ref, userId, vaultKey, supabase, cache });
      const blob = attachmentBlob(decrypted);
      decrypted.bytes.fill(0);
      return blob;
    },
    [userId, vaultKey, supabase, cache],
  );
}
