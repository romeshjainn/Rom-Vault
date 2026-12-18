"use client";

import { SlidersHorizontal } from "lucide-react";
import type { MoneyCountable } from "@/lib/types";
import { useVault } from "@/lib/vault-store";
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const OPTIONS: { id: MoneyCountable; label: string }[] = [
  { id: "bank", label: "Bank accounts" },
  { id: "wallets", label: "Wallets" },
  { id: "cash", label: "Cash" },
  { id: "investments", label: "Investments" },
];

export function MoneyControls() {
  const { preferences, actions } = useVault();
  const excluded = preferences.moneyExcluded ?? [];

  function toggle(id: MoneyCountable, counted: boolean) {
    actions.setPreference("moneyExcluded", counted ? excluded.filter((item) => item !== id) : [...excluded, id]);
  }

  return (
    <Accordion id="money-controls" type="single" collapsible className="scroll-mt-20 rounded-xl border bg-card px-4 shadow-card md:px-5">
      <AccordionItem value="controls">
        <AccordionTrigger id="money-controls-trigger" className="min-h-12 items-center py-3 hover:no-underline">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
            Controls
            {excluded.length > 0 && <span className="text-xs font-normal text-muted-foreground">{excluded.length} not counted</span>}
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-2">
          <p className="pb-1 text-xs text-muted-foreground">Choose what counts towards your total money.</p>
          <ul className="divide-y">
            {OPTIONS.map(({ id, label }) => (
              <li key={id}>
                <label htmlFor={`money-count-${id}`} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="text-sm font-medium">{label}</span>
                  <Switch id={`money-count-${id}`} checked={!excluded.includes(id)} onCheckedChange={(counted) => toggle(id, counted)} />
                </label>
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
