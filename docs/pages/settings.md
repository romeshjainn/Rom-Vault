# Settings — `/settings`, `/settings/[section]`

**Purpose:** Account, security, preferences, data.
**Source:** `app/(app)/settings/*`, `components/settings/*` **[V/I]**. On `lg+`, `/settings` shows the first section (Profile) beside a list; on mobile it is a list that opens sections.

## Sections **[V: `settings-sections.ts`]**
| Group | Section | Contents (names) |
|---|---|---|
| Account | profile | personal details, contact rows |
| Account | security | master password change, recovery key regenerate, auto-lock, devices, sessions, security activity, delete account |
| Preferences | vault ("Privacy") | hide sensitive details (`maskByDefault`) |
| Preferences | reminders | credit-card payment reminders (days, hour) |
| Preferences | appearance | light / dark / system |
| Data | data | encrypted backup export/restore, failures, progress, sample data, erase data, storage |
| Data | offline | use on this device without connection |
| Data | about | version, OTA update, credits |

## Strengths
Real, wired security controls; encrypted `.vaultbackup`; device & session management; wipe device data.

## Problems
- "Sample data" button and "Erase data" sit near real-data controls.
- No backup recency indicator **[V: none]**.
- Preferences pages are separate small sections; "Privacy" label ≠ id `vault`.

## Missing
Biometric unlock; clipboard-clear duration setting (fixed at 30 s); export of a plain CSV (intentional?).

## Recommendations
Add last-backup row and warning; confirm-with-typing for erase; hide sample-data when vault has data.

## Visual
Reuse `settings-group`/`setting-row` consistently; danger zone separated.

## Mobile
List→detail pattern with overlay (`settings-overlay`) suits mobile.

## Priority / complexity
P1 · S (backup recency), P2 · S.
