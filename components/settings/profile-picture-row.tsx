"use client";

import { useRef, useState } from "react";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProfilePicture } from "@/components/account/use-profile-picture";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { SettingRow } from "@/components/settings/setting-row";

export function ProfilePictureRow() {
  const { avatar, busy, ready, change, remove } = useProfilePicture();
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <SettingRow label="Profile picture" description="Cropped to a small square and encrypted on this device.">
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            aria-label="Choose a profile picture"
            tabIndex={-1}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void change(file);
            }}
          />
          <Button variant="outline" className="h-11 gap-1.5 md:h-8" disabled={busy || !ready} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <ImageUp aria-hidden />}
            {busy ? "Saving…" : avatar ? "Change" : "Upload"}
          </Button>
          {avatar && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove profile picture"
              className="size-11 text-muted-foreground hover:text-destructive md:size-8"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </SettingRow>
      <ConfirmDeleteDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove profile picture?"
        description="The picture is deleted from your vault. Your initials are shown instead."
        confirmLabel="Remove"
        onConfirm={() => void remove()}
      />
    </>
  );
}
