"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useVault } from "@/lib/vault-store";
import { fetchOwnerShares, revokeShareLink, ShareRequestError, type OwnerShare } from "@/lib/sharing/client";
import { QUERY_KEYS, STALE_MS } from "@/lib/query/keys";
import { useQuery, useQueryCache } from "@/lib/query/use-query";
import { mergeShares, pendingRevokes, terminalUpdates, type ServerSnapshot, type ShareView } from "@/components/shared/share-sync";

const TICK_MS = 30_000;
const REVOKE_RETRY_MS = 60_000;

function subscribeClock(onChange: () => void) {
  const timer = setInterval(onChange, TICK_MS);
  return () => clearInterval(timer);
}

const clockSnapshot = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;

export function useNow() {
  return useSyncExternalStore(subscribeClock, clockSnapshot, clockSnapshot);
}

export type ServerState = "loading" | "ready" | "error";

const loadOwnerShares = () => fetchOwnerShares();

export function useOwnerShares() {
  const { data, updatedAt, error, refresh } = useQuery<OwnerShare[]>({
    key: QUERY_KEYS.shares,
    load: loadOwnerShares,
    staleMs: STALE_MS.shares,
  });
  const snapshot = useMemo<ServerSnapshot | null>(() => (data ? { shares: data, fetchedAt: updatedAt } : null), [data, updatedAt]);
  const state: ServerState = error ? "error" : data ? "ready" : "loading";
  const message = error ? (error instanceof ShareRequestError ? error.message : "Couldn't check link status.") : null;

  return { snapshot, state, error: message, refresh };
}

export function useShareViews() {
  const { shares, actions } = useVault();
  const { snapshot, state, error, refresh } = useOwnerShares();
  const cache = useQueryCache();
  const now = useNow();
  const views = useMemo(() => mergeShares(shares, snapshot, now), [shares, snapshot, now]);
  const attempts = useRef(new Map<string, number>());
  const inflight = useRef(new Set<string>());
  const warned = useRef(new Set<string>());

  useEffect(() => {
    for (const update of terminalUpdates(shares, views)) actions.save("shares", update);
  }, [shares, views, actions]);

  const markRevoked = useCallback(
    (id: string) => {
      const revokedAt = new Date().toISOString();
      cache.setData<OwnerShare[]>(QUERY_KEYS.shares, (list) =>
        list.map((share) => (share.id === id && !share.revokedAt ? { ...share, revokedAt } : share))
      );
    },
    [cache]
  );
  const markMissing = useCallback(
    (id: string) => cache.setData<OwnerShare[]>(QUERY_KEYS.shares, (list) => list.filter((share) => share.id !== id)),
    [cache]
  );

  const pending = pendingRevokes(views).join(",");

  useEffect(() => {
    if (!pending) return;
    for (const id of pending.split(",")) {
      const last = attempts.current.get(id) ?? 0;
      if (inflight.current.has(id) || Date.now() - last < REVOKE_RETRY_MS) continue;
      inflight.current.add(id);
      attempts.current.set(id, Date.now());
      revokeShareLink(id)
        .then(() => markRevoked(id))
        .catch((cause: unknown) => {
          if (cause instanceof ShareRequestError && cause.code === "not_found") return markMissing(id);
          if (!warned.current.has(id)) {
            warned.current.add(id);
            toast.error("A revoked link is still active", {
              description: "Vault couldn't reach the server to revoke it. It will keep retrying.",
            });
          }
        })
        .finally(() => {
          inflight.current.delete(id);
        });
    }
  }, [pending, markRevoked, markMissing, snapshot]);

  const revoke = useCallback(
    async (view: ShareView) => {
      attempts.current.set(view.share.id, Date.now());
      try {
        await actions.revokeShare(view.share.id);
        markRevoked(view.share.id);
      } catch (cause) {
        if (!(cause instanceof ShareRequestError && cause.code === "not_found")) throw cause;
        markMissing(view.share.id);
      }
    },
    [actions, markRevoked, markMissing]
  );

  return { views, now, serverState: state, serverError: error, refresh, revoke };
}
