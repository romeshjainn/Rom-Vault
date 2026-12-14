import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutoLock, type AutoLockOptions } from "@/lib/vault/auto-lock";

function fakeDoc(initial: DocumentVisibilityState = "visible") {
  const target = new EventTarget();
  const doc = Object.assign(target, { visibilityState: initial });
  return {
    doc: doc as unknown as NonNullable<AutoLockOptions["doc"]>,
    set(state: DocumentVisibilityState) {
      doc.visibilityState = state;
      target.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

function setup(overrides: Partial<AutoLockOptions> = {}, visibility: DocumentVisibilityState = "visible") {
  const target = new EventTarget();
  const visibilityDoc = fakeDoc(visibility);
  const onLock = vi.fn();
  const autoLock = createAutoLock({
    idleMs: 60_000,
    lockOnHide: false,
    hideGraceMs: 30_000,
    onLock,
    target,
    doc: visibilityDoc.doc,
    ...overrides,
  });
  return { target, onLock, autoLock, ...visibilityDoc };
}

describe("auto-lock", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("locks after the idle timeout", () => {
    const { onLock } = setup();
    vi.advanceTimersByTime(59_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledWith("idle");
  });

  it("checks the idle limit when the Android app resumes", () => {
    const { onLock, doc } = setup();
    vi.setSystemTime(Date.now() + 60_000);
    (doc as unknown as EventTarget).dispatchEvent(new Event("resume"));
    expect(onLock).toHaveBeenCalledWith("idle");
  });

  it("locks instead of resetting the timer when the first input comes after a long sleep", () => {
    const { onLock, target } = setup();
    vi.setSystemTime(Date.now() + 8 * 3_600_000);
    target.dispatchEvent(new Event("pointermove"));
    expect(onLock).toHaveBeenCalledWith("idle");
  });

  it("never locks on resume when no lock is configured", () => {
    const { onLock, doc } = setup({ idleMs: 0 });
    vi.setSystemTime(Date.now() + 86_400_000);
    (doc as unknown as EventTarget).dispatchEvent(new Event("resume"));
    expect(onLock).not.toHaveBeenCalled();
  });

  it("pointer and keyboard activity postpone the lock", () => {
    const { onLock, target } = setup();
    vi.advanceTimersByTime(50_000);
    target.dispatchEvent(new Event("pointermove"));
    vi.advanceTimersByTime(50_000);
    target.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(59_000);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("locks immediately on return if idle time passed while timers were throttled", () => {
    const { onLock, set } = setup();
    set("hidden");
    vi.setSystemTime(Date.now() + 120_000);
    set("visible");
    expect(onLock).toHaveBeenCalledWith("idle");
  });

  it("locks when hidden longer than the grace period", () => {
    const { onLock, set } = setup({ lockOnHide: true });
    set("hidden");
    vi.advanceTimersByTime(29_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledWith("hidden");
  });

  it("does not lock when the tab returns within the grace period", () => {
    const { onLock, set, target } = setup({ lockOnHide: true });
    set("hidden");
    vi.advanceTimersByTime(10_000);
    set("visible");
    target.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(40_000);
    expect(onLock).not.toHaveBeenCalled();
  });

  it("checks the hidden duration on return even if the timer never fired", () => {
    const { onLock, set } = setup({ lockOnHide: true, idleMs: 3_600_000 });
    set("hidden");
    vi.setSystemTime(Date.now() + 45_000);
    set("visible");
    expect(onLock).toHaveBeenCalledWith("hidden");
  });

  it("locks immediately when hidden with a zero grace period", () => {
    const { onLock, set } = setup({ lockOnHide: true, hideGraceMs: 0 });
    set("hidden");
    expect(onLock).toHaveBeenCalledWith("hidden");
  });

  it("ignores hiding when lock-on-hide is off", () => {
    const { onLock, set } = setup({ idleMs: 3_600_000 });
    set("hidden");
    vi.advanceTimersByTime(600_000);
    expect(onLock).not.toHaveBeenCalled();
  });

  it("fires only once and stops listening after dispose", () => {
    const { onLock, autoLock, target } = setup();
    autoLock.dispose();
    vi.advanceTimersByTime(600_000);
    target.dispatchEvent(new Event("keydown"));
    expect(onLock).not.toHaveBeenCalled();
    const second = setup({ idleMs: 1000 });
    vi.advanceTimersByTime(10_000);
    expect(second.onLock).toHaveBeenCalledTimes(1);
  });
});
