export const KEYRING_CHECK_INTERVAL_MS = 15 * 60_000;
export const KEYRING_CHECK_MIN_GAP_MS = 60_000;

export type KeyringWatchOptions = {
  check: () => void;
  intervalMs?: number;
  minGapMs?: number;
  subscribeRemote?: (onChange: () => void) => () => void;
  target?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  doc?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
};

export function watchKeyring(options: KeyringWatchOptions): () => void {
  const target = options.target ?? window;
  const doc = options.doc ?? document;
  const intervalMs = options.intervalMs ?? KEYRING_CHECK_INTERVAL_MS;
  const minGapMs = options.minGapMs ?? KEYRING_CHECK_MIN_GAP_MS;
  let done = false;
  let lastRun = Number.NEGATIVE_INFINITY;

  const run = () => {
    if (done) return;
    lastRun = Date.now();
    try {
      options.check();
    } catch {}
  };
  const whenVisible = () => {
    if (doc.visibilityState !== "hidden" && Date.now() - lastRun >= minGapMs) run();
  };

  target.addEventListener("focus", whenVisible);
  target.addEventListener("online", run);
  doc.addEventListener("visibilitychange", whenVisible);
  const timer = intervalMs > 0 ? setInterval(whenVisible, intervalMs) : undefined;
  let unsubscribe: (() => void) | undefined;
  try {
    unsubscribe = options.subscribeRemote?.(run);
  } catch {}
  run();

  return () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    target.removeEventListener("focus", whenVisible);
    target.removeEventListener("online", run);
    doc.removeEventListener("visibilitychange", whenVisible);
    try {
      unsubscribe?.();
    } catch {}
  };
}
