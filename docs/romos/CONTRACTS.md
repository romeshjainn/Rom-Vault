# RomOS parallel-build contracts (2026-12-14)

All remaining waves are built at once. Code against these exact names; the owner implements them. If one is impossible, report it and don't invent a variant. Plan: `IMPLEMENTATION_PLAN.md`.

## Working rules for this build
- Build first, test after. Do NOT run the full suite, `next build`, browser checks or dev servers. Write small focused tests for new logic (money, security, parsing), run only those, and run typecheck once at the end. Ignore errors in files you don't own that another agent is still writing; list them.
- Edit only files you own (plan §6). Never revert others' uncommitted work. No git commits, stash, checkout or reset. No `npm install`/`npm ci`. Never apply migrations.
- Load at most one UI skill. Deferred checks go in your report under "Test later".

## foundation-architect
- `HoldingKind` adds `"pf"`. New synced collection `debts: Debt[]` (types, store, sync schema, database types, backup) + migration. Old backups without it must still restore.
- `Profile.avatar?: DocumentFile` (replaces the unused `avatarFileId`), `Preferences.lastBackupAt?: string`, `CommitSave` covers debts and reminders.
- `actions.settlePending(): Promise<boolean>`: replays this device's pending Android balance queue into the store with the existing replay; true when nothing is left pending. No-op true off Android.
- Migration `*_migration_status.sql`: read-only RPC `vault_migration_status()` returning `table(version text, name text)` for the signed-in owner only.

## finance-engine: `lib/finance/`
Pure planners in `lib/finance/plan.ts`; React hook in `lib/finance/use-finance.ts`:
```ts
type FinanceResult = { ok: true; duplicate: boolean; undo: () => void } | { ok: false; reason: string };
type PfAmounts = { employee: number; employer?: number };
function useFinance(): {
  receiveSalary(i: { reminderId: string; receivedOn: string; amount: number; pf?: PfAmounts }): Promise<FinanceResult>;
  addPfContribution(i: { holdingId: string; on: string; pf: PfAmounts; note?: string }): Promise<FinanceResult>;
  adjustPf(i: { holdingId: string; balance: number; on: string; note?: string }): Promise<FinanceResult>;
  saveDebt(debt: Debt): Promise<FinanceResult>;
  settleDebt(i: { debtId: string; amount: number; on: string; accountId?: string }): Promise<FinanceResult>; // partial allowed
  transfer(i: { fromAccountId: string; toAccountId: string; amount: number; on: string; note?: string }): Promise<FinanceResult>;
};
```
Selectors in `lib/finance/selectors.ts`:
```ts
getDebts(state): Debt[];                        // debts + legacy preferences.moneyOwed not yet moved (same id = same debt)
nextSalary(state, today): { reminder: Reminder; config: SalaryConfig; account?: BankAccount; dueOn: string; daysLeft: number } | null;
pfSummary(state, holdingId): { balance: number; employee: number; employer: number; contributions: Transaction[]; adjustments: Transaction[] };
```
- Every action: `await actions.settlePending()` first, read fresh state, plan, then one `actions.commit`. Deterministic ids. Salary credits only the net amount to the bank; PF goes only to the PF holding. Receiving salary advances the reminder to the next month.
- `lib/finance/move-owed.ts`: `pendingOwedEntries(state)`, `planMoveOwed(state): CommitSave[]` (debt id = old entry id; old preference kept).
- `getFinancialSummary`: `personalDebts` = unsettled i-owe, `receivables` = unsettled owed-to-me (not in totalMoney), `pf` = PF holdings; PF is in totalMoney once, unless excluded.

## app-health
- `components/about/migrations-section.tsx` → `MigrationsSection()`; `components/about/error-log-section.tsx` → `ErrorLogSection()`.
- `lib/diagnostics/error-log.ts` → `logError(source: string, error: unknown): void` (never throws).

## android-native
- `components/widgets/widget-settings.tsx` → `WidgetSettings()` (renders nothing off Android); `components/widgets/widget-sync.tsx` → `WidgetSync()` (the orchestrator mounts it in the app layout).
- `lib/native/app-updater.ts`:
```ts
type NativeRelease = { versionName: string; versionCode: number; notes?: string; sizeBytes?: number };
checkNativeRelease(): Promise<NativeRelease | null>;  // null = none newer or not supported
installNativeRelease(r: NativeRelease, onProgress?: (fraction: number) => void): Promise<void>;
```
  Source: GitHub Releases of `romeshjainn/Rom-Vault` (public), fetched by native code because the page CSP blocks it.

## settings-ui
- Mounts `MigrationsSection`, `ErrorLogSection` in About and `WidgetSettings` in Security. `components/settings/app-update.tsx` and `android-app-settings.tsx` belong to platform-ota.
- Sets `lastBackupAt` after a successful export.

## Orchestrator
- `app/(app)/layout.tsx`, the dev harness, final checks.
