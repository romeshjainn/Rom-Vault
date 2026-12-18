> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Dashboard Recommendation

> **Drift notice (2026-12-06, late in the audit):** the working tree now contains *uncommitted* dashboard changes made outside this audit: `dashboard-view.tsx` modified, `home-kpis.tsx` deleted, and new `bill-alerts`, `expiring-card`, `module-grid`, `quick-actions`, `vault-overview` components; `getExpiringItems` is now imported by `dashboard-view.tsx`. This document describes the **committed (HEAD) dashboard**. Findings about the missing expiry list, KPI tiles and `CategoryList` reflect HEAD and may already be addressed in the working tree. Re-audit after that work lands.

**Choose A (Attention first), implemented incrementally on top of today's components.**

Why: the app's differentiator is dated obligations (card bills, insurance, PUC, documents, birthdays). The current dashboard already has bills and due dates; the one missing piece (expiry list) is already computed. A reuses existing `BillList`, `DueRemindersCard`, `RecentList` and adds one feed source.

## Hierarchy
| Zone | Content | Status |
|---|---|---|
| Top | Needs-attention list: overdue + ≤7d bills, expiries inside each item's window (`reminderDays` or `EXPIRY_WINDOW_DAYS`) | bills exist; expiries **new UI, existing data** |
| Prominent | Same list. Only red/amber items get color | — |
| Compact tile row | Net position (maskable amount), Security score + top tip, Vault health (backup/sync, only when action needed) | score exists; net derivable; health needs `lastBackupAt` |
| Quick actions | Add password, Add document, Mark bill paid (hidden when none) — 3 max; the rest stay in Quick Add | mostly exists in `quick-add-menu` |
| Below fold | Recent items; credit utilization (if cards) | exists |
| Secondary (settings/other pages) | Password-health detail, storage, shares list, per-module counts | exist elsewhere |
| Remove | Duplicate CategoryList on desktop (sidebar already has it). Keep it only in the empty state | — |
| Never | Total-record hero number, fake alerts, trend charts without data | — |

## Implementation order
1. Render `getExpiringItems(state)` as a card beside Bills (S).
2. Replace Balance % with maskable net amount using `useShowAmounts` (S).
3. Add `lastBackupAt` preference + Vault health tile (S–M).
4. Merge into a single feed (M), optional.

## Acceptance
- Empty vault: unchanged empty state.
- No dated items: "All clear" and nothing else alarming.
- Amounts masked when privacy toggle is on.
- 375px: single column, ≥44px targets (project rule).
