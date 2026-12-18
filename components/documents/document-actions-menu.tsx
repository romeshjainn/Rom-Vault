"use client";

import { Copy, Download, Eye, MoreHorizontal, Pencil, Pin, PinOff, Share2, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultDocument } from "@/lib/types";
import { getDocumentType } from "@/lib/document-types";
import { useCopy } from "@/lib/use-copy";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type DocumentAction = "open" | "download" | "share" | "edit" | "favorite" | "pin" | "delete";

type DocumentActionsMenuProps = {
  document: VaultDocument;
  onAction: (action: DocumentAction) => void;
  className?: string;
};

export function DocumentActionsMenu({ document, onAction, className }: DocumentActionsMenuProps) {
  const { copy } = useCopy();
  const hasFiles = document.files.length > 0;
  const number = document.number?.trim();
  const numberLabel = getDocumentType(document.type).numberLabel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${document.title}`}
          className={cn("size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-8", className)}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => onAction("open")}>
          <Eye aria-hidden />
          Open and preview
        </DropdownMenuItem>
        {number && (
          <DropdownMenuItem onSelect={() => void copy(number, numberLabel)}>
            <Copy aria-hidden />
            Copy {numberLabel}
          </DropdownMenuItem>
        )}
        {hasFiles && (
          <DropdownMenuItem onSelect={() => onAction("download")}>
            <Download aria-hidden />
            Download {document.files.length > 1 ? "files" : "file"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => onAction("share")}>
          <Share2 aria-hidden />
          Share link
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onAction("edit")}>
          <Pencil aria-hidden />
          Rename or edit details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction("favorite")}>
          <Star aria-hidden className={cn(document.favorite && "fill-current")} />
          {document.favorite ? "Remove from favorites" : "Add to favorites"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction("pin")}>
          {document.pinnedAt ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          {document.pinnedAt ? "Unpin from top" : "Pin to top"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => onAction("delete")}>
          <Trash2 aria-hidden />
          Delete document
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
