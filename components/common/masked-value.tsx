"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { maskNumber } from "@/lib/format";
import { useAutoHide } from "@/lib/use-auto-hide";
import { useCopy } from "@/lib/use-copy";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";

const valueVariants = cva("min-w-0 flex-1 truncate font-mono tabular-nums tracking-wide text-foreground", {
  variants: {
    size: {
      default: "text-sm",
      lg: "text-base font-medium md:text-lg",
    },
  },
  defaultVariants: { size: "default" },
});

type MaskedValueProps = {
  value: string;
  label: string;
  sensitive?: boolean;
  requireReveal?: boolean;
  mask?: (value: string) => string;
} & VariantProps<typeof valueVariants> &
  React.ComponentProps<"div">;

export function MaskedValue({ value, label, sensitive = true, requireReveal = false, mask = maskNumber, size, className, ...props }: MaskedValueProps) {
  const { preferences } = useVault();
  const [revealed, setRevealed] = useState(false);
  const { copied, copy } = useCopy();
  const hideable = sensitive && (requireReveal || preferences.maskByDefault);
  const masked = hideable && !revealed;
  useAutoHide(hideable && revealed, () => setRevealed(false));

  return (
    <div className={cn("flex min-w-0 items-center gap-1", className)} {...props}>
      <span key={String(masked)} className={cn(valueVariants({ size }), "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200")}>
        {masked ? mask(value) : value}
      </span>
      {hideable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 text-muted-foreground md:size-8"
          aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={revealed}
          onClick={() => setRevealed((value) => !value)}
        >
          {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 text-muted-foreground md:size-8"
        aria-label={`Copy ${label}`}
        onClick={() => copy(value, label)}
      >
        {copied ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
      </Button>
    </div>
  );
}
