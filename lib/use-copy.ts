"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const CLIPBOARD_CLEAR_MS = 30_000;
export const CLIPBOARD_BLIND_CLEAR_MS = 120_000;

export type CopyOptions = {
  clearAfterMs?: number | null;
};

type PendingClear = {
  value: string;
  copiedAt: number;
  replaced: boolean;
  left: boolean;
  timer: number | undefined;
  dispose: () => void;
};

let pending: PendingClear | null = null;

export function cancelClipboardClear() {
  if (!pending) return;
  window.clearTimeout(pending.timer);
  pending.dispose();
  pending = null;
}

async function clipboardReadGranted() {
  try {
    if (typeof navigator.clipboard?.readText !== "function" || !navigator.permissions?.query) return false;
    const status = await navigator.permissions.query({ name: "clipboard-read" as PermissionName });
    return status.state === "granted";
  } catch {
    return false;
  }
}

async function clearIfUnchanged(entry: PendingClear) {
  if (await clipboardReadGranted()) {
    try {
      if ((await navigator.clipboard.readText()) !== entry.value) return true;
      await navigator.clipboard.writeText("");
      return true;
    } catch {
      return false;
    }
  }
  if (entry.replaced || (entry.left && Date.now() - entry.copiedAt > CLIPBOARD_BLIND_CLEAR_MS)) return true;
  try {
    await navigator.clipboard.writeText("");
    return true;
  } catch {
    return false;
  }
}

function scheduleClipboardClear(value: string, delay: number) {
  cancelClipboardClear();

  const markReplaced = () => {
    entry.replaced = true;
  };
  const markLeft = () => {
    entry.left = true;
  };
  const onFocus = () => {
    if (entry.timer !== undefined || pending !== entry) return;
    void finish();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") markLeft();
  };

  const entry: PendingClear = {
    value,
    copiedAt: Date.now(),
    replaced: false,
    left: false,
    timer: undefined,
    dispose: () => {
      document.removeEventListener("copy", markReplaced, true);
      document.removeEventListener("cut", markReplaced, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", markLeft);
      window.removeEventListener("focus", onFocus);
    },
  };

  async function finish() {
    if (pending !== entry) return;
    const done = await clearIfUnchanged(entry);
    if (done && pending === entry) cancelClipboardClear();
  }

  document.addEventListener("copy", markReplaced, true);
  document.addEventListener("cut", markReplaced, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("blur", markLeft);
  window.addEventListener("focus", onFocus);

  entry.timer = window.setTimeout(() => {
    entry.timer = undefined;
    if (typeof document.hasFocus === "function" && !document.hasFocus()) return;
    void finish();
  }, delay);

  pending = entry;
}

export async function copyText(value: string, label: string, options: CopyOptions = {}) {
  const clearAfterMs = options.clearAfterMs === undefined ? CLIPBOARD_CLEAR_MS : options.clearAfterMs;
  try {
    await navigator.clipboard.writeText(value);
    if (clearAfterMs !== null && clearAfterMs > 0 && value) {
      toast.success(`Copied ${label.toLowerCase()}`, { description: `Clipboard clears in ${Math.round(clearAfterMs / 1000)}s` });
      scheduleClipboardClear(value, clearAfterMs);
    } else {
      toast.success(`Copied ${label.toLowerCase()}`);
      cancelClipboardClear();
    }
    return true;
  } catch {
    toast.error(`Couldn't copy ${label.toLowerCase()}`);
    return false;
  }
}

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(value: string, label: string, options?: CopyOptions) {
    if (!value) return false;
    const ok = await copyText(value, label, options);
    if (ok) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1500);
    }
    return ok;
  }

  return { copied, copy };
}
