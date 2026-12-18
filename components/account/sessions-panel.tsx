"use client";

import { useState } from "react";
import { Loader2, LogOut, MonitorSmartphone, RotateCw, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import type { SyncEngine } from "@/lib/sync/engine";
import { createClient } from "@/lib/supabase/client";
import { QUERY_KEYS } from "@/lib/query/keys";
import { useQueryCache } from "@/lib/query/use-query";
import type { SessionView } from "@/lib/auth/sessions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { endClientSession } from "@/components/auth/end-client-session";
import { revokeAllSessions, revokeOtherSessions, revokeSession, SessionsError } from "@/components/account/sessions-api";
import { SessionRow } from "@/components/account/session-row";
import type { SecurityOverview, SecurityOverviewData } from "@/components/account/use-security-overview";

type Busy = { type: "one"; id: string } | { type: "others" } | { type: "all" } | null;
type Confirm = { type: "one"; session: SessionView } | { type: "others" } | { type: "all" } | null;

type SessionsPanelProps = {
  overview: SecurityOverview;
  refreshing: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  userId: string;
  engine: Pick<SyncEngine, "stop"> | null;
  lock: () => void;
};

function confirmCopy(confirm: Exclude<Confirm, null>, otherCount: number) {
  if (confirm.type === "one") {
    return {
      title: `Sign out ${confirm.session.device}?`,
      description: "That session stops working right away and its Vault locks. This device stays signed in.",
      label: "Sign out",
    };
  }
  if (confirm.type === "others") {
    return {
      title: "Sign out other devices?",
      description: `${otherCount === 1 ? "1 other session" : `${otherCount} other sessions`} will be signed out right away. This device stays signed in.`,
      label: "Sign out others",
    };
  }
  return {
    title: "Sign out everywhere?",
    description: "Every session is signed out right away, including this one. You'll need your master password to sign in again.",
    label: "Sign out everywhere",
  };
}

export function SessionsPanel({ overview, refreshing, onRefresh, onRetry, userId, engine, lock }: SessionsPanelProps) {
  const cache = useQueryCache();
  const [busy, setBusy] = useState<Busy>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [lastConfirm, setLastConfirm] = useState<Exclude<Confirm, null>>({ type: "all" });
  if (confirm && confirm !== lastConfirm) setLastConfirm(confirm);

  const sessions = overview.status === "ready" ? overview.sessions : [];
  const current = sessions.find((session) => session.current) ?? null;
  const others = sessions.filter((session) => !session.current);
  const working = busy !== null;
  const copy = confirmCopy(confirm ?? lastConfirm, others.length);

  function endHere(reason: "ended" | "signed-out-everywhere") {
    void endClientSession({ reason, userId, supabase: createClient(), engine, lock });
  }

  function handleFailure(error: unknown, title: string, retry: () => void) {
    if (error instanceof SessionsError && error.code === "revoked") {
      endHere("ended");
      return;
    }
    toast.error(title, { description: "Check your connection and try again.", action: { label: "Try again", onClick: retry } });
  }

  function dropSessions(keep: (session: SecurityOverviewData["rows"][number]) => boolean) {
    cache.setData<SecurityOverviewData>(QUERY_KEYS.securityOverview, (current) => ({ ...current, rows: current.rows.filter(keep) }));
    cache.invalidate(QUERY_KEYS.devices);
    onRefresh();
  }

  async function revokeOne(session: SessionView) {
    setBusy({ type: "one", id: session.id });
    try {
      const revoked = await revokeSession(createClient(), session.id);
      if (revoked) toast.success(`Signed out ${session.device}`, { description: "That session can't be used again." });
      else toast.info("That session had already ended");
      dropSessions((row) => row.id !== session.id);
    } catch (error) {
      handleFailure(error, `Couldn't sign out ${session.device}`, () => void revokeOne(session));
    } finally {
      setBusy(null);
    }
  }

  async function revokeOthers() {
    setBusy({ type: "others" });
    try {
      const count = await revokeOtherSessions(createClient(), current?.id ?? null);
      toast.success(count === 1 ? "Signed out 1 other session" : `Signed out ${count} other sessions`, {
        description: "This device stays signed in.",
      });
      dropSessions((row) => row.is_current);
    } catch (error) {
      handleFailure(error, "Couldn't sign out other devices", () => void revokeOthers());
    } finally {
      setBusy(null);
    }
  }

  async function revokeEverywhere() {
    setBusy({ type: "all" });
    try {
      await revokeAllSessions(createClient(), current?.id ?? null);
      endHere("signed-out-everywhere");
    } catch (error) {
      setBusy(null);
      handleFailure(error, "Couldn't sign out everywhere", () => void revokeEverywhere());
    }
  }

  function onConfirm() {
    const target = confirm;
    setConfirm(null);
    if (!target) return;
    if (target.type === "one") void revokeOne(target.session);
    else if (target.type === "others") void revokeOthers();
    else void revokeEverywhere();
  }

  const summary =
    overview.status === "ready"
      ? sessions.length === 1
        ? "Only this device is signed in."
        : `${sessions.length} signed-in sessions`
      : overview.status === "loading"
        ? "Loading sessions…"
        : "Sessions unavailable";

  return (
    <>
      <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 md:px-5">
        <div className="min-w-0">
          <p className="text-sm font-medium">Active sessions</p>
          <p className="text-xs/5 text-muted-foreground" aria-live="polite">
            {summary}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 text-muted-foreground md:size-8"
          aria-label="Refresh sessions"
          title="Refresh sessions"
          disabled={overview.status === "loading" || refreshing || working}
          onClick={onRefresh}
        >
          <RotateCw className={refreshing ? "motion-safe:animate-spin" : undefined} aria-hidden />
        </Button>
      </div>

      {overview.status === "loading" && (
        <div aria-busy="true" aria-label="Loading sessions">
          {[0, 1].map((row) => (
            <div key={row} className="flex min-h-16 items-center gap-3.5 px-4 py-3 md:px-5">
              <Skeleton className="size-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {(overview.status === "error" || overview.status === "ended") && (
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-5" role="alert">
          <p className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">
            {overview.status === "ended"
              ? "This session has ended. Sign in again to manage your sessions."
              : "Sessions couldn't be loaded. Check your connection and try again."}
          </p>
          {overview.status === "ended" ? (
            <Button variant="outline" className="h-11 gap-1.5 md:h-8" onClick={() => endHere("ended")}>
              <LogOut aria-hidden />
              Sign in again
            </Button>
          ) : (
            <Button variant="outline" className="h-11 gap-1.5 md:h-8" onClick={onRetry}>
              <RotateCw aria-hidden />
              Retry
            </Button>
          )}
        </div>
      )}

      {overview.status === "ready" && sessions.length === 0 && (
        <div className="flex min-h-16 items-center gap-3.5 px-4 py-3.5 md:px-5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <MonitorSmartphone className="size-4" aria-hidden />
          </span>
          <p className="text-sm text-muted-foreground">No active sessions were found. Refresh to check again.</p>
        </div>
      )}

      {overview.status === "ready" && sessions.length > 0 && (
        <ul className="divide-y" aria-label="Active sessions">
          {sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              revoking={busy?.type === "one" && busy.id === session.id}
              disabled={working}
              onRevoke={(target) => setConfirm({ type: "one", session: target })}
            />
          ))}
        </ul>
      )}

      {overview.status === "ready" && (
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 md:px-5">
          <p className="min-w-0 flex-1 basis-48 text-xs/5 text-muted-foreground">
            Signed-out sessions stop working immediately. Their Vault locks and they need your master password again.
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              variant="outline"
              className="h-11 gap-1.5 md:h-8"
              disabled={working || others.length === 0}
              onClick={() => setConfirm({ type: "others" })}
            >
              {busy?.type === "others" ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <LogOut aria-hidden />}
              {busy?.type === "others" ? "Signing out…" : "Sign out other devices"}
            </Button>
            <Button
              variant="outline"
              className="h-11 gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive md:h-8"
              disabled={working}
              onClick={() => setConfirm({ type: "all" })}
            >
              {busy?.type === "all" ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <ShieldOff aria-hidden />}
              {busy?.type === "all" ? "Signing out…" : "Sign out everywhere"}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDeleteDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.label}
        onConfirm={onConfirm}
      />
    </>
  );
}
