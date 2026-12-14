"use client";

import { useEffect, useMemo } from "react";
import { planReminderNotifications, REMINDER_SOURCE } from "@/lib/important-dates";
import { getDebts } from "@/lib/finance/selectors";
import { remindersSupported, syncNotifications } from "@/lib/reminders/native";
import { useReminderPermission } from "@/lib/reminders/use-reminder-permission";
import { useVault, useVaultSync } from "@/lib/vault-store";

const SYNC_DELAY_MS = 400;
const CHANNEL = { id: "important-dates", name: "Important dates", description: "Dates you asked Vault to remind you about" };

async function canScheduleExact() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting();
  return exact_alarm === "granted";
}

export function ImportantDateNotifications() {
  const state = useVault();
  const { reminders, preferences } = state;
  const showAmounts = !preferences.maskByDefault;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debts = useMemo(() => getDebts(state), [state.debts, preferences.moneyOwed]);
  const { phase, undecryptable, sessionEnded } = useVaultSync();
  const { permission } = useReminderPermission();
  const ready = phase === "ready" && !sessionEnded;

  useEffect(() => {
    if (!ready || !remindersSupported()) return;
    let active = true;
    const sync = async () => {
      const exact = await canScheduleExact().catch(() => false);
      if (!active) return;
      const plan = planReminderNotifications(reminders, new Date(), { showAmounts, debts });
      await syncNotifications({ source: REMINDER_SOURCE, ...plan, prune: undecryptable === 0, channel: CHANNEL, exact });
    };
    const run = () => void sync().catch(() => undefined);
    const timer = setTimeout(run, SYNC_DELAY_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [ready, reminders, debts, showAmounts, undecryptable, permission]);

  return null;
}
