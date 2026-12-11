"use client";

import { useEffect, useRef } from "react";
import type { SyncEngine } from "@/lib/sync/engine";
import { createClient } from "@/lib/supabase/client";
import { classifyUserCheck } from "@/lib/auth/session-check";
import { isSigningOut, subscribeSessionEnded, type SessionEndReason } from "@/lib/auth/session-signal";
import { recentKeyringLoad } from "@/lib/vault/keyring-signal";
import { useVaultSession } from "@/lib/vault/session-provider";
import { endClientSession } from "@/components/auth/end-client-session";

export const SESSION_CHECK_INTERVAL_MS = 5 * 60_000;
export const SESSION_CHECK_MIN_GAP_MS = 30_000;

type SessionWatchdogProps = { engine?: Pick<SyncEngine, "stop"> | null };

export function SessionWatchdog({ engine = null }: SessionWatchdogProps) {
  const { userId, lockAndWipe } = useVaultSession();
  const latest = useRef({ userId, lockAndWipe, engine });

  useEffect(() => {
    latest.current = { userId, lockAndWipe, engine };
  });

  useEffect(() => {
    const supabase = createClient();
    let lastCheck = Date.now();
    let checking = false;
    let disposed = false;

    const end = (reason: SessionEndReason) => {
      if (disposed) return;
      const { userId: currentUser, lockAndWipe: wipeVault, engine: currentEngine } = latest.current;
      void endClientSession({
        reason,
        userId: currentUser,
        supabase,
        engine: currentEngine,
        lock: () => void wipeVault().catch(() => undefined),
        next: `${window.location.pathname}${window.location.search}`,
      });
    };

    const check = async (force = false) => {
      if (checking || isSigningOut()) return;
      if (!force && Date.now() - lastCheck < SESSION_CHECK_MIN_GAP_MS) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const { userId: currentUser, engine: currentEngine } = latest.current;
        if (!force && currentEngine && currentUser) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (await recentKeyringLoad(currentUser, Date.now() - SESSION_CHECK_MIN_GAP_MS)) return;
        }
        const { data, error } = await supabase.auth.getUser();
        const result = classifyUserCheck(data.user, error);
        if (!disposed && !isSigningOut() && (result === "revoked" || result === "missing")) end("ended");
      } catch {
      } finally {
        checking = false;
      }
    };

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !isSigningOut()) end("ended");
    });
    const endUnlessValid = async (reason: SessionEndReason) => {
      const stillValid = await supabase.auth
        .getUser()
        .then(({ data, error }) => classifyUserCheck(data.user, error) === "valid")
        .catch(() => false);
      if (!stillValid && !isSigningOut()) end(reason);
    };
    const unsubscribe = subscribeSessionEnded((reason, remote) => {
      if (isSigningOut()) return;
      if (remote) void endUnlessValid(reason);
      else end(reason);
    });
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
    };
    const onFocus = () => void check();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, SESSION_CHECK_INTERVAL_MS);

    return () => {
      disposed = true;
      data.subscription.unsubscribe();
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
