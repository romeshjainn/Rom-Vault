"use client";

import { useState } from "react";
import { toast } from "sonner";
import { uploadAttachment } from "@/lib/files/attachments";
import { useVault } from "@/lib/vault-store";
import { AvatarPhotoError, toAvatarFile } from "@/components/account/avatar-photo";
import { documentFileFromAttachment } from "@/components/files/attachment-ref";
import { fileErrorMessage } from "@/components/files/file-errors";
import { useFilesContext } from "@/components/files/use-files-context";

export function useProfilePicture() {
  const { profile, actions } = useVault();
  const { userId, vaultKey, supabase, cache, queue } = useFilesContext();
  const [busy, setBusy] = useState(false);
  const current = profile.avatar;

  async function saved(expectedId: string | undefined) {
    const state = await actions.flush();
    return state !== null && state.profile.avatar?.id === expectedId;
  }

  async function change(photo: File) {
    if (busy || !userId || !vaultKey) return;
    setBusy(true);
    try {
      const file = await toAvatarFile(photo);
      const next = documentFileFromAttachment(await uploadAttachment({ file, userId, vaultKey, supabase, cache, queue }));
      actions.updateProfile({ avatar: next });
      if (!(await saved(next.id))) {
        await actions.discardAttachments([next.id]);
        toast.error("Couldn't save your picture", { description: "Try again in a moment." });
        return;
      }
      if (current) await actions.discardAttachments([current.id]);
      toast.success(current ? "Profile picture changed" : "Profile picture added");
    } catch (error) {
      toast.error(error instanceof AvatarPhotoError ? error.message : fileErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !current) return;
    setBusy(true);
    try {
      actions.updateProfile({ avatar: undefined });
      if (!(await saved(undefined))) {
        toast.error("Couldn't remove your picture", { description: "Try again in a moment." });
        return;
      }
      await actions.discardAttachments([current.id]);
      toast.success("Profile picture removed");
    } catch (error) {
      toast.error(fileErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { avatar: current, busy, ready: Boolean(userId && vaultKey), change, remove };
}
