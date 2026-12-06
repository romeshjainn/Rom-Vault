# Quick update — `/money/update`

**Purpose:** Fast pass to refresh balances across all money entries.
**Source:** `quick-update-view.tsx` (110), `quick-update-row.tsx`, `use-update-balance.ts` **[V/I]**.

## Current functionality
A list of balance rows with input (`balance-input`) saving through `useUpdateBalance`; writes `balanceUpdatedOn` and appends `balanceHistory` (`BalanceChange {from,to,at}`) **[V types]**.

## Strengths
Single-purpose, short; reuses the same save path as Money.

## Problems / missing
- No ordering by staleness (oldest first) verified **[I]**.
- No "done" progress or per-row "no change" confirm.
- Not linked from dashboard or nav.

## Recommendations
Sort by oldest `balanceUpdatedOn`; "Still correct" button that stamps today without changing value; link from the staleness chip on `/money` and from a dashboard prompt.

## Visual
Large tabular numerals, one row = one thumb target.

## Mobile
Primary mobile flow; numeric keypad via `inputMode` **[I]**.

## Priority / complexity
P2 · S.
