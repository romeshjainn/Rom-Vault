"use client";

import { logError } from "@/lib/diagnostics/error-log";
import { useCallback, useRef, useState } from "react";
import { Download, RotateCw } from "lucide-react";
import { AppUpdateError, checkNativeRelease, installNativeRelease, type NativeRelease } from "@/lib/native/app-updater";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SettingRow } from "@/components/settings/setting-row";

export type NativeUpdateState =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "none" }
  | { phase: "check-failed" }
  | { phase: "available"; release: NativeRelease }
  | { phase: "installing"; release: NativeRelease; fraction: number }
  | { phase: "handoff"; release: NativeRelease }
  | { phase: "failed"; release: NativeRelease; message: string };

export function formatSize(bytes: number | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function useNativeUpdate() {
  const [state, setState] = useState<NativeUpdateState>({ phase: "idle" });
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ phase: "checking" });
    try {
      const release = await checkNativeRelease();
      setState(release ? { phase: "available", release } : { phase: "none" });
    } catch (error) {
      logError("update", error);
      setState({ phase: "check-failed" });
    } finally {
      busy.current = false;
    }
  }, []);

  const install = useCallback(async (release: NativeRelease) => {
    if (busy.current) return;
    busy.current = true;
    setState({ phase: "installing", release, fraction: 0 });
    try {
      await installNativeRelease(release, (fraction) => {
        setState({ phase: "installing", release, fraction: Math.min(1, Math.max(0, fraction)) });
      });
      setState({ phase: "handoff", release });
    } catch (error) {
      logError("update", error);
      const message = error instanceof AppUpdateError ? error.message : "The update couldn't be installed. Try again.";
      setState({ phase: "failed", release, message });
    } finally {
      busy.current = false;
    }
  }, []);

  return { state, check, install };
}

type Props = {
  state: NativeUpdateState;
  install: (release: NativeRelease) => void;
  needsNewApp: boolean;
  installedVersion: string | null;
};

export function NativeUpdateRows({ state, install, needsNewApp, installedVersion }: Props) {
  const release = "release" in state ? state.release : null;
  const size = formatSize(release?.sizeBytes);

  if (needsNewApp && !release) {
    return (
      <SettingRow
        label="New Android app needed"
        description="The latest web update needs a newer Android app than the one installed. Install the new app to continue receiving updates."
      >
        {state.phase === "checking" ? (
          <span role="status" className="text-sm text-muted-foreground">Looking for the app…</span>
        ) : (
          <Button asChild size="sm" variant="outline" className="h-11 md:h-8">
            <a href="/downloads/rom-vault.apk" download="rom-vault.apk">
              <Download className="size-4" aria-hidden />
              Download APK
            </a>
          </Button>
        )}
      </SettingRow>
    );
  }

  if (!release) {
    if (state.phase === "none") {
      return (
        <SettingRow label="Android app" description={installedVersion ? `Version ${installedVersion} is the latest.` : "No newer Android app found."}>
          <span role="status" className="text-sm font-medium text-success">Up to date</span>
        </SettingRow>
      );
    }
    if (state.phase === "check-failed") {
      return (
        <SettingRow label="Android app" description="Check your connection, then check for updates again.">
          <span role="status" className="text-sm font-medium text-destructive">Couldn&apos;t check</span>
        </SettingRow>
      );
    }
    return null;
  }

  const label = needsNewApp ? "New Android app needed" : "Android app update";
  const intro = needsNewApp ? "The latest web update needs this newer Android app. " : "";
  const details = [`Version ${release.versionName}`, size].filter(Boolean).join(" · ");
  const warning = "Vault restarts to install and may need unlocking afterwards.";

  return (
    <>
      <SettingRow label={label} description={`${intro}${details}. ${warning}`}>
        {state.phase === "available" && (
          <Button className="h-11 md:h-8" onClick={() => install(release)}>
            <Download className="size-4" aria-hidden />
            Download and install
          </Button>
        )}
        {state.phase === "failed" && (
          <Button variant="outline" className="h-11 md:h-8" onClick={() => install(release)}>
            <RotateCw className="size-4" aria-hidden />
            Retry
          </Button>
        )}
        {state.phase === "handoff" && (
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className="text-sm font-medium text-primary">Follow the Android prompt</span>
            <Button variant="outline" className="h-11 md:h-8" onClick={() => install(release)}>
              <RotateCw className="size-4" aria-hidden />
              Try again
            </Button>
          </div>
        )}
      </SettingRow>
      {release.notes && (
        <p className="px-4 pb-3 text-xs/5 whitespace-pre-line text-muted-foreground md:px-5">{release.notes}</p>
      )}
      {state.phase === "installing" && (
        <div className="px-4 pb-3.5 md:px-5">
          <Progress value={Math.round(state.fraction * 100)} aria-label="Download progress" />
          <p role="status" className="mt-1.5 text-xs text-muted-foreground tabular-nums">
            Downloading {Math.round(state.fraction * 100)}%
          </p>
        </div>
      )}
      {state.phase === "failed" && (
        <p role="alert" className="px-4 pb-3.5 text-xs text-destructive md:px-5">
          {state.message}
        </p>
      )}
    </>
  );
}
