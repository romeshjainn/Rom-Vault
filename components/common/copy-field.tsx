"use client";

import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/use-copy";
import { Button } from "@/components/ui/button";

type CopyFieldProps = {
  label: string;
  value?: string;
  display?: React.ReactNode;
  mono?: boolean;
  copyable?: boolean;
  onCopied?: () => void;
};

export function CopyField({ label, value, display, mono = false, copyable = true, onCopied }: CopyFieldProps) {
  const { copied, copy } = useCopy();
  const shown = value ? (display ?? value) : "—";

  return (
    <div className="flex min-h-12 items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={cn("mt-0.5 truncate text-sm font-medium", mono && "font-mono tabular-nums", !value && "text-muted-foreground")}>
          {shown}
        </dd>
      </div>
      {copyable && value && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Copy ${label.toLowerCase()}`}
          onClick={async () => {
            if (await copy(value, label)) onCopied?.();
          }}
          className={cn("size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-8", copied && "text-success hover:text-success")}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      )}
    </div>
  );
}
