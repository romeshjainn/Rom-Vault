> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Vault — Discovery & Product Blueprint

Generated 2026-12-06 from a read-only inspection of the codebase at `E:\Projects\SA-Web` and HTTP probes of `http://localhost:3000`.

## Evidence legend (used in every document)

| Tag | Meaning |
|---|---|
| **[V]** | Verified by reading source code |
| **[R]** | Verified at runtime (HTTP probe only: see limits below) |
| **[I]** | Inferred from file/component names; file not opened |
| **[P]** | Proposal / future work. Does not exist today |

## Inspection limits (read this first)

- Runtime: `GET /` returns 307 → `/login`; `GET /login` returns 200 with security headers **[R]**. Every other screen sits behind Supabase auth plus a master-password vault lock. No credentials were provided and none were invented, so **no authenticated screen was viewed in a browser**. Page documents are based on source code. Visual and responsive claims are therefore **[V]/[I] from class names, not screenshots**.
- Only read-only commands were run. No application source was modified, nothing was installed.
- **Incident:** during the session the pre-existing `docs/` folder (553 tracked files: `ARCHITECTURE.md`, `SECURITY.md`, `design/`, `spec/`, …) disappeared from the working tree. `git status` shows them as ` D` (unstaged deletions); they are intact in git history. This was not done by the inspection. Restore with `git checkout -- docs`. The new docs here were written into a fresh `docs/`.
- `CLAUDE.md` says the project is "UI-only with mock data". That is **stale**. The code contains a full Supabase backend, client-side encryption, offline sync, share links and an Android shell. See `product/PRODUCT_OVERVIEW.md`.

## Verification run (read-only, 2026-12-06)
- `tsc --noEmit`: exit 0. `eslint`: 0 errors, 9 warnings (unused vars in `tests/db/database-types.test.ts`). `vitest run`: 148 files, 1760 tests passed. These ran against the working tree *including* the uncommitted dashboard changes noted in the dashboard docs.
- The old `docs/` tree was intentionally **not** restored (owner decision).

## Index

- **product/** — [PRODUCT_VISION](product/PRODUCT_VISION.md) · [PRODUCT_OVERVIEW](product/PRODUCT_OVERVIEW.md) · [PRODUCT_AUDIT](product/PRODUCT_AUDIT.md) · [FEATURE_OPPORTUNITIES](product/FEATURE_OPPORTUNITIES.md) · [PRODUCT_ROADMAP](product/PRODUCT_ROADMAP.md)
- **dashboard/** — [DASHBOARD_AUDIT](dashboard/DASHBOARD_AUDIT.md) · [DASHBOARD_STATISTICS](dashboard/DASHBOARD_STATISTICS.md) · [DASHBOARD_LAYOUT_PROPOSALS](dashboard/DASHBOARD_LAYOUT_PROPOSALS.md) · [DASHBOARD_RECOMMENDATION](dashboard/DASHBOARD_RECOMMENDATION.md)
- **pages/** — [PAGE_INDEX](pages/PAGE_INDEX.md) (links to all 17 page docs)
- **design/** — [CURRENT_DESIGN_SYSTEM](design/CURRENT_DESIGN_SYSTEM.md) · [VISUAL_IMPROVEMENT_GUIDELINES](design/VISUAL_IMPROVEMENT_GUIDELINES.md) · [RESPONSIVENESS_AUDIT](design/RESPONSIVENESS_AUDIT.md)
- **architecture/** — [EXISTING_ARCHITECTURE](architecture/EXISTING_ARCHITECTURE.md) · [DATA_RELATIONSHIPS](architecture/DATA_RELATIONSHIPS.md) · [TECHNICAL_IMPROVEMENTS](architecture/TECHNICAL_IMPROVEMENTS.md)
- **security/** — [SECURITY_AUDIT](security/SECURITY_AUDIT.md)

## Top findings

> Correction made during review: the `/s/zz-*` harness routes are guarded (`notFound()` outside development) and `/api/cron/cleanup` requires a bearer secret, so neither is a P0. Follow-up review confirmed the share decryption key travels in the URL fragment and core tables use per-user RLS.

1. The product is far more complete than its docs say. Documentation drift is itself a P0 issue.
2. The dashboard already derives real statistics (bills, security score, balance %), but ignores data that already exists: document/vehicle/card expiries (`getExpiringItems`) are computed in `lib/selectors.ts` yet **not rendered on the dashboard** **[V]**.
3. Cross-module `links` exist on 7 entity types, but navigation between related items is only partial.
4. No biometric unlock and no TOTP/2FA storage were found in code.
5. Shared documents, backup and offline are real features; backup health is not surfaced on the dashboard.
