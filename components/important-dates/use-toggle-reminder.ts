"use client";

import { toast } from "sonner";
import type { Reminder } from "@/lib/types";
import { reminderDate, withCompleted } from "@/lib/important-dates";
import { formatDate, nowIso } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useVault } from "@/lib/vault-store";

export function useToggleReminder() {
  const { actions } = useVault();

  return function toggle(reminder: Reminder) {
    const completing = !reminder.completedAt;
    const at = nowIso();
    const next = withCompleted(reminder, completing ? at : null, at);
    actions.save("reminders", next);
    haptic("success");
    const moved = completing && reminder.repeat ? { description: `Next one is due ${formatDate(reminderDate(next, new Date(at)))}.` } : {};
    toast.success(completing ? `“${reminder.title}” ${reminder.bill ? "paid" : "done"}` : `“${reminder.title}” is active again`, {
      ...moved,
      action: { label: "Undo", onClick: () => actions.save("reminders", withCompleted(reminder, reminder.completedAt ?? null, nowIso())) },
    });
    return completing;
  };
}
