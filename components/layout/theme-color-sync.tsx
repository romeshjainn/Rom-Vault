"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { isNativeAndroid } from "@/lib/sms/native";

const themeColors = { light: "#f6f7f8", dark: "#0d0e11" };

async function syncSystemBars(theme: "light" | "dark") {
  const { Capacitor, SystemBars, SystemBarsStyle } = await import("@capacitor/core");
  if (!Capacitor.isPluginAvailable("SystemBars")) return;
  await SystemBars.setStyle({ style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
}

export function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    const apply = () => {
      for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
        meta.setAttribute("content", themeColors[resolvedTheme]);
      }
    };
    apply();
    if (isNativeAndroid()) void syncSystemBars(resolvedTheme);
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true });
    return () => observer.disconnect();
  }, [resolvedTheme]);

  return null;
}
