"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SegmentOption<T extends string> = { value: T; label: string; icon?: LucideIcon; count?: number };

type SegmentedControlProps<T extends string> = {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onValueChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
};

export function SegmentedControl<T extends string>({ label, value, options, onValueChange, disabled, className }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-lg border bg-muted/60 p-0.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 md:h-8",
              active ? "bg-card font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {Icon && <Icon className="size-4" aria-hidden />}
            {option.label}
            {option.count !== undefined && (
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
