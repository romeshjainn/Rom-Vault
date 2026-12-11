"use client";

import { useId, useState } from "react";
import { Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_PINNED_MODULES, orderedModules } from "@/lib/pinned-modules";
import { FormOverlay, useUnsavedChanges } from "@/components/common/form-overlay";

const FORM_ID = "pin-picker-form";

type PinPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pinned: string[];
  onSave: (hrefs: string[]) => void;
};

function PinPickerForm({ pinned, onSave }: Pick<PinPickerProps, "pinned" | "onSave">) {
  const hintId = useId();
  const [selected, setSelected] = useState(pinned);
  useUnsavedChanges(selected);
  const full = selected.length >= MAX_PINNED_MODULES;

  function toggle(href: string) {
    setSelected((current) => (current.includes(href) ? current.filter((item) => item !== href) : [...current, href]));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(selected);
  }

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-2">
      <p id={hintId} role="status" className="text-xs font-medium text-muted-foreground">
        {full ? `You can pin up to ${MAX_PINNED_MODULES}` : `${selected.length} of ${MAX_PINNED_MODULES} pinned`}
      </p>
      <ul className="-mx-2">
        {orderedModules.map((item) => {
          const on = selected.includes(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <button
                type="button"
                aria-pressed={on}
                aria-describedby={!on && full ? hintId : undefined}
                disabled={!on && full}
                onClick={() => toggle(item.href)}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none"
              >
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg bg-current/10", item.tint)}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                <Pin className={cn("size-4 shrink-0", on ? "fill-current text-foreground" : "text-muted-foreground")} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </form>
  );
}

export function PinPicker({ open, onOpenChange, pinned, onSave }: PinPickerProps) {
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title="Edit pins"
      description={`Choose up to ${MAX_PINNED_MODULES} apps to keep at the top of Home.`}
      formId={FORM_ID}
      submitLabel="Save pins"
    >
      <PinPickerForm pinned={pinned} onSave={onSave} />
    </FormOverlay>
  );
}
