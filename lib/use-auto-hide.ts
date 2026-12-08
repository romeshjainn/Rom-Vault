"use client";

import { useEffect, useRef } from "react";

export const REVEAL_TIMEOUT_MS = 30_000;

export function useAutoHide(revealed: boolean, hide: () => void, timeoutMs: number = REVEAL_TIMEOUT_MS) {
  const latest = useRef(hide);

  useEffect(() => {
    latest.current = hide;
  });

  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => latest.current(), timeoutMs);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") latest.current();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [revealed, timeoutMs]);
}
