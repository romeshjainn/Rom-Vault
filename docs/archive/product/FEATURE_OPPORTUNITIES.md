> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Feature Opportunities

Only items tied to a verified gap. All **[P]**.

| Opportunity | Why (evidence) | Effort | Depends on |
|---|---|---|---|
| **Expiry radar** on dashboard + dedicated list | `getExpiringItems` already computes it, unused | S | none |
| **Link reminders to entities** (`links` on `Reminder`) | Bills/dates can't open their card/document | M | schema + sync migration |
| **Vehicle ⇄ Documents unification** (show vehicle papers in Documents, or link) | Parallel stores | M | relations |
| **Backup health indicator** (last export date, nag if >N days) | Backup exists; no recency tracking found | S–M | store `lastBackupAt` pref |
| **Biometric / device unlock** (Capacitor plugin) | Not present; master password retyped after lock | M | Android plugin |
| **Password breach/age report page** | `password-health.ts` already flags weak/reused/old | S | none |
| **Notification for expiries** (reuse card-bill local notifications) | `lib/reminders/plan.ts` supports plans | M | Expiry radar |
| **Emergency access sheet** (printable key facts) | Single-owner has no fallback beyond recovery key | M | design decision |
| **Per-account "everything about this bank"** view | Account ← debit cards, contacts, links exist | S–M | relations UI |
| **Tag/category search facets in command palette** | `vault-search.ts` exists | S | none |

Rejected as scope creep: sharing with multiple users, bank API sync, password autofill extension, AI features.
