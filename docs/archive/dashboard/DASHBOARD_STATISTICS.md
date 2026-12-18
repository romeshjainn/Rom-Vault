> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Dashboard Statistics — what is worth showing

Classification: **EXISTS** (shown now) · **DERIVABLE** (data+code exist, not shown) · **FUTURE** (needs new data/feature). Nothing here is invented: each cites its source.

## Recommend
| Statistic | Status | Source | Verdict |
|---|---|---|---|
| Bills due / overdue (cards + reminders) | EXISTS | `card-bills.ts`, `important-dates.ts` | Keep. Top priority |
| Expiring within window: documents, vehicle insurance/PUC/RC, debit & credit card expiry | DERIVABLE | `getExpiringItems(state)`, per-doc `reminderDays` | **Add**: highest-value missing signal |
| Security score + top tip | EXISTS | `security-score.ts` | Keep, make tip text visible |
| Weak / reused / old password counts | DERIVABLE | `getPasswordHealth` (`atRisk`, `old`; `PASSWORD_MAX_AGE_DAYS = 365`) | Show only if > 0 (fold into security tile) |
| Net position: total balances − card outstanding (amount, maskable) | DERIVABLE | `getMoneySummary` (`total`, `outstanding`, `net`) | Replace/augment the `%` |
| Credit utilization | DERIVABLE | `credit-utilization.tsx`, `creditLimit`/`outstanding` | Only if a card exists; secondary |
| Active share links (and any expiring soon) | DERIVABLE | `Share.status`, `link.expiresAt` | Compact, secondary |
| Recently opened/updated | EXISTS | `getRecentItems` | Keep, below fold |
| Last backup date / backup overdue | **FUTURE** | no `lastBackupAt` found | Needs one preference field |
| Sync/offline state | DERIVABLE | `use-sync-engine.ts`, `offline-status.ts`; top bar already has `sync-status.tsx` | Only surface when abnormal |
| Incomplete records (e.g. doc without expiry) | DERIVABLE | `DocumentFilter` already has `incomplete` | Optional, low |

## Do not show
- **Total record count as a hero number**: vanity; `totalItems` excludes shares and can mislead.
- Per-module counts as KPI tiles (already in sidebar/CategoryList).
- "Security alerts" feed: there is no breach-monitoring source; do not imply one.
- Storage usage chart: `StorageUsage` type exists but is a settings concern.
- Any trend chart: only `balanceHistory` exists per account, no history for other data.
