"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { Holding, Reminder } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import { useVault } from "@/lib/vault-store";
import { SalaryForm } from "@/components/important-dates/salary-form";

export function useSalaryEditor() {
  const { reminders, actions } = useVault();
  const [form, setForm] = useState({ open: false, key: 0, editingId: undefined as string | undefined });
  const editing = form.editingId ? reminders.find((reminder) => reminder.id === form.editingId) : undefined;

  function save(reminder: Reminder, newPf?: Holding) {
    if (newPf) actions.save("holdings", newPf);
    actions.save("reminders", reminder);
    setForm((current) => ({ ...current, open: false }));
    haptic("success");
    toast.success(form.editingId ? "Salary saved" : "Salary set up");
  }

  const overlay = (
    <SalaryForm key={`salary-${form.key}`} open={form.open} onOpenChange={(open) => setForm((current) => ({ ...current, open }))} reminder={editing} onSave={save} />
  );

  return {
    overlay,
    open: (reminderId?: string) => setForm((current) => ({ open: true, key: current.key + 1, editingId: reminderId })),
  };
}
