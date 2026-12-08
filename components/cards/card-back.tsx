"use client";

import { useEffect, useRef } from "react";
import { Check, Copy, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { bankFace } from "@/lib/banks";
import { formatCardNumber, type CardFace } from "@/lib/cards";
import { useCopy } from "@/lib/use-copy";

export type CardSecrets = { number: string; expiry: string; cvv: string; pin: string };

type CardBackProps = {
  face: Pick<CardFace, "bank" | "bankName">;
  details: CardSecrets;
  onFlipBack: () => void;
  className?: string;
};

const cell = "flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-lg bg-face-foreground/10 px-2 py-1 text-left @[17rem]:px-2.5";

type CopyCellProps = { label: string; value: string; display?: string; className?: string };

function CopyCell({ label, value, display, className }: CopyCellProps) {
  const { copied, copy } = useCopy();

  if (!value) {
    return (
      <div className={cn(cell, className)}>
        <span className="min-w-0">
          <span className="block text-[0.625rem] text-face-foreground/70">{label}</span>
          <span className="block truncate text-[0.8125rem] text-face-foreground/70">
            <span aria-hidden>—</span>
            <span className="sr-only">Not saved</span>
          </span>
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => copy(value, label)}
      className={cn(
        cell,
        "outline-none transition-[background-color,scale] duration-150 hover:bg-face-foreground/16 focus-visible:ring-3 focus-visible:ring-face-foreground/60 active:scale-[0.97] motion-reduce:transition-none",
        className
      )}
    >
      <span className="min-w-0">
        <span className="block text-[0.625rem] text-face-foreground/70">
          <span className="sr-only">Copy </span>
          {label}
        </span>
        <span className="block truncate font-mono text-[0.8125rem] font-medium tracking-wide tabular-nums @[19rem]:text-sm">{display ?? value}</span>
      </span>
      {copied ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Copy className="size-3.5 shrink-0 text-face-foreground/75" aria-hidden />}
    </button>
  );
}

export function CardBack({ face, details, onFlipBack, className }: CardBackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const digits = details.number.replace(/\D/g, "");

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`${face.bankName} card details`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onFlipBack();
      }}
      className={cn(
        "@container isolate flex aspect-[1.586/1] w-full flex-col justify-between gap-1.5 overflow-hidden rounded-2xl p-3 text-face-foreground shadow-card ring-1 ring-face-foreground/10 outline-none ring-inset select-none @[19rem]:p-4",
        bankFace(face.bank, face.bankName),
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-semibold tracking-tight">{face.bankName}</p>
        <button
          type="button"
          aria-label="Hide card details"
          onClick={onFlipBack}
          className="-m-1.5 grid size-11 shrink-0 place-items-center rounded-full text-face-foreground/80 outline-none transition-colors duration-150 hover:bg-face-foreground/12 hover:text-face-foreground focus-visible:ring-3 focus-visible:ring-face-foreground/60"
        >
          <RotateCcw className="size-4" aria-hidden />
        </button>
      </div>
      <CopyCell label="Card number" value={digits} display={digits ? formatCardNumber(digits) : undefined} />
      <div className="grid grid-cols-3 gap-1.5 @[19rem]:gap-2">
        <CopyCell label="Expiry" value={details.expiry} />
        <CopyCell label="CVV" value={details.cvv} />
        <CopyCell label="PIN" value={details.pin} />
      </div>
    </div>
  );
}
