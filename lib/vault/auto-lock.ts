export type AutoLockOptions = {
  idleMs: number;
  lockOnHide: boolean;
  hideGraceMs: number;
  onLock: (reason: "idle" | "hidden") => void;
  target?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  doc?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  now?: () => number;
};

export type AutoLock = {
  touch(): void;
  dispose(): void;
};

export const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

export function createAutoLock(options: AutoLockOptions): AutoLock {
  const target = options.target ?? window;
  const doc = options.doc ?? document;
  const now = options.now ?? Date.now;
  const { idleMs, lockOnHide, hideGraceMs, onLock } = options;

  let lastActivity = now();
  let hiddenAt: number | null = doc.visibilityState === "hidden" ? now() : null;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let done = false;

  function fire(reason: "idle" | "hidden") {
    if (done) return;
    dispose();
    onLock(reason);
  }

  function scheduleIdle() {
    clearTimeout(idleTimer);
    if (done || !(idleMs > 0)) return;
    const remaining = lastActivity + idleMs - now();
    if (remaining <= 0) return fire("idle");
    idleTimer = setTimeout(scheduleIdle, remaining);
  }

  function check() {
    if (done) return;
    if (idleMs > 0 && now() - lastActivity >= idleMs) return fire("idle");
    if (lockOnHide && hiddenAt !== null && now() - hiddenAt >= hideGraceMs) return fire("hidden");
  }

  function onActivity() {
    check();
    if (done) return;
    lastActivity = now();
  }

  function onVisibility() {
    if (done) return;
    if (doc.visibilityState === "hidden") {
      hiddenAt = now();
      if (lockOnHide) {
        clearTimeout(hideTimer);
        if (hideGraceMs <= 0) return fire("hidden");
        hideTimer = setTimeout(check, hideGraceMs);
      }
      return;
    }
    clearTimeout(hideTimer);
    check();
    hiddenAt = null;
    scheduleIdle();
  }

  const listenerOptions: AddEventListenerOptions = { capture: true, passive: true };
  for (const type of ACTIVITY_EVENTS) target.addEventListener(type, onActivity, listenerOptions);
  target.addEventListener("focus", check, listenerOptions);
  doc.addEventListener("visibilitychange", onVisibility);
  doc.addEventListener("resume", check);
  scheduleIdle();
  if (lockOnHide && hiddenAt !== null) hideTimer = setTimeout(check, hideGraceMs);

  function dispose() {
    if (done) return;
    done = true;
    clearTimeout(idleTimer);
    clearTimeout(hideTimer);
    for (const type of ACTIVITY_EVENTS) target.removeEventListener(type, onActivity, listenerOptions);
    target.removeEventListener("focus", check, listenerOptions);
    doc.removeEventListener("visibilitychange", onVisibility);
    doc.removeEventListener("resume", check);
  }

  return { touch: onActivity, dispose };
}
