> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Dashboard Audit — `/`

> **Drift notice (2026-12-06, late in the audit):** the working tree now contains *uncommitted* dashboard changes made outside this audit: `dashboard-view.tsx` modified, `home-kpis.tsx` deleted, and new `bill-alerts`, `expiring-card`, `module-grid`, `quick-actions`, `vault-overview` components; `getExpiringItems` is now imported by `dashboard-view.tsx`. This document describes the **committed (HEAD) dashboard**. Findings about the missing expiry list, KPI tiles and `CategoryList` reflect HEAD and may already be addressed in the working tree. Re-audit after that work lands.

Source: `app/(app)/(dashboard)/page.tsx` → `components/dashboard/dashboard-view.tsx` **[V]**. Not viewed in a browser (auth-gated).

## What it renders today
1. **Empty state** when `totalItems(state) === 0`: icon, "Nothing stored yet", Add item menu, plus `CategoryList`.
2. **`HomeKpis`** — 3 tiles:
   - *Bills due*: credit-card open bills + reminders flagged `bill` due within 7 days; note = "N overdue / N due soon / None urgent / All clear".
   - *Security score*: `securityScore()` 0–100 (weak/reused 60 pts, old 10, no recovery key 15, no auto-lock 10, stay-unlocked 5). Links to the first tip.
   - *Balance*: `balancePercent(money)` — percent remaining "after dues"; "–" when no balances.
3. **`BillList`** (card bills, limit 4, mark-paid, add-bill, reminder prompt) — only if the user has credit cards.
4. **`DueRemindersCard`** — reminders overdue/due in 7 days, max 3.
5. **`RecentList`** — 6 most recently added/updated/opened items.
6. **`CategoryList`** — counts per module (right rail on `lg+`).
7. Layout: single column mobile; `lg` two columns (main + 20–22rem rail).

## Good
- Every number is derived from real data; nothing fabricated.
- Actionable (mark paid, deep-links to the problem).
- Honest empties ("–", "All clear").

## Problems
| Issue | Evidence |
|---|---|
| Expiring documents / vehicle papers / card expiries absent | `getExpiringItems` unused **[V]** |
| "Balance %" is opaque (a percentage of what?) and hides actual money; amounts have a show/hide toggle (`useShowAmounts`) but the KPI shows % only | `dashboard-view.tsx` |
| No backup / sync / offline status | Data exists in `lib/backup`, `lib/sync` |
| Password health detail (how many weak/reused) only via score tips | `security-score.ts` |
| No quick actions on dashboard except empty-state Add | Quick Add lives in top bar/tab bar |
| Category list duplicates sidebar navigation | `nav.ts` |
| Bills KPI links to `#home-bills`, an anchor that doesn't exist if user has no credit cards and no reminders | conditional render |
| Not-yet-verified: visual hierarchy, skeleton (`loading.tsx` exists) | needs browser |
