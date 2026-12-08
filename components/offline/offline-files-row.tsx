"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, RotateCw, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/format";
import { downloadAttachmentCiphertext } from "@/lib/files/attachments";
import { createClient } from "@/lib/supabase/client";
import type { SyncEngine } from "@/lib/sync/engine";
import { setOfflineCopy } from "@/lib/sync/offline-copy";
import {
  checkSpace,
  downloadOfflineFiles,
  summarizeOfflineFiles,
  type OfflineFile,
  type OfflineFilesProgress,
  type OfflineFilesResult,
  type OfflineFilesSummary,
} from "@/lib/sync/offline-files";
import { estimateStorage } from "@/lib/sync/storage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAttachmentRows } from "@/components/settings/backup-service";
import { formatBytes, usageSegments } from "@/components/settings/settings-format";

const SEGMENTS = 24;

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; files: OfflineFile[]; summary: OfflineFilesSummary };

type OfflineFilesRowProps = {
  engine: SyncEngine;
  userId: string;
  online: boolean;
  onChanged?: () => void;
};

export function offlineFilesMessage(result: OfflineFilesResult): { tone: "success" | "warning" | "error"; title: string; description?: string } {
  const saved = result.downloaded + result.verified;
  if (result.stoppedForQuota) {
    return {
      tone: "error",
      title: "This device ran out of space",
      description: `${plural(saved, "file")} saved before space ran out. Free up space on this device, then download again.`,
    };
  }
  if (result.aborted) return { tone: "warning", title: "Download stopped", description: `${plural(saved, "file")} available offline so far.` };
  if (result.failures.length) {
    const integrity = result.failures.filter((failure) => failure.reason === "integrity").length;
    return {
      tone: "warning",
      title: `${plural(result.failures.length, "file")} couldn't be saved`,
      description: integrity
        ? `${plural(integrity, "file")} failed the integrity check and weren't kept. Try again.`
        : "Check your connection and try again. Files already saved stay available.",
    };
  }
  return {
    tone: "success",
    title: "Files saved for offline use",
    description: result.repaired ? `${plural(result.repaired, "damaged copy", "damaged copies")} replaced.` : undefined,
  };
}

