> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Product Audit

Method: source review; no authenticated browser session (see README limits).

## Strengths **[V]**
- Strong security architecture for a personal app (see `security/SECURITY_AUDIT.md`).
- Thoughtful domain modelling: statements per credit card, balance history, vehicle renewals, document types with field specs.
- Consistent Add flow: `?new=1` deep links per module + global Quick Add + command search (`command-search.tsx`, `vault-search.ts`).
- Loading skeletons exist for most routes (`loading.tsx` in 14 route folders); `error.tsx`, `not-found.tsx`, `global-error.tsx` present.
- Offline, backup, recovery key all present.

## Gaps and issues
| # | Finding | Type | Priority |
|---|---|---|---|
| 1 | `CLAUDE.md` / `PROGRESS.md` say UI-only; reality differs. Agents and humans work from false premises. | Docs | P0 |
| 2 | `getExpiringItems()` (documents, vehicle insurance/PUC/RC, debit/credit card expiry) is not used by any UI **[V]**. Expiry is the highest-value alert and the dashboard does not show it. | Product | P1 |
| 3 | No dashboard element for backup status, offline/sync status, or last backup date. Data exists in `lib/backup`, `lib/sync`. | Product | P1 |
| 4 | Mobile tab bar omits Money, Bills & Dates, Vehicles; reachable only via Menu sheet. | UX | P2 |
| 5 | No biometric unlock; no stored 2FA/TOTP secrets in the codebase. | Feature | P3 |
| 6 | Reminders cannot link to the entity they concern. | Model | P2 |
| 7 | Vehicle documents duplicate Documents module concepts. | Model | P2 |
| 8 | Test routes `/s/zz-cc-harness`, `/s/zz-docs-harness` sit under the auth-bypassing `/s` prefix but call `notFound()` unless `NODE_ENV === "development"` **[V]**. Acceptable; consider deleting once unused. | Hygiene | P3 |
| 9 | `sample-data` button seeds fake data into a real encrypted vault (`components/settings/sample-data-button.tsx`). | UX risk | P2 |
| 10 | Two design-system trees exist: `src/design-system`, `src/features` alongside `components/`. Unclear which is live. | Tech | P1 |

## Empty/error states
Dashboard has an empty state (`EmptyState` "Nothing stored yet") **[V]**; shared view has `SharedEmptyState`, notes `notes-view-empty` **[V]**; other modules presumably follow `components/common/empty-state.tsx` **[I]**.
