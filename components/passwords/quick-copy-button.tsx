"use client";

import { Check, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { useCopy } from "@/lib/use-copy";
import { Button } from "@/components/ui/button";

type QuickCopyButtonProps = {
  label: string;
  itemName?: string;
  value: string;
  reveal?: () => Promise<string | null | undefined>;
  icon: LucideIcon;
  onCopied?: () => void;
  className?: string;
};

export function QuickCopyButton({ label, itemName, value, reveal, icon: Icon, onCopied, className }: QuickCopyButtonProps) {
  const { copied, copy } = useCopy();
  const name = itemName ? `Copy ${itemName} ${label}` : `Copy ${label}`;

  async function resolve() {
    if (!reveal || !value) return value;
    const full = await reveal().catch(() => null);
    if (!full) toast.error(`Couldn't open the ${label}`, { description: "Unlock your vault and try again." });
    return full ?? "";
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={name}
      title={name}
      onClick={async () => {
        if (!(await copy(await resolve(), label))) return;
        haptic("success");
        onCopied?.();
      }}
      className={cn(
        "size-11 text-muted-foreground hover:text-foreground md:size-8",
        copied && "text-success hover:text-success",
        className
      )}
    >
      {copied ? <Check aria-hidden /> : <Icon aria-hidden />}
    </Button>
  );
}
