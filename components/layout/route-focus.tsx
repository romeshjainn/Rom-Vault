"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const OVERLAY_CLOSE_MS = 300;

export function RouteFocus() {
  const pathname = usePathname();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;

    const timer = setTimeout(() => {
      const main = document.getElementById("main-content");
      const active = document.activeElement;
      if (!main || main.contains(active) || active?.closest("[role='dialog'], [role='alertdialog']")) return;
      main.focus({ preventScroll: true });
    }, OVERLAY_CLOSE_MS);

    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
