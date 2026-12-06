"use client";

import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { useVault } from "@/lib/vault-store";
import { Button } from "@/components/ui/button";

export function PrivacyToggle() {
  const { preferences, actions } = useVault();
  const masked = preferences.maskByDefault;

  const toggle = () => {
    actions.setPreference("maskByDefault", !masked);
    toast(masked ? "Sensitive values shown" : "Sensitive values hidden");
  };

  return (
    <Button
      variant="ghost"
      aria-pressed={masked}
      aria-label="Mask sensitive values"
      title={masked ? "Privacy on" : "Privacy off"}
      onClick={toggle}
      className="size-11 text-muted-foreground hover:text-foreground aria-pressed:text-primary md:size-10"
    >
      {masked ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
    </Button>
  );
}