export function OfflineFilesRow({ engine, userId, online, onChanged }: OfflineFilesRowProps) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<OfflineFilesProgress | null>(null);
  const [spaceError, setSpaceError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAttachmentRows(createClient()), engine.cachedAttachmentIds()]).then(
      ([rows, cachedIds]) => {
        if (!active) return;
        const files = rows.filter((row) => !row.deleted).map((row) => ({ id: row.id, sha256: row.sha256, sizeBytes: row.size_bytes }));
        const summary = summarizeOfflineFiles(files, cachedIds);
        if (summary.cached === summary.total) setOfflineCopy({ filesSaved: true, filesFailed: false });
        setLoad({ status: "ready", files, summary });
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [engine, attempt]);

  useEffect(() => () => controller.current?.abort(), []);

  async function start(files: OfflineFile[], summary: OfflineFilesSummary) {
    setSpaceError(null);
    const space = checkSpace(summary.totalBytes - summary.cachedBytes, await estimateStorage());
    if (!space.ok) {
      setSpaceError(
        `Needs about ${formatBytes(space.neededBytes)}, but only ${formatBytes(space.availableBytes)} is free for Vault on this device.`,
      );
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setProgress({ done: 0, total: files.length, bytesDone: 0, bytesTotal: summary.totalBytes });
    const supabase = createClient();
    try {
      const result = await downloadOfflineFiles({
        files,
        engine,
        signal: abort.signal,
        onProgress: setProgress,
        fetchCiphertext: (file, signal) =>
          downloadAttachmentCiphertext({ attachment: { id: file.id, sha256: file.sha256, sizeBytes: file.sizeBytes }, userId, supabase, cache: null, signal }),
      });
      if (result.aborted || result.stoppedForQuota || result.failures.length) setOfflineCopy({ filesSaved: false, filesFailed: true });
      const message = offlineFilesMessage(result);
      toast[message.tone](message.title, message.description ? { description: message.description } : undefined);
    } catch {
      setOfflineCopy({ filesSaved: false, filesFailed: true });
      toast.error("Couldn't save files offline", { description: "Try again in a moment." });
    } finally {
      controller.current = null;
      setProgress(null);
      refresh();
      onChanged?.();
    }
  }

  if (load.status === "loading") {
    return (
      <div className="flex min-h-16 items-center gap-3 px-4 py-3.5 md:px-5" aria-busy="true" aria-label="Loading offline files">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-32 rounded-full" />
          <Skeleton className="h-2.5 w-48 max-w-full rounded-full" />
        </div>
      </div>
    );
  }

  if (load.status === "error") {
    return (
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-5">
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-sm font-medium">Files for offline use</p>
          <p className="mt-0.5 text-xs/5 text-muted-foreground">
            {online ? "Your file list couldn't be loaded." : "Connect to the internet to check which files are saved."}
          </p>
        </div>
        <Button
          variant="outline"
          className="h-10 gap-1.5 md:h-8"
          disabled={!online}
          onClick={() => {
            setLoad({ status: "loading" });
            refresh();
          }}
        >
          <RotateCw aria-hidden />
          Retry
        </Button>
      </div>
    );
  }

  const { files, summary } = load;
  const missing = summary.total - summary.cached;
  const description =
    summary.total === 0
      ? "You haven't added any files yet. Files you add later are saved here when you open them."
      : missing === 0
        ? `All ${plural(summary.total, "file")} (${formatBytes(summary.totalBytes)}) are saved on this device.`
        : `${summary.cached} of ${plural(summary.total, "file")} saved. Files you open are saved automatically; download the rest to have everything offline.`;
  const value = progress && progress.bytesTotal > 0 ? Math.round((progress.bytesDone / progress.bytesTotal) * 100) : 0;
  const filled = usageSegments(value, 100, SEGMENTS);

  return (
    <div className="space-y-3 px-4 py-3.5 md:px-5">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-sm font-medium">Files for offline use</p>
          <p className="mt-0.5 text-xs/5 text-muted-foreground">{description}</p>
        </div>
        {progress ? (
          <Button variant="outline" className="h-10 gap-1.5 md:h-8" onClick={() => controller.current?.abort()}>
            <X aria-hidden />
            Stop
          </Button>
        ) : (
          summary.total > 0 && (
            <Button variant="outline" className="h-10 gap-1.5 md:h-8" disabled={!online} onClick={() => void start(files, summary)}>
              <Download aria-hidden />
              {missing === 0 ? "Verify files" : `Download ${formatBytes(summary.totalBytes - summary.cachedBytes)}`}
            </Button>
          )
        )}
      </div>
      {progress && (
        <div className="space-y-2 rounded-lg border bg-subtle px-3 py-3">
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <p className="flex items-center gap-1.5 font-medium" aria-live="polite">
              <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden />
              Saving and checking files
            </p>
            <p className="font-mono text-xs text-muted-foreground tabular-nums">
              {progress.done}/{progress.total}
            </p>
          </div>
          <div
            className="flex gap-0.5"
            role="progressbar"
            aria-label="Saving files for offline use"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value}
          >
            {Array.from({ length: SEGMENTS }, (_, index) => (
              <span key={index} className={cn("h-1.5 flex-1 rounded-xs transition-colors duration-200", index < filled ? "bg-cat-contact" : "bg-muted")} />
            ))}
          </div>
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatBytes(progress.bytesDone)} of {formatBytes(progress.bytesTotal)}
          </p>
        </div>
      )}
      {spaceError && (
        <p role="alert" className="text-xs/5 text-destructive">
          {spaceError}
        </p>
      )}
    </div>
  );
}
