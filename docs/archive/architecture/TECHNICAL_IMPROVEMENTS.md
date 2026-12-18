> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Technical Improvements

| # | Item | Evidence | Priority | Cx |
|---|---|---|---|---|
| 1 | Update `CLAUDE.md`, `PROGRESS.md` (project is not UI-only; Phase 01 "NOT_STARTED" contradicts the code) | PROGRESS.md vs repo | P0 | S |
| 2 | Decide `docs/` deletion (553 files) and restore if unintended | git status | P0 | S |
| 3 | Remove `/s/zz-*-harness` once unused (already `notFound()` outside development) | `app/s/zz-*/page.tsx` | P3 | S |
| 4 | Use `getExpiringItems` (dead code today) | grep: no consumers | P1 | S |
| 5 | Resolve `src/` tree vs root `app/ components/ lib/` | both exist; last commit removed `src/instrumentation.ts` because it broke build | P1 | M |
| 6 | One lockfile (`yarn.lock` modified; `package-lock.json` present) | root listing | P1 | S |
| 7 | Split 300–500-line views (documents, passwords, notes, contacts) | line counts | P2 | M |
| 8 | Add `lastBackupAt` preference + selector | none exists | P1 | S |
| 9 | Add `backlinks()` selector for relations | DATA_RELATIONSHIPS | P2 | M |
| 10 | Run existing `npm test`, `typecheck`, `lint` in CI and record results (not run in this audit) | package.json scripts | P1 | S |
| 11 | CSP uses `'unsafe-inline'` for scripts and styles (Next inline bootstrap) → evaluate nonce-based CSP | `lib/security/csp.ts` | P3 | M |

Not recommended: state libraries, extra abstractions. The in-memory store + selectors is adequate.
