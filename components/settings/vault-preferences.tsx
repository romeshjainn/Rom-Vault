"use client";

import { useVault } from "@/lib/vault-store";
import { Switch } from "@/components/ui/switch";
import { SettingRow } from "@/components/settings/setting-row";
import { SettingsGroup } from "@/components/settings/settings-group";

export function VaultPreferences() {
  const { preferences, actions } = useVault();

  return (
    <>
      <SettingsGroup title="Privacy">
        <SettingRow label="Privacy mode" description="Mask card numbers, passwords and account numbers, and hide money amounts, by default. Same as the eye toggle in the top bar.">
          <Switch
            aria-label="Privacy mode"
            checked={preferences.maskByDefault}
            onCheckedChange={(checked) => actions.setPreference("maskByDefault", checked)}
          />
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
