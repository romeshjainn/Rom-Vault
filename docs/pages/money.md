# Money — `/money`

**Purpose:** One net-worth view: bank accounts, wallets, cash, investments (mutual funds, stocks) and credit-card dues.
**Source:** `money-overview-view.tsx` (141), `lib/money.ts` **[V]**.

## Current functionality
- `getMoneySummary`: categories `bank | wallets | cash | investments | cards`, each with entries (title, subtitle, amount, history, source) and totals; `total`, `outstanding`, `net`, `updatedOn` **[V]**.
- Holding model: kind wallet/cash/mutual-fund/stock, amount, optional `invested`, balance history **[V]**.
- Editable balances inline (`editable-balance`), balance history, move-money form, credit utilization, show/hide amounts (`useShowAmounts`), SMS sync status (Android) **[V names]**.
- `?new=1` adds holding; legacy `/investments-wallets` redirects here.

## Strengths
Unified model over three entity types; privacy toggle; history per balance.

## Problems
- Balances are manual or SMS-derived: staleness is invisible except `updatedOn`.
- Investments show `invested` vs `amount` data but no gain/loss summary was verified **[I]**.

## Missing
"Stale balance" flag (> N days), net-worth over time (history exists per entry only), currency other than INR **[V: INR-centric]**.

## Recommendations
Add staleness chip and link to `/money/update`; dashboard net position reuses `getMoneySummary`; add a simple net-worth snapshot only if a snapshot store is added.

## Visual
Numbers in Geist Mono tabular; category tints are muted `cat-bank`.

## Mobile
Section lists suit mobile; keep inline edit inputs ≥44px **[I]**.

## Priority / complexity
P2 · S (stale chip), P3 · M (snapshots).
