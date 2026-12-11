"use client";

import { useEffect, useState } from "react";
import { CircleArrowUp, Check, Download } from "lucide-react";
import androidRelease from "@/lib/android-release.json";
import { getNativeInfo, type NativeInfo } from "@/lib/ota/native";
import { useUpdates } from "@/lib/ota/use-updates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SettingRow } from "@/components/settings/setting-row";
import { SettingsGroup } from "@/components/settings/settings-group";

const mono = "font-mono text-sm text-muted-foreground tabular-nums";

export type AndroidAppState = "browser" | "checking" | "current" | "outdated";

export function androidAppState(isNative: boolean, native: NativeInfo | null | undefined, latestBuild: number): AndroidAppState {
  if (!isNative) return "browser";
  if (native === undefined) return "checking";
  return native && native.build >= latestBuild ? "current" : "outdated";
}

const BADGE: Record<Exclude<AndroidAppState, "checking">, { label: string; tone: string; icon: typeof Check }> = {
  browser: { label: "Latest", tone: "text-success", icon: Check },
  current: { label: "Up to date", tone: "text-success", icon: Check },
  outdated: { label: "App update available", tone: "text-primary", icon: CircleArrowUp },
};

export function AndroidAppSettings() {
  const updates = useUpdates();
  const isNative = updates?.isNative ?? false;
  const [native, setNative] = useState<NativeInfo | null | undefined>(undefined);

  useEffect(() => {
    if (!isNative) return;
    let active = true;
    void getNativeInfo().then((info) => {
      if (active) setNative(info);
    });
    return () => {
      active = false;
    };
  }, [isNative]);

  const state = androidAppState(isNative, native, androidRelease.build);
  const badge = state === "checking" ? null : BADGE[state];
  const webBuild = updates?.installed?.id;

  return (
    <SettingsGroup
      title="Android app"
      description={isNative ? "The app on this phone. Web updates install automatically." : "Install the latest Android build on your phone."}
    >
      <SettingRow
        label="Latest version"
        description={`Updated ${new Date(androidRelease.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className={mono}>{`${androidRelease.version} (${androidRelease.build})`}</span>
          {badge && (
            <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium", badge.tone)}>
              <badge.icon className="size-3.5" aria-hidden />
              {badge.label}
            </span>
          )}
        </span>
      </SettingRow>
      {(state === "browser" || state === "outdated") && (
        <SettingRow label="Download APK" description={`rom-vault.apk · ${(androidRelease.sizeBytes / 1048576).toFixed(1)} MB`}>
          <Button asChild size="sm" variant="outline">
            <a href="/downloads/rom-vault.apk" download="rom-vault.apk">
              <Download className="size-4" aria-hidden />
              Download
            </a>
          </Button>
        </SettingRow>
      )}
      {webBuild && (
        <p className="px-4 py-3 text-xs text-muted-foreground md:px-5">
          Web version <span className="font-mono tabular-nums">{webBuild}</span> — updates automatically
        </p>
      )}
    </SettingsGroup>
  );
}
