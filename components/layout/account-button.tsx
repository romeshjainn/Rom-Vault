"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Loader2, Lock, LogOut, Moon, Settings, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { initialsOf } from "@/lib/format";
import { useVault, useVaultSync } from "@/lib/vault-store";
import { useVaultSession } from "@/lib/vault/session-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import { useSignOut } from "@/components/auth/use-sign-out";
import { SessionWatchdog } from "@/components/auth/session-watchdog";

export function AccountButton() {
  const { profile } = useVault();
  const { lock } = useVaultSession();
  const { engine } = useVaultSync();
  const { resolvedTheme, setTheme } = useTheme();
  const signOut = useSignOut(engine);
  const [signingOut, startSignOut] = useTransition();
  const name = profile.name.trim();
  const title = name || "Your vault";
  const initials = initialsOf(name) || "V";

  function handleSignOut() {
    startSignOut(signOut);
  }

  return (
    <>
      <SessionWatchdog engine={engine} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-11 gap-2.5 rounded-full p-1 md:h-auto lg:rounded-lg lg:pr-3" aria-label={`Account menu for ${title}`}>
            <ProfileAvatar
              avatar={profile.avatar}
              fallback={initials}
              className="size-8 ring-1 ring-border ring-offset-1 ring-offset-background"
              fallbackClassName="bg-primary/10 text-xs font-medium text-primary"
            />
            <span className="hidden min-w-0 flex-col items-start text-left leading-tight lg:flex">
              <span className="max-w-40 truncate text-sm font-medium">{title}</span>
              <span className="max-w-40 truncate text-xs font-normal text-muted-foreground">Personal vault</span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-64 p-1.5">
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5">
            <span className="truncate text-sm font-medium">{title}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">Personal vault</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="min-h-11 gap-3 px-2 md:min-h-9">
            <Link href="/settings">
              <Settings className="size-4" aria-hidden />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11 gap-3 px-2 md:min-h-9"
            onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          >
            <Sun className="size-4 dark:hidden" aria-hidden />
            <Moon className="hidden size-4 dark:block" aria-hidden />
            <span className="dark:hidden">Dark theme</span>
            <span className="hidden dark:inline">Light theme</span>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 gap-3 px-2 md:min-h-9" onSelect={() => lock()}>
            <Lock className="size-4" aria-hidden />
            Lock vault
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="min-h-11 gap-3 px-2 md:min-h-9"
            disabled={signingOut}
            onSelect={(event) => {
              event.preventDefault();
              handleSignOut();
            }}
          >
            {signingOut ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
            {signingOut ? "Signing out…" : "Sign out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
