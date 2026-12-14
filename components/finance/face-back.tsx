"use client";

import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import type { BankId } from "@/lib/types";
import { FaceShell } from "@/components/finance/face-shell";

type FaceBackProps = {
  bank: BankId;
  bankName: string;
  label: string;
  flipLabel: string;
  onFlipBack: () => void;
  className?: string;
  children: React.ReactNode;
};

export function FaceBack({ bank, bankName, label, flipLabel, onFlipBack, className, children }: FaceBackProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <FaceShell
      ref={ref}
      side="back"
      bank={bank}
      bankName={bankName}
      role="group"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onFlipBack();
      }}
      className={className}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-semibold tracking-tight">{bankName}</p>
        <button
          type="button"
          aria-label={flipLabel}
          onClick={onFlipBack}
          className="-m-1.5 grid size-11 shrink-0 place-items-center rounded-full text-face-foreground/80 outline-none transition-colors duration-150 hover:bg-face-foreground/12 hover:text-face-foreground focus-visible:ring-3 focus-visible:ring-face-foreground/60 motion-reduce:transition-none"
        >
          <RotateCcw className="size-4" aria-hidden />
        </button>
      </div>
      {children}
    </FaceShell>
  );
}
