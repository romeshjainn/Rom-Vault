"use client";

import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/use-copy";
import { Button } from "@/components/ui/button";

type CopyLinkButtonProps = { url: string; label?: string; className?: string };

export function CopyLinkButton({ url, label = "Copy link", className }: CopyLinkButtonProps) {
  const { copied, copy } = useCopy();
  const Icon = copied ? Check : Copy;

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={() => copy(url, "Share link")}
      className={cn("size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-8", copied && "text-success", className)}
    >
      <Icon aria-hidden />
    </Button>
  );
}
