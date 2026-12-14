"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, Globe, Mail, MapPin, Phone, Smartphone, UserRound } from "lucide-react";
import { toast } from "sonner";
import type { Profile } from "@/lib/types";
import { useVault } from "@/lib/vault-store";
import { contactValue } from "@/lib/selectors";
import { formatDate, initialsOf, todayIso } from "@/lib/format";
import { MAX_AGE_YEARS, isIsoDate, validateDateOfBirth, validateLength } from "@/lib/validation";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import { accountReference, useAccount, type AccountState } from "@/components/account/use-account";
import { ProfileContactRow } from "@/components/settings/profile-contact-row";
import { ProfileFieldRow } from "@/components/settings/profile-field-row";
import { ProfilePictureRow } from "@/components/settings/profile-picture-row";
import { SettingRow } from "@/components/settings/setting-row";
import { SettingsGroup } from "@/components/settings/settings-group";

const NAME_MAX = 120;
const PLACE_MAX = 80;

function AccountFacts({ state }: { state: AccountState }) {
  if (state.status === "loading") {
    return (
      <>
        <div>
          <dt className="text-xs text-muted-foreground">Member since</dt>
          <dd className="mt-1">
            <Skeleton className="h-4 w-20" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Account ID</dt>
          <dd className="mt-1">
            <Skeleton className="h-4 w-24" />
          </dd>
        </div>
      </>
    );
  }
  const account = state.status === "ready" ? state.account : null;
  return (
    <>
      <div>
        <dt className="text-xs text-muted-foreground">Member since</dt>
        <dd className="mt-0.5 font-medium">{account ? formatDate(account.createdAt) : "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Account ID</dt>
        <dd className="mt-0.5 font-mono font-medium tabular-nums">{account ? accountReference(account.id) : "—"}</dd>
      </div>
    </>
  );
}

export function ProfileDetails() {
  const vault = useVault();
  const { profile, contacts, actions } = vault;
  const accountState = useAccount();
  const emails = contacts.filter((contact) => contact.kind === "email");
  const phones = contacts.filter((contact) => contact.kind === "phone");
  const displayName = profile.name.trim();
  const subtitle = contactValue(vault, profile.emailId) || "Personal vault";

  function save(patch: Partial<Profile>) {
    actions.updateProfile(patch);
    toast.success("Profile saved", { description: "Encrypted and synced to your devices." });
  }

  return (
    <>
      <section
        aria-label="Profile overview"
        className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-card sm:flex-row sm:items-center sm:gap-6 md:p-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4">
          <ProfileAvatar
            avatar={profile.avatar}
            fallback={displayName ? initialsOf(displayName) : <UserRound className="size-6" aria-hidden />}
            className="size-14 ring-1 ring-border ring-offset-2 ring-offset-card"
            fallbackClassName="bg-primary/10 text-base font-medium text-primary"
          />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold tracking-tight">{displayName || "Add your name"}</p>
            <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <dl className="grid shrink-0 grid-cols-2 gap-4 border-t pt-4 text-sm sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <AccountFacts state={accountState} />
        </dl>
      </section>

      <SettingsGroup title="Personal details" description="Encrypted in your vault. Used to pre-fill forms and match your documents.">
        <ProfilePictureRow />
        <ProfileFieldRow
          label="Full name"
          value={profile.name}
          icon={<UserRound />}
          autoComplete="name"
          maxLength={NAME_MAX}
          validate={(name) => validateLength(name, NAME_MAX, { label: "your name" })}
          onSave={(name) => save({ name })}
        />
        <ProfileFieldRow
          label="Date of birth"
          value={profile.dateOfBirth}
          icon={<CalendarDays />}
          type="date"
          mono
          optional
          autoComplete="bday"
          max={todayIso()}
          hint={`Can't be in the future or more than ${MAX_AGE_YEARS} years ago.`}
          validate={(dateOfBirth) => validateDateOfBirth(dateOfBirth)}
          display={(dateOfBirth) => (isIsoDate(dateOfBirth) ? formatDate(dateOfBirth) : dateOfBirth)}
          onSave={(dateOfBirth) => save({ dateOfBirth })}
        />
      </SettingsGroup>

      <SettingsGroup title="Contact" description="Pick from the emails and numbers saved in your vault.">
        {emails.length > 0 ? (
          <ProfileContactRow
            label="Email"
            icon={<Mail />}
            contacts={emails}
            value={profile.emailId || undefined}
            onValueChange={(emailId) => emailId && save({ emailId })}
          />
        ) : (
          <SettingRow label="Email" description="No emails saved in your vault yet." />
        )}
        {phones.length > 0 ? (
          <>
            <ProfileContactRow
              label="Mobile"
              icon={<Smartphone />}
              contacts={phones}
              value={profile.phoneId || undefined}
              onValueChange={(phoneId) =>
                phoneId && save({ phoneId, altPhoneId: profile.altPhoneId === phoneId ? undefined : profile.altPhoneId })
              }
            />
            <ProfileContactRow
              label="Alternate phone"
              icon={<Phone />}
              contacts={phones.filter((phone) => phone.id !== profile.phoneId)}
              value={profile.altPhoneId}
              optional
              onValueChange={(altPhoneId) => save({ altPhoneId })}
            />
          </>
        ) : (
          <SettingRow label="Mobile" description="No numbers saved in your vault yet." />
        )}
        <Link
          href="/emails-mobile"
          className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm font-medium text-primary outline-none transition-colors duration-150 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:px-5"
        >
          Manage in Emails &amp; Mobile
          <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </SettingsGroup>

      <SettingsGroup title="Address">
        <ProfileFieldRow
          label="City"
          value={profile.city}
          icon={<MapPin />}
          optional
          autoComplete="address-level2"
          maxLength={PLACE_MAX}
          validate={(city) => validateLength(city, PLACE_MAX, { label: "the city" })}
          onSave={(city) => save({ city })}
        />
        <ProfileFieldRow
          label="Country"
          value={profile.country}
          icon={<Globe />}
          optional
          autoComplete="country-name"
          maxLength={PLACE_MAX}
          validate={(country) => validateLength(country, PLACE_MAX, { label: "the country" })}
          onSave={(country) => save({ country })}
        />
      </SettingsGroup>
    </>
  );
}
