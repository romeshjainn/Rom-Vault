"use client";

import { useCallback, useState } from "react";
import { Laptop, Monitor, RotateCw, Smartphone, Tablet, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatRelative } from "@/lib/format";
import { deviceKind, type DeviceKind } from "@/lib/sharing/device";
import { sessionIdFromAccessToken } from "@/lib/auth/session-check";
import { createClient } from "@/lib/supabase/client";
import { getOfflineEnabled } from "@/lib/sync/offline-flag";
import { QUERY_KEYS, STALE_MS } from "@/lib/query/keys";
import { useQuery, useQueryCache } from "@/lib/query/use-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import {
  deviceIdFor,
  deviceLabel,
  listDevices,
  registerDevice,
  removeDevice,
  setDeviceTrusted,
  type DeviceRow,
} from "@/components/account/device-registry";
import { recordDeviceRemoved } from "@/components/account/sessions-api";

async function currentSessionId(supabase: ReturnType<typeof createClient>) {
  try {
    const { data } = await supabase.auth.getSession();
    return sessionIdFromAccessToken(data.session?.access_token);
  } catch {
    return null;
  }
}

const ICONS: Record<DeviceKind, typeof Laptop> = { phone: Smartphone, tablet: Tablet, desktop: Laptop, unknown: Monitor };

type DevicesListProps = { userId: string };

export function DevicesList({ userId }: DevicesListProps) {
  const [deviceId, setDeviceId] = useState(() => deviceIdFor(userId));
  const [removing, setRemoving] = useState<DeviceRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const cache = useQueryCache();

  const load = useCallback(async () => {
    const supabase = createClient();
    const sessionId = await currentSessionId(supabase);
    await registerDevice(supabase, { id: deviceId, userId, label: deviceLabel(), offlineEnabled: getOfflineEnabled(), sessionId }).then(
      (id) => id !== deviceId && setDeviceId(id),
      () => undefined,
    );
    return listDevices(supabase);
  }, [deviceId, userId]);

  const { data: devices, error, fetching, refresh } = useQuery({ key: QUERY_KEYS.devices, load, staleMs: STALE_MS.devices });

  function updateDevices(update: (devices: DeviceRow[]) => DeviceRow[]) {
    cache.setData<DeviceRow[]>(QUERY_KEYS.devices, update);
  }

  function setTrusted(id: string, trusted: boolean) {
    updateDevices((list) => list.map((item) => (item.id === id ? { ...item, trusted } : item)));
  }

  async function toggleTrust(device: DeviceRow, trusted: boolean) {
    setBusyId(device.id);
    setTrusted(device.id, trusted);
    try {
      await setDeviceTrusted(createClient(), device.id, trusted);
      toast.success(trusted ? "This device is trusted" : "This device is no longer trusted");
    } catch {
      setTrusted(device.id, device.trusted);
      toast.error("Couldn't update this device", { description: "Check your connection and try again." });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmRemove() {
    const device = removing;
    setRemoving(null);
    if (!device) return;
    setBusyId(device.id);
    updateDevices((list) => list.filter((item) => item.id !== device.id));
    try {
      const supabase = createClient();
      await removeDevice(supabase, device.id);
      await recordDeviceRemoved(supabase, device.label).catch(() => undefined);
      cache.invalidate(QUERY_KEYS.securityOverview);
      toast.success(`Removed ${device.label}`);
    } catch {
      updateDevices((list) =>
        list.some((item) => item.id === device.id)
          ? list
          : [...list, device].sort((a, b) => Date.parse(b.last_seen_at) - Date.parse(a.last_seen_at)),
      );
      toast.error(`Couldn't remove ${device.label}`, { description: "Check your connection and try again." });
    } finally {
      setBusyId(null);
    }
  }

  if (!devices && (fetching || !error)) {
    return (
      <div aria-busy="true" aria-label="Loading devices">
        {[0, 1].map((row) => (
          <div key={row} className="flex min-h-16 items-center gap-3.5 px-4 py-3 md:px-5">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!devices) {
    return (
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-5" role="alert">
        <p className="text-sm text-muted-foreground">Devices couldn&apos;t be loaded. Check your connection.</p>
        <Button
          variant="outline"
          className="h-11 gap-1.5 md:h-8"
          onClick={() => void refresh()}
        >
          <RotateCw aria-hidden />
          Retry
        </Button>
      </div>
    );
  }

  if (devices.length === 0) {
    return <p className="px-4 py-4 text-sm text-muted-foreground md:px-5">No devices are registered yet.</p>;
  }

  return (
    <>
      <ul className="divide-y" aria-label="Devices">
        {devices.map((device) => {
          const Icon = ICONS[deviceKind(device.label)];
          const current = device.id === deviceId;
          const revoked = Boolean(device.revoked_at);
          const busy = busyId === device.id;
          return (
            <li key={device.id} className="flex min-h-16 flex-wrap items-center gap-x-3.5 gap-y-2 px-4 py-3 md:px-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="truncate text-sm font-medium">{device.label}</p>
                  {current && (
                    <Badge variant="outline" className="shrink-0 border-success/25 bg-success/10 text-success">
                      This device
                    </Badge>
                  )}
                  {device.trusted && !revoked && (
                    <Badge variant="outline" className="shrink-0">
                      Trusted
                    </Badge>
                  )}
                  {revoked && (
                    <Badge variant="outline" className="shrink-0 border-warning/25 bg-warning/10 text-warning">
                      Signed out
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {current ? "Active now" : `Last active ${formatRelative(device.last_seen_at)}`}
                  {device.offline_enabled && !revoked && " · Offline on"}
                </p>
              </div>
              {current ? (
                <label className="flex min-h-11 shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  Trust this device
                  <Switch
                    aria-label="Trust this device"
                    checked={device.trusted}
                    disabled={busy || revoked}
                    onCheckedChange={(checked) => void toggleTrust(device, checked)}
                  />
                </label>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground md:size-8"
                  aria-label={`Remove ${device.label}`}
                  title="Remove from list"
                  disabled={busy}
                  onClick={() => setRemoving(device)}
                >
                  <Trash2 aria-hidden />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="px-4 py-3 text-xs/5 text-muted-foreground md:px-5">
        This switch only marks a device as yours in this list. It never keeps a device signed in after its session is signed out, the
        master password changes or your vault locks, and trust resets every time you sign in again.
      </p>
      <ConfirmDeleteDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.label ?? "this device"}?`}
        description="It's removed from this list. If it's still signed in, sign out its session above to stop it using your account."
        confirmLabel="Remove"
        onConfirm={() => void confirmRemove()}
      />
    </>
  );
}
