import Link from "next/link";
import { ArrowLeft, Check, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import androidRelease from "@/lib/android-release.json";
import type { SettingsSectionMeta } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { AppUpdate } from "@/components/settings/app-update";
import { DataSettings } from "@/components/settings/data-settings";
import { OfflineSettings } from "@/components/settings/offline-settings";
import { ProfileDetails } from "@/components/settings/profile-details";
import { ReminderSettings } from "@/components/settings/reminder-settings";
import { SettingRow } from "@/components/settings/setting-row";
import { SecuritySettings } from "@/components/settings/security-settings";
import { SettingsGroup } from "@/components/settings/settings-group";
import { ThemePicker } from "@/components/settings/theme-picker";
import { VaultPreferences } from "@/components/settings/vault-preferences";

const mono = "font-mono text-sm text-muted-foreground tabular-nums";

const credits = [
  { name: "Next.js", role: "Framework" },
  { name: "Supabase", role: "Database & auth" },
  { name: "shadcn/ui", role: "Components" },
  { name: "Lucide", role: "Icons" },
  { name: "Geist", role: "Typeface" },
  { name: "hash-wasm", role: "Argon2id" },
];

function renderContent(id: string) {
  switch (id) {
    case "profile":
      return <ProfileDetails />;
    case "security":
      return <SecuritySettings />;
    case "vault":
      return <VaultPreferences />;
    case "reminders":
      return <ReminderSettings />;
    case "appearance":
      return (
        <SettingsGroup title="Theme" description="Choose a look, or follow your device setting.">
          <ThemePicker />
        </SettingsGroup>
      );
    case "data":
      return <DataSettings />;
    case "offline":
      return <OfflineSettings />;
    case "about":
      return (
        <>
          <AppUpdate />
          <SettingsGroup title="Android app" description="Install the latest Android build on your phone.">
            <SettingRow
              label="Latest version"
              description={`Updated ${new Date(androidRelease.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span className={mono}>{`${androidRelease.version} (${androidRelease.build})`}</span>
                <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium text-success">
                  <Check className="size-3.5" aria-hidden />
                  Latest
                </span>
              </span>
            </SettingRow>
            <SettingRow label="Download APK" description={`rom-vault.apk · ${(androidRelease.sizeBytes / 1048576).toFixed(1)} MB`}>
              <Button asChild size="sm" variant="outline">
                <a href="/downloads/rom-vault.apk" download="rom-vault.apk">
                  <Download className="size-4" aria-hidden />
                  Download
                </a>
              </Button>
            </SettingRow>
          </SettingsGroup>
          <SettingsGroup title="Vault" description="Your personal digital vault, encrypted on your devices.">
            <details className="group px-4 md:px-5">
              <summary className="flex min-h-12 cursor-pointer items-center text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Technical details
              </summary>
              <SettingRow label="Encryption" description="Argon2id key derivation, AES-256-GCM for every item and file.">
                <span className={mono}>v1</span>
              </SettingRow>
            <p className="pt-2 text-xs font-medium text-muted-foreground">Built with</p>
            <ul className="flex flex-wrap gap-1.5 py-4">
              {credits.map((credit) => (
                <li key={credit.name} className="rounded-md border bg-subtle px-2 py-1 text-xs">
                  <span className="font-medium">{credit.name}</span>{" "}
                  <span className="text-muted-foreground">· {credit.role}</span>
                </li>
              ))}
            </ul>
            </details>
          </SettingsGroup>
        </>
      );
    default:
      return null;
  }
}

type SettingsDetailProps = {
  section: SettingsSectionMeta;
  className?: string;
};

export function SettingsDetail({ section, className }: SettingsDetailProps) {
  const Icon = section.icon;

  return (
    <div className={cn("space-y-3 md:space-y-4", className)}>
      <header className="flex items-start gap-2 lg:items-center lg:gap-3.5">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="-mt-2 -ml-2.5 size-11 shrink-0 text-muted-foreground hover:text-foreground lg:hidden"
        >
          <Link href="/settings" replace aria-label="Back to settings">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        </Button>
        <span
          className={cn("hidden size-10 shrink-0 items-center justify-center rounded-xl bg-current/10 lg:flex", section.tint)}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold tracking-tight md:text-lg">{section.label}</h2>
          <p className="truncate text-sm text-muted-foreground">{section.description}</p>
        </div>
      </header>
      {renderContent(section.id)}
    </div>
  );
}
