"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SMS_SYNC } from "@/lib/sms/config";
import { isNativeAndroid, loadSmsReader } from "@/lib/sms/native";
import { readSmsState, writeSmsState } from "@/lib/sms/state-store";
import { runSmsSync } from "@/lib/sms/sync";
import type { SmsPermission, SmsState } from "@/lib/sms/types";
import { useVaultSession } from "@/lib/vault/session-provider";
import { useVault, useVaultSync } from "@/lib/vault-store";
import { getOfflineEnabled } from "@/lib/sync/offline-flag";

type SmsSync = {
  permission: SmsPermission | null;
  running: boolean;
  error: string | null;
  last: Pick<SmsState, "lastSyncAt" | "processed" | "updates"> | null;
  syncNow: () => void;
  enable: () => void;
  openSettings: () => void;
};

const SmsSyncContext = createContext<SmsSync | null>(null);

export const useSmsSync = () => use(SmsSyncContext);

const subscribeNever = () => () => undefined;

function messageFor(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  if (code === "permission") return "SMS access is off. Turn it on and try again.";
  if (code === "unavailable") return "Your SMS inbox couldn't be read. Try again in a moment.";
  return "SMS sync didn't finish. Your balances weren't changed by the unread messages.";
}

export function SmsSyncProvider({ children }: { children: React.ReactNode }) {
  const native = useSyncExternalStore(subscribeNever, isNativeAndroid, () => false);
  return native ? <NativeSmsSync>{children}</NativeSmsSync> : children;
}

function NativeSmsSync({ children }: { children: React.ReactNode }) {
  const vault = useVault();
  const { phase, userId, syncNow: pullRemote } = useVaultSync();
  const { getVaultKey } = useVaultSession();
  const latest = useRef({ vault, pullRemote, getVaultKey });
  const active = useRef(false);
  const busy = useRef(false);
  const lastAttempt = useRef(0);
  const [permission, setPermission] = useState<SmsPermission | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<SmsSync["last"]>(null);

  useEffect(() => {
    latest.current = { vault, pullRemote, getVaultKey };
  });

  const sync = useCallback(
    async (force: boolean) => {
      if (!active.current || busy.current || (!force && Date.now() - lastAttempt.current < SMS_SYNC.resumeThrottleMs)) return;
      busy.current = true;
      const isActive = () => active.current;
      try {
        const reader = await loadSmsReader();
        const granted = await reader.checkPermission();
        if (!isActive()) return;
        setPermission(granted);
        if (granted !== "granted") return;
        lastAttempt.current = Date.now();
        setRunning(true);
        setError(null);
        if (force || !getOfflineEnabled()) {
          await Promise.race([latest.current.pullRemote().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, SMS_SYNC.remoteWaitMs))]);
        }
        if (!isActive()) return;
        const key = latest.current.getVaultKey();
        const state = await runSmsSync({
          reader,
          readState: () => readSmsState(userId, key),
          writeState: (next) => writeSmsState(userId, key, next, isActive),
          owners: () => latest.current.vault,
          saveAccount: (account) => latest.current.vault.actions.save("bankAccounts", account),
          saveCard: (card) => latest.current.vault.actions.save("creditCards", card),
          isActive,
        });
        if (isActive()) setLast(state);
      } catch (cause) {
        if (isActive()) setError(messageFor(cause));
      } finally {
        busy.current = false;
        if (isActive()) setRunning(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (phase !== "ready" || !userId) return;
    active.current = true;
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync(false);
    };
    const start = async () => {
      const saved = await readSmsState(userId, latest.current.getVaultKey()).catch(() => null);
      if (active.current && saved) setLast(saved);
      await sync(false);
    };
    void start().catch(() => undefined);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active.current = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [phase, userId, sync]);

  const value = useMemo<SmsSync>(
    () => ({
      permission,
      running,
      error,
      last,
      syncNow: () => void sync(true),
      enable: () => {
        void loadSmsReader()
          .then((reader) => reader.requestPermission())
          .then((granted) => {
            setPermission(granted);
            if (granted === "granted") void sync(true);
          })
          .catch((cause) => setError(messageFor(cause)));
      },
      openSettings: () => {
        void loadSmsReader()
          .then((reader) => reader.openSettings())
          .catch((cause) => setError(messageFor(cause)));
      },
    }),
    [permission, running, error, last, sync]
  );

  return <SmsSyncContext value={value}>{children}</SmsSyncContext>;
}
