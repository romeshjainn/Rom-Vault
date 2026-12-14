"use client";

import type { DocumentFile } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useFilePreview } from "@/components/files/use-file-preview";

type ProfileAvatarProps = {
  avatar?: DocumentFile;
  fallback: React.ReactNode;
  className?: string;
  fallbackClassName?: string;
};

function AvatarPhoto({ avatar }: { avatar: DocumentFile }) {
  const { state } = useFilePreview(avatar);
  return state.status === "ready" ? <AvatarImage src={state.url} alt="" /> : null;
}

export function ProfileAvatar({ avatar, fallback, className, fallbackClassName }: ProfileAvatarProps) {
  return (
    <Avatar className={className}>
      {avatar && <AvatarPhoto avatar={avatar} />}
      <AvatarFallback className={fallbackClassName}>{fallback}</AvatarFallback>
    </Avatar>
  );
}
