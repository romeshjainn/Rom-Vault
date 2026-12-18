> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Product Roadmap

Complexity: S ≤ 1 day, M ≤ 1 week, L > 1 week.

## P0 — Critical
| Item | Benefit | Cx | Depends | Affects |
|---|---|---|---|---|
| Correct `CLAUDE.md`/`PROGRESS.md` (no longer UI-only) | Stops wrong assumptions | S | — | docs |
| Restore or relocate the deleted `docs/` tree (553 files) | Don't lose specs/ADRs | S | user decision | repo |

## P1 — High value
| Item | Benefit | Cx | Depends | Affects |
|---|---|---|---|---|
| Dashboard "Expiring soon" using `getExpiringItems` | Catch insurance/PUC/card/document expiry | S | — | `/`, selectors |
| Dashboard "Vault health" strip (backup, sync/offline, security score) | Trust + safety | S–M | `lastBackupAt` | `/`, settings/data |
| Resolve `src/` vs `components/` design-system duplication | Maintainability | M | audit | repo |
| Expiry notifications | Act before deadline | M | expiry radar | reminders |

## P2 — UX / visual
| Item | Cx | Affects |
|---|---|---|
| Mobile nav: let user pin tabs / surface Money & Bills | S | layout |
| Reminder ⇄ entity links | M | `/notes/dates`, all |
| Vehicle documents ⇄ Documents | M | `/vehicle`, `/documents` |
| Hide/guard sample-data button once real data exists | S | settings |
| Account-centric detail (cards, contacts, links in one view) | M | `/bank-accounts` |

## P3 — Future
Biometric unlock (M), emergency sheet (M), printable summary (S), tag facets (S).

## Sequencing
P0 (1 day) → Expiry radar + Vault health (same dashboard change, ~2 days) → expiry notifications → relations work.
