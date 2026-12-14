import type { LucideIcon } from "lucide-react";
import { FileX, Files } from "lucide-react";
import type { Share, ShareLink, ShareStatus, VaultDocument } from "@/lib/types";
import { getDocumentType } from "@/lib/document-types";


export function shareStatus(share: Share): ShareStatus {
  if (share.status === "active" && Date.parse(share.link.expiresAt) <= Date.now()) return "expired";
  return share.status;
}

export function shareEndedAt(share: Share) {
  return share.endedAt ?? share.link.expiresAt;
}

export type ShareHeading = { title: string; icon: LucideIcon; accent: string };

export function shareHeading(documents: VaultDocument[]): ShareHeading {
  const [first] = documents;
  if (!first) return { title: "Deleted document", icon: FileX, accent: "bg-muted text-muted-foreground" };
  if (documents.length > 1)
    return { title: `${first.title} + ${documents.length - 1} more`, icon: Files, accent: "bg-primary/10 text-primary" };
  const config = getDocumentType(first.type);
  return { title: first.title, icon: config.icon, accent: config.accent };
}

export function shareRecipient(link: ShareLink) {
  return link.recipient ?? "Anyone with the link";
}
