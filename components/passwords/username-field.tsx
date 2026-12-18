"use client";

import { BookUser, Check, Mail, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Contact } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { inputClass } from "@/components/common/form-field";
import { contactMatchesValue } from "@/components/contacts/contact-kinds";

type UsernameFieldProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  id: string;
  value: string;
  onChange: (value: string) => void;
  contacts: Contact[];
};

export function UsernameField({ id, value, onChange, contacts, className, ...props }: UsernameFieldProps) {
  const groups = [
    { label: "Emails", icon: Mail, items: contacts.filter((contact) => contact.kind === "email") },
    { label: "Mobile numbers", icon: Phone, items: contacts.filter((contact) => contact.kind === "phone") },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="relative">
      <Input
        {...props}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="you@example.com"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn(inputClass, groups.length > 0 && "pr-12 md:pr-10", className)}
      />
      {groups.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Choose from your emails and numbers"
              className="absolute inset-y-0 right-0 my-auto size-11 text-muted-foreground active:not-aria-[haspopup]:translate-y-0 md:right-0.5 md:size-8"
            >
              <BookUser aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
            {groups.map((group, index) => (
              <DropdownMenuGroup key={group.label}>
                {index > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel className="text-xs text-muted-foreground">{group.label}</DropdownMenuLabel>
                {group.items.map((contact) => (
                  <DropdownMenuItem key={contact.id} onSelect={() => onChange(contact.value)} className="min-h-11 md:min-h-8">
                    <group.icon aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", contact.kind === "phone" && "font-mono tabular-nums")}>{contact.value}</span>
                      <span className="block truncate text-xs text-muted-foreground">{contact.label}</span>
                    </span>
                    {contactMatchesValue(contact, value) && <Check className="text-primary" aria-hidden />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
