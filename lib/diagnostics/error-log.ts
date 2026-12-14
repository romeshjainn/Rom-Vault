import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { redactMessage, redactText, trimStack } from "@/lib/diagnostics/redact";
import { appVersion } from "@/lib/security/version";

export const ERROR_LOG_CAP = 500;

export type ErrorLogEntry = {
  id: string;
  fingerprint: string;
  at: string;
  firstAt: string;
  source: string;
  message: string;
  stack?: string;
  version: string;
  count: number;
};

interface LogSchema extends DBSchema {
  entries: { key: string; value: ErrorLogEntry; indexes: { at: string; fingerprint: string } };
}

const DB_NAME = "vault-error-log";
const STORE = "entries";
const BURST_LIMIT = 30;
const BURST_WINDOW_MS = 10_000;

let dbPromise: Promise<IDBPDatabase<LogSchema>> | null = null;
let queue: Promise<void> = Promise.resolve();
let burst: number[] = [];
const listeners = new Set<() => void>();

function openLog() {
  dbPromise ??= openDB<LogSchema>(DB_NAME, 1, {
    upgrade(db) {
      const store = db.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("at", "at");
      store.createIndex("fingerprint", "fingerprint");
    },
  });
  return dbPromise;
}

export function resetErrorLogConnection() {
  const pending = dbPromise;
  dbPromise = null;
  burst = [];
  void pending?.then((db) => db.close()).catch(() => undefined);
}

function notify() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      continue;
    }
  }
}

export function subscribeErrorLog(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) return { message: error.message || error.name, stack: error.stack };
  if (typeof error === "string") return { message: error };
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return { message, stack: typeof (error as { stack?: unknown }).stack === "string" ? (error as { stack: string }).stack : undefined };
    return { message: Object.prototype.toString.call(error) };
  }
  return { message: String(error) };
}

function hash(value: string) {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function buildEntry(source: string, error: unknown, now = new Date()): ErrorLogEntry {
  const raw = describe(error);
  const message = redactMessage(raw.message) || "Unknown error";
  const stack = trimStack(raw.stack);
  const cleanSource = redactText(source).slice(0, 60) || "app";
  const fingerprint = hash(`${cleanSource}|${message}|${stack?.split("\n")[1] ?? ""}`);
  const at = now.toISOString();
  return { id: `${at}-${fingerprint}`, fingerprint, at, firstAt: at, source: cleanSource, message, stack, version: appVersion(), count: 1 };
}

export async function saveEntry(entry: ErrorLogEntry) {
  const db = await openLog();
  const tx = db.transaction(STORE, "readwrite");
  const existing = await tx.store.index("fingerprint").get(entry.fingerprint);
  if (existing) {
    await tx.store.put({ ...existing, at: entry.at, count: existing.count + 1, version: entry.version });
  } else {
    await tx.store.put(entry);
    let total = await tx.store.count();
    if (total > ERROR_LOG_CAP) {
      let cursor = await tx.store.index("at").openCursor();
      while (cursor && total > ERROR_LOG_CAP) {
        await cursor.delete();
        total -= 1;
        cursor = await cursor.continue();
      }
    }
  }
  await tx.done;
}

function allowed(now: number) {
  burst = burst.filter((time) => now - time < BURST_WINDOW_MS);
  if (burst.length >= BURST_LIMIT) return false;
  burst.push(now);
  return true;
}

export function recordError(source: string, error: unknown): Promise<void> {
  try {
    if (typeof indexedDB === "undefined" || !allowed(Date.now())) return Promise.resolve();
    const entry = buildEntry(source, error);
    queue = queue.then(() => saveEntry(entry)).then(notify, () => undefined);
    return queue;
  } catch {
    return Promise.resolve();
  }
}

export function logError(source: string, error: unknown): void {
  void recordError(source, error);
}

export async function listErrors(): Promise<ErrorLogEntry[]> {
  try {
    if (typeof indexedDB === "undefined") return [];
    const db = await openLog();
    const all = await db.getAll(STORE);
    return all.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  } catch {
    return [];
  }
}

export async function clearErrors(): Promise<boolean> {
  try {
    if (typeof indexedDB === "undefined") return true;
    await queue;
    const db = await openLog();
    await db.clear(STORE);
    notify();
    return true;
  } catch {
    return false;
  }
}

export function formatEntryForCopy(entry: ErrorLogEntry): string {
  const lines = [
    `Time: ${entry.at}`,
    `Source: ${entry.source}`,
    `Message: ${entry.message}`,
    `App version: ${entry.version}`,
    `Occurrences: ${entry.count}${entry.count > 1 ? ` (first ${entry.firstAt})` : ""}`,
  ];
  if (entry.stack) lines.push("", entry.stack);
  return lines.join("\n");
}

let installed = false;

export function installErrorCapture() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  try {
    window.addEventListener("error", (event) => {
      if (/ResizeObserver loop/i.test(event.message ?? "")) return;
      logError("window", event.error ?? event.message ?? "Script error");
    });
    window.addEventListener("unhandledrejection", (event) => {
      logError("promise", event.reason ?? "Unhandled rejection");
    });
  } catch {
    installed = false;
  }
}
