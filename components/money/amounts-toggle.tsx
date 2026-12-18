"use client";

import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useShowAmounts } from "@/components/money/use-show-amounts";

type AmountsToggleProps = { noun?: string; withLabel?: boolean; className?: string };

export function AmountsToggle({ noun = "amounts", withLabel = false, className }: AmountsToggleProps) {
  const [show, toggle] = useShowAmounts();
  const label = `${show ? "Hide" : "Show"} ${noun}`;
  const Icon = show ? Eye : EyeOff;

  return (
    <Button
      variant={withLabel ? "outline" : "ghost"}
      size={withLabel ? "default" : "icon"}
      aria-pressed={!show}
      aria-label={withLabel ? undefined : label}
      onClick={toggle}
      className={cn(
        "shrink-0 text-muted-foreground hover:text-foreground",
        withLabel ? "h-11 px-3 md:h-9" : "size-11 md:size-9",
        className,
      )}
    >
      <Icon aria-hidden />
      {withLabel && label}
    </Button>
  );
}
