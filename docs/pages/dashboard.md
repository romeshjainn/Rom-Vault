# Dashboard — `/`

> **Drift notice (2026-12-06, late in the audit):** the working tree now contains *uncommitted* dashboard changes made outside this audit: `dashboard-view.tsx` modified, `home-kpis.tsx` deleted, and new `bill-alerts`, `expiring-card`, `module-grid`, `quick-actions`, `vault-overview` components; `getExpiringItems` is now imported by `dashboard-view.tsx`. This document describes the **committed (HEAD) dashboard**. Findings about the missing expiry list, KPI tiles and `CategoryList` reflect HEAD and may already be addressed in the working tree. Re-audit after that work lands.

**Purpose:** Daily glance: what's due, how safe, how much.
**Verified:** source only (`dashboard-view.tsx`); full detail in `archive/dashboard/DASHBOARD_AUDIT.md` (archived, outdated).

## Current functionality **[V]**
KPI tiles (Bills due, Security score, Balance %), card BillList with mark-paid/add-bill, DueRemindersCard (7-day window, 3 rows), RecentList (6), CategoryList, reminder permission prompt, empty state.

## Components
`HomeKpis`, `BillList`, `ReminderPrompt`, `DueRemindersCard`, `RecentList`, `CategoryList`, `QuickAddMenu`, `EmptyState`.

## Data
`useVault`, `useItemMeta`, `useVaultSession`; `getOpenBills`, `upcomingReminders`, `getMoneySummary`, `securityScore`, `getRecentItems`, `getCounts`.

## Interactions
Tile → anchor or settings; mark bill paid; open recent item; add item.

## Strengths
Real derived data; actionable; honest empties.

## Problems
No expiry list; opaque Balance %; no backup/sync status; dead anchor `#home-bills` when no cards; CategoryList duplicates nav.

## Recommendations (specific)
Add expiring-soon card; show maskable net amount; add vault-health tile; drop CategoryList on desktop except empty state.

## Visual
Make the single most urgent item the visual anchor (destructive tone only when overdue). Keep tiles equal height, number in Geist Mono.

## Mobile
Single column already; ensure tiles wrap 2×2 or horizontal snap at 375px **[I]**.

## Priority / complexity
P1 · S–M.
