"use client";

import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Contact } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { triggerClass } from "@/components/common/form-field";

type ContactSelectListProps = {
  id: string;
  label: string;
  hint: string;
  emptyHint: string;
  addLabel: string;
  placeholder: string;
  contacts: Contact[];
  value: string[];
  onChange: (value: string[]) => void;
};

export function ContactSelectList({ id, label, hint, emptyHint, addLabel, placeholder, contacts, value, onChange }: ContactSelectListProps) {
  const rows = value.length > 0 ? value : [""];
  const canAdd = contacts.length > rows.length && rows.every(Boolean);

  function setRow(index: number, next: string) {
    onChange(rows.map((row, i) => (i === index ? next : row)));
  }

  function removeRow(index: number) {
    onChange(rows.filter((_, i) => i !== index));
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`} className="space-y-1.5">
      <p id={`${id}-label`} className="text-xs font-medium text-muted-foreground">
        {label}
        <span className="font-normal"> · optional</span>
      </p>
      {contacts.length > 0 &&
        rows.map((row, index) => {
          const options = contacts.filter((contact) => contact.id === row || !rows.includes(contact.id));
          return (
            <div key={index} className="flex gap-2">
              <Select value={row} onValueChange={(next) => setRow(index, next)}>
                <SelectTrigger id={index === 0 ? id : undefined} aria-label={`${label} ${index + 1}`} className={cn(triggerClass, "min-w-0 flex-1")}>
                  <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((contact) => (
                    <SelectItem key={contact.id} value={contact.id}>
                      <span className={cn("truncate", contact.kind === "phone" && "font-mono tabular-nums")}>{contact.value}</span>
                      <span className="text-muted-foreground">· {contact.label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(row || rows.length > 1) && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0 md:size-9"
                  aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                  onClick={() => removeRow(index)}
                >
                  <X aria-hidden />
                </Button>
              )}
            </div>
          );
        })}
      {canAdd && (
        <Button type="button" variant="ghost" className="h-11 px-2 text-primary hover:text-primary md:h-9" onClick={() => onChange([...rows, ""])}>
          <Plus aria-hidden />
          {addLabel}
        </Button>
      )}
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {contacts.length === 0 ? emptyHint : hint}
      </p>
    </div>
  );
}
