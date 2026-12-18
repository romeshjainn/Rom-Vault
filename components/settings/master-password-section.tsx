"use client";

import { useState } from "react";
import { KeyRound, LockKeyhole, RotateCcwKey, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { AUTO_LOCK_MINUTE_OPTIONS, HIDE_GRACE_SECOND_OPTIONS } from "@/lib/vault/preferences";
import { useVaultSession } from "@/lib/vault/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { ChangeMasterPasswordDialog } from "@/components/settings/change-master-password-dialog";
import { RegenerateRecoveryKeyDialog } from "@/components/settings/regenerate-recovery-key-dialog";
import { BiometricSetting } from "@/components/settings/biometric-setting";
import { SettingRow } from "@/components/settings/setting-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { graceLabel, minutesLabel } from "@/components/settings/settings-format";

type Overlay = "master" | "recovery" | "stay-unlocked";

const triggerClass = "h-11! w-36 bg-card shadow-card md:h-9! dark:bg-card";

export function MasterPasswordSection() {
  const session = useVaultSession();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const close = (open: boolean) => !open && setOverlay(null);
  const unlocked = session.status === "unlocked";
  const canStayUnlocked = session.autoLockMinutes === 0 && !session.lockOnHide;
  const offlineKeys = session.keyringSource === "cache";

  function changeAutoLock(value: string) {
    const minutes = Number(value);
    const askToStay = minutes === 0 && session.autoLockMinutes !== 0 && !session.lockOnHide && unlocked;
    session.setAutoLockMinutes(minutes);
    if (askToStay) setOverlay("stay-unlocked");
  }

  return (
    <>
      <SettingsGroup title="Master password" description="Signs you in and unlocks your vault. It never leaves this device and Vault can't reset it.">
        <div className="flex items-center gap-3 px-4 py-4 md:px-5">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl bg-current/10",
              unlocked ? "text-success" : "text-muted-foreground",
            )}
          >
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{unlocked ? "Vault is unlocked on this device" : "Vault is locked"}</p>
            <p className="mt-0.5 text-xs/5 text-muted-foreground">
              {offlineKeys
                ? "Unlocked with keys saved for offline use. Changing your keys needs a connection."
                : "Everything is encrypted on this device before it's synced."}
            </p>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0",
              session.hasRecoveryKey ? "border-success/25 bg-success/10 text-success" : "border-warning/25 bg-warning/10 text-warning",
            )}
          >
            {session.hasRecoveryKey ? "Recovery key set" : "No recovery key"}
          </Badge>
        </div>
        <SettingRow
          label="Change master password"
          description="You'll need your current master password. This device then locks and every other one is signed out."
        >
          <Button variant="outline" className="h-11 gap-1.5 md:h-8" disabled={!unlocked} onClick={() => setOverlay("master")}>
            <KeyRound aria-hidden />
            Change
          </Button>
        </SettingRow>
        <SettingRow
          label="Recovery key"
          description={
            session.hasRecoveryKey
              ? "Lost your saved key? Create a new one. The old key stops working."
              : "Create a recovery key so you can reset a forgotten master password."
          }
        >
          <Button variant="outline" className="h-11 gap-1.5 md:h-8" disabled={!unlocked} onClick={() => setOverlay("recovery")}>
            <RotateCcwKey aria-hidden />
            {session.hasRecoveryKey ? "Create new key" : "Create key"}
          </Button>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Auto-lock" description="These settings apply only to this device.">
        <SettingRow label="Lock after inactivity" description="Lock Vault when there's no activity for this long.">
          <Select value={String(session.autoLockMinutes)} onValueChange={changeAutoLock}>
            <SelectTrigger aria-label="Lock after inactivity" className={triggerClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {AUTO_LOCK_MINUTE_OPTIONS.map((minutes) => (
                <SelectItem key={minutes} value={String(minutes)} className="min-h-9">
                  {minutesLabel(minutes)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="Lock when hidden" description="Lock when you switch tabs, minimise the window or lock your phone.">
          <Switch aria-label="Lock when hidden" checked={session.lockOnHide} onCheckedChange={session.setLockOnHide} />
        </SettingRow>
        {session.lockOnHide && (
          <SettingRow label="When hidden, lock" description="A short delay lets you switch apps to copy a code.">
            <Select value={String(session.hideGraceSeconds)} onValueChange={(value) => session.setHideGraceSeconds(Number(value))}>
              <SelectTrigger aria-label="Lock delay when hidden" className={cn(triggerClass, "w-44")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {HIDE_GRACE_SECOND_OPTIONS.map((seconds) => (
                  <SelectItem key={seconds} value={String(seconds)} className="min-h-9">
                    {graceLabel(seconds)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        )}
        <SettingRow
          label="Stay unlocked on this device"
          description={
            canStayUnlocked
              ? "Skips your master password after a reload or restart. Anyone using this device can open your vault."
              : "Also sets inactivity to Never and turns off Lock when hidden."
          }
        >
          <Switch
            aria-label="Stay unlocked on this device"
            checked={session.stayUnlocked}
            disabled={!unlocked}
            onCheckedChange={(next) => (next ? setOverlay("stay-unlocked") : session.setStayUnlocked(false))}
          />
        </SettingRow>
        <BiometricSetting />
        <SettingRow label="Lock now" description="Lock Vault now in every open tab.">
          <Button variant="outline" className="h-11 gap-1.5 md:h-8" disabled={!unlocked} onClick={session.lock}>
            <LockKeyhole aria-hidden />
            Lock now
          </Button>
        </SettingRow>
      </SettingsGroup>

      <ConfirmDeleteDialog
        open={overlay === "stay-unlocked"}
        onOpenChange={close}
        title="Stay unlocked after a restart?"
        description="Vault will open without your master password, even after you close and reopen it. Anyone using this device can see everything."
        confirmLabel="Stay unlocked"
        cancelLabel="Ask for my password"
        tone="default"
        onConfirm={() => {
          session.setStayUnlocked(true);
          setOverlay(null);
        }}
      />
      <ChangeMasterPasswordDialog open={overlay === "master"} onOpenChange={close} />
      <RegenerateRecoveryKeyDialog open={overlay === "recovery"} onOpenChange={close} />
    </>
  );
}
