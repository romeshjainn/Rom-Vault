# Investments & wallets — `/investments-wallets`

**Purpose:** Legacy alias. **[V]** `app/(app)/investments-wallets/page.tsx` redirects to `/money` (or `/money?new=1` when `?new=1`).

- No UI, no component, no loading state (by design).
- Not in navigation (`lib/nav.ts`).

## Recommendation
Keep as a redirect for old links/bookmarks/notification deep-links; remove once nothing references it (grep before deleting). P3 · S.
