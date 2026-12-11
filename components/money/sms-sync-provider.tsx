"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SMS_SYNC } from "@/lib/sms/config";
import { isNativeAndroid, loadSmsReader } from "@/lib/sms/native";
import { readSmsState, writeSmsState } from "@/lib/sms/state-store";
import { runSmsSync } from "@/lib/sms/sync";
import type { SmsPermission, SmsRecord, SmsState } from "@/lib/sms/types";
import { useVaultSession } from "@/lib/vault/session-provider";
import { useVaultBase, useVaultSync, type VaultState } from "@/lib/vault-store";
import { byId } from "@/lib/selectors";
import { titleOf } from "@/lib/transactions/balance";
import type { Transaction } from "@/lib/types";
import { getOfflineEnabled } from "@/lib/sync/offline-flag";
import type { SyncEngine } from "@/lib/sync/engine";
import type { SyncStatus } from "@/lib/sync/types";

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

export const SMS_RECENT_SYNC_MS = 60_000;

function settledStatus(engine: Pick<SyncEngine, "status" | "subscribe">): Promise<SyncStatus> {
  if (engine.status.state !== "syncing") return Promise.resolve(engine.status);
  return new Promise((resolve) => {
    const unsubscribe = engine.subscribe((status) => {
      if (status.state === "syncing") return;
      unsubscribe();
      resolve(status);
    });
  });
}

export async function needsRemotePull(engine: Pick<SyncEngine, "status" | "subscribe"> | null): Promise<boolean> {
  if (!engine) return true;
  const { lastSyncAt } = await settledStatus(engine);
  const at = lastSyncAt ? Date.parse(lastSyncAt) : Number.NaN;
  return !(Number.isFinite(at) && Date.now() - at < SMS_RECENT_SYNC_MS);
}

function messageFor(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  if (code === "permission") return "SMS access is off. Turn it on and try again.";
  if (code === "unavailable") return "Your SMS inbox couldn't be read. Try again in a moment.";
  return "SMS sync didn't finish. Your balances weren't changed by the unread messages.";
}

export function smsTransaction(record: SmsRecord, state: Pick<VaultState, "bankAccounts" | "creditCards">): Transaction | null {
  const collection = record.target.type === "bank" ? "bankAccounts" : "creditCards";
  const item = byId<VaultState[typeof collection][number]>(state[collection], record.target.id);
  if (!item) return null;
  const to = record.target.type === "bank" ? record.balance : record.outstanding;
  return {
    id: `sms-${record.fingerprint}`,
    source: "sms",
    target: { collection, id: item.id },
    title: titleOf(collection, item),
    at: new Date(record.at).toISOString(),
    device: "android",
    ...(to !== undefined ? { to } : {}),
    ...(record.amount !== undefined ? { amount: record.amount } : {}),
    ...(record.direction ? { direction: record.direction } : {}),
    ...(record.counterparty ? { counterparty: record.counterparty } : {}),
    ...(record.reference ? { reference: record.reference } : {}),
  };
}

export function SmsSyncProvider({ children }: { children: React.ReactNode }) {
  const native = useSyncExternalStore(subscribeNever, isNativeAndroid, () => false);
  return native ? <NativeSmsSync>{children}</NativeSmsSync> : children;
}

function NativeSmsSync({ children }: { children: React.ReactNode }) {
  const vault = useVaultBase();
  const { phase, userId, syncNow: pullRemote, engine } = useVaultSync();
  const { getVaultKey } = useVaultSession();
  const latest = useRef({ vault, pullRemote, getVaultKey, engine });
  const active = useRef(false);
  const busy = useRef(false);
  const lastAttempt = useRef(0);
  const [permission, setPermission] = useState<SmsPermission | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<SmsSync["last"]>(null);

  useEffect(() => {
    latest.current = { vault, pullRemote, getVaultKey, engine };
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
          const refresh = async () => {
            if (!force && !(await needsRemotePull(latest.current.engine))) return;
            await latest.current.pullRemote();
          };
          await Promise.race([refresh().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, SMS_SYNC.remoteWaitMs))]);
        }
        if (!isActive()) return;
        const key = latest.current.getVaultKey();
        const state = await runSmsSync({
          reader,
          readState: () => readSmsState(userId, key),
          writeState: (next) => writeSmsState(userId, key, next, isActive),
          owners: () => latest.current.vault.state,
          saveAccount: (account) => latest.current.vault.save("bankAccounts", account),
          saveCard: (card) => latest.current.vault.save("creditCards", card),
          saveRecords: (records) => {
            for (const record of records) {
              const entry = smsTransaction(record, latest.current.vault.state);
              if (entry) latest.current.vault.save("transactions", entry);
            }
          },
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
