# Bills & Dates — `/notes/dates`

**Purpose:** Reminders for bills, birthdays and recurring dates with optional notifications.
**Source:** `important-dates-view.tsx` (278 lines), `lib/important-dates.ts`, `lib/reminders/*` **[V/I]**.

## Current functionality
- `Reminder`: title, date, optional time, birthday, note, files, urls, `notify`, `bill {amount}`, `repeat {monthly|yearly, day}`, `alertDays[]`, `completedAt` **[V]**.
- Sections (`reminder-section`), rows, detail, form with attachments, notification notice/permission, `use-now` ticker **[I]**.
- Native local notifications on Android (`lib/reminders/native.ts`, `plan.ts`, `diff.ts`) **[V]**.
- `?new=bill` pre-selects bill type; `?new=1` for date **[V nav.ts]**.

## Strengths
Repeat rules, per-reminder alert offsets, attachments (e.g., the bill PDF).

## Problems
- Card statement bills are in `/credit-cards`; here only manual bills → two bill lists.
- No `links` to the card/document/vehicle the date belongs to.
- Insurance/PUC/document expiry dates are **not** reminders and don't appear here.

## Missing
Link to entity; auto-generated entries from expiry; snooze; calendar month view.

## Recommendations
Add `links` to Reminder; read-only "Upcoming expiries" section sourced from `getExpiringItems`; unify bill sources in one "Bills" filter.

## Visual
Use `cat-bill` tint consistently; overdue = destructive, soon = warning (tokens exist).

## Mobile
Sticky add button via bottom bar already; ensure date picker is a drawer **[I]**.

## Priority / complexity
P1 (expiry section, S) · P2 (links, M; needs schema/sync change).
