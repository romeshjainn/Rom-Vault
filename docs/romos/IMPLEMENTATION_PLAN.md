# RomOS: implementation plan (draft, for approval)

Source of truth: `docs/ROMOS_SCREEN_REQUIREMENTS.md`. Every bullet in that document has an ID in §4 and an owner and wave in §4 and §7. Nothing has been dropped. Where a requirement needs a decision before anyone can build it, it is listed in §2 rather than reinterpreted.

Status: **approved 2026-12-14.** All recommendations in §2 (Q1–Q7) and the listed defaults were accepted as written. Agent files are installed in `.claude/agents/`. W0 in progress.

---

## 1. Audit summary: how the app works today

| Area | Current reality (evidence) |
|---|---|
| Data | Every collection is an encrypted item (AES-GCM, vault key from Argon2id). State lives in memory (`lib/vault-store-core.ts`), with an IndexedDB outbox and Supabase sync. The server only ever sees ciphertext. Preferences are a single encrypted item (`PREFERENCES_ID`). |
| Adding a collection | Needs changes to `lib/types.ts`, `lib/supabase/database.types.ts`, `lib/sync/schema.ts`, `vault-store-core.ts` (4 places), `lib/backup/format.ts` and a migration that rewrites `vault_items_collection_check`. |
| Writes | `actions.save(key, item, edit?)` writes **one item at a time**. There is no batch or atomic multi-item write. |
| Money | Balances are **stored** on items. `Transaction` is an audit log, not a ledger. `getMoneySummary` (`lib/money.ts:137-156`) adds up bank + wallets + cash + investments. `summary.outstanding` (card liabilities) and `summary.owed` are computed, but the dashboard renders neither. |
| Money Owed | `Preferences.moneyOwed: {id,name,amount}[]`. It only covers "I owe". It has no due date or history, and its header total uses float math (`money-owed-section.tsx:99`). |
| Salary / PF / recharge | None exist. (`Salary` exists only as a bank account type.) |
| SMS sync | Uses a time cursor, a 60-minute overlap and a SHA-256 fingerprint `seen` map. **Bugs found:** (1) SMS writes skip the Android pending queue, so a queued manual `spent` is counted twice or a queued `set` overwrites a newer SMS balance. (2) A message is marked `seen` even when no account matched it, so it is lost if the account is added later. (3) A merged duplicate alert never updates its transaction. (4) Balance-only SMS dedupe relies on the fingerprint alone. |
| Dashboard | Header, card bills, Coming up, Money tiles, Pinned, Your vault, Recent activity, Security (`dashboard-view.tsx:89-120`). Quick actions appear only in the empty state. |
| Bank / debit / credit | The flip is shared (`SelectableStrip` `renderBack`), but **bank accounts don't flip**. Bank detail uses `DetailAccordion`. Cards don't. The face shell, view boilerplate, custom-fields block and actions menu are each copied 2–3 times. `BankId` has 5 banks + other (no AU SFB). Banks show as initials. There are no logo assets. |
| Credit cards | No network filter. `CardNetwork` = visa, mastercard, rupay, amex. Usage, utilization and bills are in `lib/credit-cards.ts` and `lib/card-bills.ts`. There is no "last payment due date" field (it can be derived from statements). |
| Documents | `DocumentCard` is unused (the list renders `DocumentRow`). `missingParts()` checks only number, expiry and file, not the per-type field specs. Documents have `favorite` but no pin. Files are encrypted attachments. A file can only be added through Edit. There is no PDF writer and no document edge detection. Card OCR (onnxruntime) exists for cards only. |
| Vehicles | Papers are stored in `Vehicle.documents` (separate from `VaultDocument`). The DL is read from Documents via `getLicence`. |
| Passwords | `SiteMark` shows a monogram. **Eye-button root cause:** `buttonVariants` `active:translate-y-px` overrides `-translate-y-1/2` on `top-1/2` absolutely centred buttons (`components/auth/password-input.tsx:38`, plus 4 search-clear buttons). On press the button drops about 50% of its height, and the click is lost if the release lands off it. `SecretInput` is safe because it centres with flex. |
| Email & Mobile | Contacts store no passwords (no duplication today). "Used in" links come from relations. There is no inline password and no "View in Passwords" action. |
| Settings | 8 sections: Profile, Security, **Privacy** (one switch), Reminders, Appearance, Data & backup (includes **Add samples**), Offline, About. There is no avatar. |
| Lock | A single `VaultGate`. Double-prompt candidates: (a) login handoff mismatch → LockScreen, (b) biometric auto-prompt fires again whenever LockScreen remounts (`autoPrompted` is a per-mount ref), (c) fingerprint accepted, then `invalidated` → password, (d) OTA restart reload. There is no Capacitor `resume` handling. |
| About / migrations | No migration UI. Migrations appear to be applied by hand. The client can't read `schema_migrations` or run DDL. Encrypted **data** migrations can only run on the client. |
| Error logs | No persistent log. `lib/security/logger.ts` writes redacted output to the console. |
| OTA | The Android shell loads the live Vercel URL. The service-worker bundle, manifest, `minNativeApi` check and 2-strike rollback all exist. The APK is committed to `public/downloads` (so it needs a push to main). |
| Widgets | None. **Native code can't read vault data**: it is all ciphertext, and the Keystore key requires biometrics. |

---

## 2. Decisions needed before the waves that use them

| # | Decision | Recommendation | Blocks |
|---|---|---|---|
| Q1 | **Widgets need plaintext on the device.** | Opt-in per widget. On unlock and after each balance change, the web app writes a minimal snapshot (account label, last 4 digits, balance, card due and date) to native storage, encrypted with a Keystore key that **doesn't** need auth. Amounts are hidden by default with a "show amounts on home screen" switch. Privacy mode forces them hidden. | Wave 5 |
| Q2 | **"Apply migration by clicking it."** The browser can't run DDL. | Split migrations into **data migrations** (client-side, encrypted data, can be applied by clicking, fully supported) and **schema migrations** (status read through a new read-only RPC; applied by you with `supabase db push`, and the UI shows the pending ones with copyable instructions). Applying DDL from the app would need a DB connection string on the server and a new `pg` dependency, which is a large security surface. | Wave 4 |
| Q3 | **"Fetch latest build without a push to main."** | Publish APKs to GitHub Releases. The app checks the latest release and downloads and installs it (new native permission `REQUEST_INSTALL_PACKAGES` + a FileProvider). The web OTA stays as is. Alternative: a "preview channel" switch for Vercel preview deployments. | Wave 5 |
| Q4 | **New dependencies.** | `simple-icons` (CC0, brand SVGs, imported per icon, bundled so it works offline) **plus** curated local SVGs for Indian banks and government portals it lacks. Image→PDF: a **hand-written minimal JPEG→PDF writer** (about 100 lines, no dependency) rather than `pdf-lib`. Scanner: canvas-based corner detection and perspective crop, no dependency. Coverage of some brands in simple-icons (e.g. LinkedIn, Microsoft) is unverified; any gaps fall back to curated SVGs. | Waves 1, 3 |
| Q5 | **Money Owed storage.** | A new encrypted `debts` collection (`direction: "i-owe" \| "owed-to-me"`, counterparty, amount, due date, settled). It needs **1 schema migration** (collection check constraint) plus a one-time, idempotent client data migration from `preferences.moneyOwed`, and the old field is kept. The alternative is to extend `OwedEntry` in preferences (no migration, but no transaction history or per-item sync). | Wave 2 |
| Q6 | **Salary and PF semantics.** | Salary amount = **net credited** to the bank. PF (employee + employer) goes to the PF holding only and never to the bank, which prevents double counting. PF sits under "PF & Investments". It's included in Total Money by default and can be excluded with the existing `moneyExcluded` toggle. "Owed to me" is shown separately and **not** counted in Total Money. | Wave 2 |
| Q7 | **Execution mode for parallel agents.** | Same working tree, strict file ownership (§6), with typecheck, lint and tests at the end of each wave. Worktrees per agent are possible, but each needs its own `npm install`. | All |

Defaults I will use unless you object (they don't change data):
- Document **pin** is a new field separate from `favorite`.
- Vehicle papers stay in `Vehicle.documents`: no data move, only surfaced at the top together with the DL.
- Error logs are **device-local only**: redacted, capped ring buffer, never uploaded.
- The `/shared` route stays and is reached from Documents. Only the nav entry is removed.
- "Other supported networks" = Diners, Discover, JCB and UnionPay added to `CardNetwork` with detection, plus "Other".
- The profile picture is an encrypted attachment like document files.

---

## 3. Shared architecture and contracts (Wave 0; all other agents build on these)

### 3.1 Domain types (`lib/types.ts`, owned by the foundation agent only; all additive and optional)
- `BankId` adds `"au"`, `"yes"`, `"indusind"`, `"idfc"`, `"pnb"`, `"bob"`, `"canara"`, `"union"`, `"federal"`, `"idbi"`. `"other"` stays. The final list is chosen with the logo set.
- `CardNetwork` adds `"diners" | "discover" | "jcb" | "unionpay"`.
- `HoldingKind` adds `"pf"`. `Holding` adds an optional `pf?: { uan?: string; employer?: string }`.
- `Transaction` adds `kind?: "balance" | "salary" | "pf-contribution" | "pf-adjustment" | "lend" | "borrow" | "repay" | "transfer"`, `idempotencyKey?: string`, `pf?: { employee: number; employer?: number }` and `links?: { debtId?: string; reminderId?: string }`. Existing entries stay valid: a missing `kind` reads as `"balance"`.
- `Reminder` adds `salary?: SalaryConfig`, `recharge?: { provider?: string; number?: string; validUntil: string; remindOn?: string }`, and `debtId?: string` (display link only, no copied data).
- `SalaryConfig = { amount: number; accountId: string; pf?: { employee: number; employer?: number; holdingId: string }; alertDays?: number[] }`. A salary is **a monthly Reminder**, so it reuses Bills & Dates, notifications, "Coming up" and `nextRepeatDate`.
- `Debt` (new `debts` collection, if Q5 is approved).
- `VaultDocument.pinnedAt?: string`. `Profile.avatarFileId?` + avatar `DocumentFile`.
- `Preferences.moneyOrder?: MoneyCategoryId[]`, `Preferences.widgets?: …` (Wave 5).

### 3.2 One financial posting service: `lib/finance/` (owned by finance-engine)
Every money movement goes through this service: salary, PF, lending, repayment, transfer, manual and SMS balance updates.
```
postTransaction(state, input) -> { saves: Array<{key, item}>, transaction }   // pure
commit(saves)                                                                  // store action, one emit
```
- **Idempotency:** each transaction id is deterministic (`salary:<reminderId>:<yyyy-mm>`, `sms:<fp>`, `debt:<id>:<n>`). Posting the same key twice is a no-op. This is the core guard against duplicate records.
- **Balances stay stored** (backward compatible). The service updates the balance field and `balanceHistory` and appends the transaction together.
- **Totals:** a single `getFinancialSummary(state)` in `lib/money.ts` returns `{ totalMoney, cardLiabilities, personalDebts, receivables, pf, byCategory }`. The dashboard, Money page, widgets and tests read **only** this function.
- **Invariants tested:** paise-safe sums, no PF double count, liabilities never added to assets, every posting is reversible through undo, and replaying the same input gives the same state.
- **Store change (foundation):** `actions.commit(saves[])` applies several item saves in one state update and outbox batch. `save()` stays.
- **SMS fix:** SMS writes go through the same pending-aware path as manual edits. Unmatched messages are kept as "unmatched" and retried when accounts change. Merged duplicates update the existing transaction.

### 3.3 Shared UI kit (owned by design-system)
- `components/finance/face-shell.tsx`: the one card face (radius, ring, sheen, aspect, bank tint). It replaces the 3 copies.
- `components/finance/flip-card.tsx`: front/back wiring around `SelectableStrip` and `useCardReveal`. It is used by bank, debit and credit.
- `components/finance/account-detail.tsx`: **Unified Account Detail Template**. Configured by `sections: [{id:"overview"|"information"|"custom"|"additional", fields: FieldSpec[]}]`, with no accordions, Overview first. Each module passes a field config only.
- `components/finance/section.tsx`, `custom-fields-block.tsx`, `item-actions-menu.tsx`, `linked-row.tsx` replace the duplicates found in the audit.
- `components/brand/brand-logo.tsx` + `lib/logos/` (registry: bank id, card network, service domain or name → local SVG, with a monogram fallback). Used by bank accounts, cards, passwords, Email & Mobile and widgets (exported as PNGs at build time).
- Tokens stay in `app/globals.css`. No new colours outside the token system.

### 3.4 Migrations framework (owned by app-health)
- `lib/migrations/registry.ts`: a list of `{ id, kind: "data" | "schema", title, detect(state) → pending?, apply() }`. Data migrations are idempotent and are never run automatically. History is stored in an encrypted preference `migrationsApplied`.
- `supabase/migrations/<ts>_migration_status.sql`: a security-definer RPC that returns the applied version names. It is read-only.

### 3.5 Error log (owned by app-health)
- `lib/diagnostics/error-log.ts`: a device-local IndexedDB ring buffer (500 entries). It captures `window.onerror`, `unhandledrejection`, error boundaries, sync and SMS failures, all through `lib/security/logger.ts` redaction. Error level only. Strings matching secret or amount patterns are dropped.

---

## 4. Requirement → code map (every bullet)

Legend: **E** exists · **P** partial · **N** new · **F** bug fix. Wave numbers are in §7.

### 1. Dashboard (`components/dashboard/*`, `lib/money.ts`) → money-ui, W1 (salary card W2)
| ID | Requirement | St | Where / how |
|---|---|---|---|
| DB-1 | Only 3 stats: Total Money, Credit Card Liabilities, Money You Owe | P | `MoneyKpis` → 3 tiles from `getFinancialSummary` |
| DB-2 | Remove Coming Up if unnecessary | E→remove | `due-reminders-card.tsx`. Removed; urgent card bills stay in `BillAlerts` (to confirm on review) |
| DB-3 | Remove Recent Activities | E→remove | `recent-list.tsx` |
| DB-4 | Remove Security section | E→remove | `security-panel.tsx` |
| DB-5 | Quick actions: Backup, Offline toggle, Change Master Password, Stay Unlocked | N | Reuses `backup-export-dialog`, `offline-settings` toggle, `change-master-password-dialog`, the stay-unlocked preference |
| DB-6 | Upcoming salary reminder when configured | N | Salary Reminder selector (W2) |
| DB-7 | Show amount, date, linked bank | N | W2 |
| DB-8 | "Mark as Received" | N | `postTransaction(kind:"salary")` W2 |
| DB-9 | Confirm PF contribution when marking received | N | Confirm sheet with editable PF W2 |
| DB-10 | Credit bank + update PF records | N | One `commit` W2 |
| DB-11 | Minimal, no clutter | — | Design review gate |

### 2. Documents (`components/documents/*`, `lib/document-types.ts`) → vault-ui, W3
| ID | Requirement | St | Where / how |
|---|---|---|---|
| DOC-1 | Missing info on cards | P | Extend `missingParts()` to per-type `fields`; show on `DocumentRow` |
| DOC-2 | Identify missing fields without opening | P | Chip list on the row ("No expiry", "No DOB") |
| DOC-3 | Pin urgent documents | N | `pinnedAt` |
| DOC-4 | Max 5 pinned | N | Guard + toast |
| DOC-5 | Pinned always on top | N | Sort/group step before categories |
| DOC-6 | Remove Share Document from sidebar | E→remove | `lib/nav.ts:43` "Shared Documents" |
| DOC-7 | Sharing only inside Documents | P | Add a "Shared links" entry in the Documents toolbar → `/shared` (route kept) |
| DOC-8 | Document scanner (OKEN-like) | N | `components/scanner/*`: camera, auto corners, manual adjust, perspective crop, enhance filter, multi-page |
| DOC-9 | Image to PDF | N | `lib/pdf/images-to-pdf.ts` (no dependency) |
| DOC-10 | Select/unselect images before PDF | N | Page picker with reorder |
| DOC-11 | Save PDF against the original document | N | Append to `VaultDocument.files` via `uploadAttachment` |
| DOC-12 | Share generated PDF | P | Existing share flow with `fileIds` |
| DOC-13 | Keep PDFs organised with their documents | N | `DocumentFile.derivedFrom?: string[]`, shown grouped in the preview |

### 3. Bills & Dates (`components/important-dates/*`, `lib/important-dates.ts`, `lib/reminders/*`) → money-ui + finance-engine, W2
| ID | Requirement | St | Where / how |
|---|---|---|---|
| BD-1 | Integrate Money Owed | N | Debts render in Bills & Dates from the same records (Q5) |
| BD-2 | Pending amounts + due dates | N | `Debt.dueDate` |
| BD-3 | Avoid duplicate records | — | Single source; reminders reference `debtId` and never copy |
| BD-4 | Salary Management | N | Salary = monthly Reminder + `SalaryConfig` |
| BD-5 | Config: amount, date, account, optional PF, reminder prefs | N | Salary form (`FormOverlay`) |
| BD-6 | Salary reminders on dashboard | N | = DB-6 |
| BD-7 | Mark as Received | N | = DB-8 |
| BD-8 | Credit account | N | `postTransaction` |
| BD-9 | Record PF contribution | N | Same posting |
| BD-10 | Update total money | N | Derived from `getFinancialSummary` |
| BD-11 | Update PF balance | N | PF holding |
| BD-12 | Transaction history | P | `transaction-history.tsx` with a `kind` filter |
| BD-13 | Avoid double-counting PF | N | Q6 rule + test |
| BD-14 | Recharge options under bill dues | N | `Reminder.recharge` |
| BD-15 | Recharge expiry/reminder date | N | `validUntil` |
| BD-16 | "Remind me until" / "Remind me on" | N | `remindOn` + `validUntil`; notifications through the existing planner |
| BD-17 | Recurring bills/payments reminders | P | Existing `repeat` + `alertDays`; extend to salary and recharge |

### 4. Vehicle (`components/vehicles/*`) → vault-ui, W3
| ID | Requirement | St | Where / how |
|---|---|---|---|
| VEH-1 | All vehicle docs at top | P | Move `VehicleDocuments` above the overview; add linked Documents |
| VEH-2 | Include DL | P | `getLicence` tile in the same strip |
| VEH-3 | Accessible without extra navigation | P | Inline preview / open |
| VEH-4 | Organised by vehicle | E | Keep per-vehicle grouping |

### 5. Money (`components/money/*`, `lib/money.ts`) → money-ui + finance-engine, W1/W2
| ID | Requirement | St | Where / how |
|---|---|---|---|
| MON-1 | Reorganise Money, simple | P | Rebuild `money-overview-view` around categories |
| MON-2 | Categories: Bank, Credit, Debit, Wallets, PF & Investments, Money Owed | P | Debit cards appear as linked info (not counted as money) |
| MON-3 | Customise category order | N | `Preferences.moneyOrder` |
| MON-4 | Drag-and-drop | N | Native pointer-events sortable (no dependency) + keyboard move up/down for a11y |
| MON-5 | Order persists across sessions | N | Encrypted preference, synced |
| MON-6 | Restore default order | N | Reset action |
| MON-7 | PF as dedicated category | N | `HoldingKind "pf"` |
| MON-8 | Total PF, employee, employer, history, manual adjustments | N | PF detail view from `pf-contribution` / `pf-adjustment` transactions |
| MON-9 | Avoid double-counting PF | N | = BD-13 |
| MON-10 | Consistent transaction system | N | §3.2 |
| MON-11 | Accurate total money | P | `getFinancialSummary` + tests |
| MON-12 | Separate assets/liabilities | P | Summary shape enforces it |
| SMS-1 | Fix unexpected sync issues | F | Bugs 1–4 in §1 |
| SMS-2 | Efficiency/reliability | F | Per-sender cursor, bounded pages, no re-parse of `seen` |
| SMS-3 | No duplicate transactions | F | Idempotent ids + pending-aware writes |
| SMS-4 | Only relevant new SMS | P | `BankSmsFilter` + cursor; add an "unmatched" bucket |
| SMS-5 | Don't reprocess handled messages | P | `seen` kept, unmatched retried only on account change |
| SMS-6 | Accurate balances + history | F | Tests: SMS + pending Android edits |

### 6–8. Bank, Debit, Credit (`components/{bank-accounts,debit-cards,credit-cards,cards}`) → accounts-ui on design-system, W1
| ID | Requirement | St | Where / how |
|---|---|---|---|
| BANK-1 | Real bank logos | N | `BrandLogo` |
| BANK-2 | AU SFB, ICICI, HDFC, SBI, Axis, Kotak, etc. | P | `BankId` extension + logos |
| BANK-3 | Identify at a glance | N | Logo on the face |
| BANK-4 | Consistent logo size and position | N | `FaceShell` slot |
| BANK-5 | Tap → flip reveals account info | N | `FlipCard` (bank gets `renderBack`) |
| BANK-6 | Same as credit/debit | N | Shared `FlipCard` |
| BANK-7 | No multi-accordion | F | Drop `DetailAccordion` |
| BANK-8 | Overview / Information / Custom Fields / Additional | N | `AccountDetail` config |
| BANK-9 | Clean readable layout | — | Review gate |
| BANK-10 | Balance clearly tied to account | P | Balance in the Overview header + face |
| DC-1..7 | Same language, card info first, linked bank clear, structured, same interaction, no accordions, custom fields accessible | P | Debit config for `AccountDetail` + `LinkedRow` |
| CC-1 | Quick filter tabs All/Visa/MC/RuPay/Amex/Other | N | `FilterChip` row (only networks the user has) |
| CC-2 | Same design system | N | Shared kit |
| CC-3 | Important info first | N | Overview section |
| CC-4 | Limit, outstanding, available, utilisation clear | P | `CardUsage` reused |
| CC-5 | Consistent flip | E | Shared `FlipCard` |
| CC-6 | Which card has dues | P | Due badge on face/caption |
| CC-7 | Due amount against card | P | Overview |
| CC-8 | Last payment due date per card | N | `lastPaymentDueDate(card)` in `lib/card-bills.ts` (latest statement `dueDate`, or the computed one) |
| CC-9 | Card-wise dues at a glance | N | Strip captions + Money "Credit Cards" list |

### 9. Email & Mobile (`components/contacts/*`) → credentials-ui, W3
| ID | Requirement | St | Where / how |
|---|---|---|---|
| EM-1 | No duplicate password storage | E | Contacts store none; keep it so |
| EM-2 | Show the saved password when linked | N | Contact detail lists linked credentials with a `MaskedValue` reveal (`actions.reveal`) |
| EM-3 | No duplicate records | E | Read-only reference |
| EM-4 | "View in Passwords" shortcut | N | Button → `/passwords?id=` |
| EM-5 | Navigate to exact entry | P | Existing deep link |
| EM-6 | Full info in Passwords | E | — |
| EM-7 | Same underlying record | E | Via `contactId`/`emailContactIds`/`phoneContactId` resolvers |

### 10. Passwords (`components/passwords/*`) → credentials-ui, W3
| ID | Requirement | St | Where / how |
|---|---|---|---|
| PW-1 | Brand logos instead of letters | N | `SiteMark` → `BrandLogo` (match by URL domain, then name) |
| PW-2 | Maintained package or curated local library | N | Q4 |
| PW-3 | Coverage list (Instagram … other services) | N | Registry plus a coverage test listing every named brand and category |
| PW-4 | Local bundled assets, offline | N | Bundled SVG modules (no network) |
| PW-5..9 | Fix eye button: inconsistent, moves down, positioning, all forms | F | Root cause in §1. Fix the `password-input.tsx` centring (flex like `SecretInput`), audit every `-translate-y-1/2` icon button, and add a regression test |

### 11. Settings (`components/settings/*`, `components/lock/*`, `lib/vault/*`) → settings-ui, W4
| ID | Requirement | St | Where / how |
|---|---|---|---|
| SET-1..3 | Profile picture upload, change/remove, keep info | N | Encrypted attachment |
| SET-4..5 | Privacy → Security; all security controls together | P | Move `vault-preferences` into `security-settings` |
| SET-6 | Data & Offline: backup, restore, offline mode, encrypted offline storage, backup status | P | Merge `data` + `offline` sections; add `lastBackupAt` |
| SET-7 | Remove Privacy section | E→remove | `settings-sections.ts` |
| SET-8 | Remove Add Sample Data | E→remove | `sample-data-button.tsx` (the dev harness can keep `lib/sample-data.ts` if tests use it) |
| SET-9 | Simplify Settings | — | Section count 8 → 6 |
| LOCK-1 | Fix double prompt | F | Candidates (a)–(d) in §1. Reproduce first (webapp-testing + device), then fix the root cause |
| LOCK-2 | One consistent lock mechanism | P | `VaultGate` stays the only gate; biometric auto-prompt once per lock event (not per mount) |
| LOCK-3..5 | Stay Unlocked honoured; only configured prefs; no needless re-prompts | P | Add a Capacitor `resume` check that respects the preferences; keep the security re-prompts for sensitive actions |

### 12. About → app-health (+ settings-ui for placement), W4
| ID | Requirement | St | Where / how |
|---|---|---|---|
| ABT-1..8 | Migrations visible, pending, apply by click, status update, "No migrations available", clear status, safe failure, history, never silent | N | §3.4 (Q2) |
| ERR-1..6 | Error log section, errors only, no info logs, useful context, no secrets, clear/manage | N | §3.5 |

### 13. Android widgets → android-native, W5
| ID | Requirement | St | Where / how |
|---|---|---|---|
| WID-1..4 | Bank widget: balance, which account, select account, multiple widgets | N | `AppWidgetProvider` + configure activity per widget id |
| WID-5..9 | Card widget: which card has dues, amount, due date, identify card, select card | N | Second provider |
| WID-10..13 | Latest local data, respect security/privacy, user control over exposure, platform limits | N | Q1 snapshot bridge; amounts hidden by default; refresh on unlock and change |

### 14. OTA → platform-ota + android-native, W5
| ID | Requirement | St | Where / how |
|---|---|---|---|
| OTA-1..5 | In-app fetch latest build, no push to main, reflect updates, version info, fetch/install | P | `app-update.tsx` exists; add a native APK path (Q3) |
| OTA-6 | No manual APK download for compatible OTA | E | The SW bundle already does this |
| OTA-7 | Native/OTA compatibility checks | E | `minNativeApi`; keep it, add a test |
| OTA-8 | Native build required → notify + install workflow | P | "New app needed" → in-app installer (Q3) |
| OTA-9 | Preserve OTA + rollback | E | Regression tests in `tests/ota` must stay green |

### 15–18. Global → design-system (kit), qa-reviewer (audit), every agent (rules)
| ID | Requirement | Plan |
|---|---|---|
| UX-1..11 | Navigation, typography, card dims, grouped forms, fewer accordions, contextual actions, icons, empty states, mobile, interactions, premium minimal | Kit in W1; UX audit pass in W5 against a checklist built from these 11 items |
| DS-1..3 | One language for Bank, Credit, Debit, Wallets, Investments, Documents, Passwords; consistent dims, radius, spacing, type, flip, hierarchy, actions; reusable components | §3.3. Wallets/Investments/PF rows use `FaceShell` tints; Documents/Passwords use the shared row and section primitives |
| ARCH-1..3 | Unified account detail template, configurable fields, consistent | §3.3 `AccountDetail` |
| ARCH-4..9 | Unified transaction system, no dupes, correct balances, history, totals, asset/liability split | §3.2 |
| GEN-1..11 | Don't break, no duplicate records, keep encryption/storage, offline, minimal deps, reuse, backward compat, test finance, preserve OTA, preserve data structures, don't replace working features | Enforced by agent rules (§8) + QA gate (§7) |
| AUD-1..6 | Audit complexity, usability, connected info, offline-first, integrity/security, maintainability | §1 (this audit) + W5 audit |
| PRI | Phase-by-phase order | Waves 1–5 follow phases 1–5 exactly; W0 adds only the contracts those phases need |

---

## 5. Dependencies

```
W0 contracts (types, commit(), getFinancialSummary, logo registry API)
 ├─► design-system kit ─► accounts-ui (bank/debit/credit)            [Phase 1]
 ├─► money-ui: dashboard 3 stats + quick actions, money reorder      [Phase 1]
 ├─► finance-engine: postTransaction, PF, debts, SMS fixes           [Phase 2]
 │     └─► money-ui: salary config, Mark as Received, Bills&Dates, recharge
 ├─► logo registry ─► passwords logos, email&mobile                   [Phase 3]
 ├─► vault-ui: documents, scanner, PDF, vehicles                      [Phase 3]
 ├─► app-health: migrations registry (needs debts data migration), error log  [Phase 4]
 │     └─► settings-ui About placement
 └─► getFinancialSummary + card bills ─► widget snapshot ─► android widgets  [Phase 5]
```
Hard dependencies:
- DB-6..10 need BD-4..9.
- BANK/DC/CC need the kit.
- BD-1 needs the Q5 schema migration to be applied.
- ABT needs the registry plus at least one real data migration.
- WID needs Q1, the summary selectors and a new APK.
- OTA-8 needs Q3.

Genuinely independent (safe in parallel):
- vault-ui ∥ credentials-ui
- design-system ∥ money-ui (Phase 1)
- finance-engine SMS fixes ∥ reminders/recharge UI
- settings-ui ∥ app-health
- android-native ∥ platform-ota

Not independent (serialise):
- anything touching `lib/types.ts`, `lib/vault-store*.ts`, sync/backup schema, migrations, `lib/money.ts` totals, `app/globals.css`, `lib/nav.ts`, `components/ui/*`.

---

## 6. Agents and file ownership

The main session is the **Lead/Orchestrator**. It owns this plan, approvals, merges, the final gate and this agent table. Agents **edit only the files they own**. Anything outside that goes back to the orchestrator as a "contract change request".

| Agent | Owns (write) | Reads | Model |
|---|---|---|---|
| `foundation-architect` | `lib/types.ts`, `lib/vault-store.tsx`, `lib/vault-store-core.ts`, `lib/sync/schema.ts`, `lib/supabase/database.types.ts`, `lib/backup/format.ts`, `supabase/migrations/*`, `lib/relations.ts` | all | opus |
| `finance-engine` | `lib/finance/**` (new), `lib/money.ts`, `lib/balances.ts`, `lib/transactions/**`, `lib/sms/**`, `lib/credit-cards.ts`, `lib/card-bills.ts`, `components/money/sms-sync-provider.tsx`, `tests/{finance,transactions,sms}/**` | all | opus |
| `design-system` | `components/finance/**`, `components/brand/**`, `lib/logos/**`, `public/logos/**`, `components/common/*` (shared primitives), `components/cards/{payment-card,card-back,bank-mark,card-network-mark}.tsx`, `app/globals.css` (tokens only) | all | sonnet |
| `accounts-ui` | `app/(app)/{bank-accounts,debit-cards,credit-cards}/**`, `components/{bank-accounts,debit-cards,credit-cards}/**`, remaining `components/cards/**` | kit | sonnet |
| `money-ui` | `app/(app)/(dashboard)/**`, `app/(app)/money/**`, `app/(app)/notes/dates/**`, `components/dashboard/**`, `components/money/**` (except the SMS provider), `components/important-dates/**`, `components/reminders/**`, `lib/important-dates.ts`, `lib/reminders/**` | finance | sonnet |
| `vault-ui` | `app/(app)/{documents,vehicle,shared}/**`, `components/{documents,vehicles,files,shared}/**`, `components/scanner/**` (new), `lib/pdf/**` (new), `lib/document-types.ts`, `lib/vehicles.ts`, `lib/nav.ts` (Shared entry only, W3) | kit | sonnet |
| `credentials-ui` | `app/(app)/{passwords,emails-mobile}/**`, `components/{passwords,contacts}/**`, `components/auth/password-input.tsx`, `lib/credentials.ts` | kit, logos | sonnet |
| `settings-ui` | `app/(app)/settings/**`, `components/settings/**`, `components/lock/**`, `components/account/**`, `lib/vault/**` (lock fix only) | all | opus (lock is security) |
| `app-health` | `lib/migrations/**` (new), `lib/diagnostics/**` (new), `components/about/**` (new), `app/(app)/error.tsx`, `app/global-error.tsx`, `instrumentation-client.ts` | all | sonnet |
| `android-native` | `android/**`, `lib/native/**`, `lib/widgets/**` (new), `capacitor.config.ts`, `scripts/sync-android-apk.mjs` | all | opus |
| `platform-ota` | `lib/ota/**`, `lib/pwa/**`, `public/sw.js`, `components/ota/**`, `components/settings/app-update.tsx` (W5 only, handed over by settings-ui), `app/ota/**`, `ota.config.json` | all | sonnet |
| `qa-reviewer` | none (read-only). Runs tests, typecheck, lint and browser checks at 375/768/1280 in light and dark | all | opus |

---

## 7. Execution waves (phase by phase)

Each wave ends with a **gate** run by qa-reviewer:
- `npm run typecheck`, `npm run lint`, `npm test`
- browser check of changed screens at 375/768/1280 in light and dark
- a finance-invariant review where money changed
- a requirement checklist for the wave's IDs

Then the orchestrator reports to you before the next wave starts.

| Wave | Phase | Parallel tracks | Needs from you |
|---|---|---|---|
| **W0 Contracts** | prep | foundation-architect, sequential: types additions, `commit()`, `getFinancialSummary` signature + tests, logo registry API stub | OK on §3 |
| **W1** | 1 Core | (a) design-system kit + logos → (b) accounts-ui bank/debit/credit · (c) money-ui dashboard 3 stats + quick actions + money reorder · (d) finance-engine summary correctness | Q4 |
| **W2** | 2 Financial | (a) foundation: `debts` migration + data migration · (b) finance-engine postTransaction, salary, PF, debts, SMS fixes → (c) money-ui salary UI, Mark as Received, Bills & Dates integration, recharge | Q5, Q6, run `supabase db push` |
| **W3** | 3 Vault | (a) vault-ui documents, scanner, PDF, vehicles ∥ (b) credentials-ui logos, eye fix, Email & Mobile | — |
| **W4** | 4 Settings | (a) settings-ui restructure, profile pic, security, data & offline, lock fix ∥ (b) app-health migrations + error logs | Q2, help reproducing the double prompt |
| **W5** | 5 Platform | (a) android-native widgets + APK updater ∥ (b) platform-ota in-app build fetch → (c) qa-reviewer global UX audit + fix list routed to owners | Q1, Q3, a device for the widget test, a new APK build |

Risk controls:
- Data migrations are never run automatically.
- Every new field is optional.
- Backups from before RomOS must restore (a fixture test is added in W0).
- The SMS fixes ship with a replay test using recorded fixtures.
- Lock changes get a security review (`/security-review`) before merge.

---

## 8. Claude Code agent definitions (drafts → `.claude/agents/<name>.md` after approval)

Common rules block (included in every agent):
```
- Source of truth: docs/ROMOS_SCREEN_REQUIREMENTS.md; plan: docs/romos/IMPLEMENTATION_PLAN.md.
  Work only on the requirement IDs in your brief. Never drop, simplify or reinterpret a requirement:
  if unclear, stop and report.
- Edit only files you own (plan §6). Need a change elsewhere? Stop and return a contract change request.
- Follow CLAUDE.md and AGENTS.md (Next 16 docs in node_modules/next/dist/docs). Load the UI skills listed there before UI work.
- Never change auth, encryption, sync, schemas, routes, deep links or Capacitor plugins unless your brief says so.
- All money movement goes through lib/finance postTransaction/commit; all totals through getFinancialSummary.
- New fields optional, backward compatible; no new dependencies unless approved in the plan.
- Never read .env files or print secrets. No commits, pushes or migrations applied.
- Before returning: run typecheck and the vitest files for your area; report what passed, what wasn't checked, and the IDs done.
```

```markdown
---
name: foundation-architect
description: Owns shared domain types, vault store contracts, sync/backup collection lists and Supabase migrations for RomOS. Use for any change to lib/types.ts, vault-store, collections or schema.
tools: Read, Grep, Glob, Edit, Write, Bash
model: opus
---
You keep RomOS contracts stable. Make only additive, optional type changes; add store actions (commit) without
changing existing ones; write migrations as new files that pass scripts/check-migrations.mjs; add a backup-fixture
test proving old backups restore. Never apply migrations. <common rules>
```
```markdown
---
name: finance-engine
description: Owns RomOS money logic - postTransaction/commit, getFinancialSummary, salary, PF, debts, card bill dates and SMS sync. Use for any balance, total or transaction change.
tools: Read, Grep, Glob, Edit, Write, Bash
model: opus
---
Pure, tested functions first. Every posting is idempotent (deterministic ids), paise-safe, reversible, and keeps assets and
liabilities apart. PF is never added to a bank balance. SMS writes go through the pending-aware path. Write tests for every
invariant before UI uses it. <common rules>
```
```markdown
---
name: design-system
description: Owns the RomOS shared financial card kit (FaceShell, FlipCard, AccountDetail template, sections), BrandLogo and the logo registry. Use before any account, card, wallet, document or password redesign.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Extract from existing duplicated code (bank-account-card, payment-card, card-back, detail panels); don't invent new styles.
Theme tokens only, Manrope/Geist Mono, rounded-xl panels, functional 150-250ms motion with reduced-motion support, AA in both
themes. Logos are bundled locally with a monogram fallback. <common rules>
```
```markdown
---
name: accounts-ui
description: Rebuilds Bank Accounts, Debit Cards and Credit Cards screens on the shared kit (flip, AccountDetail, logos, network filters, dues). Use for RomOS sections 6-8.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Configure the shared kit; do not fork it. Keep ?id and ?new=1 deep links, reveal via useCardReveal and MaskedValue, copy via use-copy.
Check 375/768/1280 light and dark. <common rules>
```
```markdown
---
name: money-ui
description: Builds RomOS Dashboard, Money page (category reorder), Bills & Dates (salary, money owed, recharge) UI on top of finance-engine APIs.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Never compute money in components - call getFinancialSummary/postTransaction. Amounts follow useShowAmounts. Deletes use Undo toasts.
Forms use FormOverlay/FormField. <common rules>
```
```markdown
---
name: vault-ui
description: Builds RomOS Documents (pin, missing info, scanner, image to PDF, sharing entry) and Vehicle document access.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Files stay encrypted through lib/files uploadAttachment. Scanner and PDF writer must work offline with no new dependency.
Do not move vehicle data. <common rules>
```
```markdown
---
name: credentials-ui
description: Builds RomOS Passwords (brand logos, eye-button fix) and Email & Mobile linked-password view and View in Passwords shortcut.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Never copy a password into a contact; reveal through actions.reveal. Fix the eye button at its root cause (translate conflict) and
add a regression test. <common rules>
```
```markdown
---
name: settings-ui
description: Restructures RomOS Settings (Profile picture, Security incl. privacy, Data & Offline, cleanup) and fixes the double lock prompt.
tools: Read, Grep, Glob, Edit, Write, Bash
model: opus
---
Lock work: reproduce first, fix the root cause, keep VaultGate as the only gate, never weaken auto-lock or stay-unlocked rules.
Flag every lock change for /security-review. <common rules>
```
```markdown
---
name: app-health
description: Builds RomOS About migrations registry/UI and the device-local error log.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Migrations never run silently; each apply is confirmed, idempotent and recorded. Error log: errors only, redacted, capped, local,
clearable. <common rules>
```
```markdown
---
name: android-native
description: Builds RomOS Android home-screen widgets (bank balance, card dues) and the native APK update path.
tools: Read, Grep, Glob, Edit, Write, Bash
model: opus
---
Widgets read only the opt-in snapshot; amounts hidden by default; respect privacy mode; FLAG_SECURE stays. Bump NATIVE_API when the
web side needs new native capability. Never sign or publish builds. <common rules>
```
```markdown
---
name: platform-ota
description: Owns RomOS OTA/service worker and the in-app update screen.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Preserve the confirmed-bundle, minNativeApi and rollback behaviour; change lib/pwa/sw-rules.ts and public/sw.js together; keep tests/ota green.
<common rules>
```
```markdown
---
name: qa-reviewer
description: Read-only RomOS wave gate - runs typecheck, lint, tests and browser checks, verifies requirement IDs and finance invariants.
tools: Read, Grep, Glob, Bash
model: opus
---
Do not edit files. Report per requirement ID: done / partial / missing, with evidence. Report failures with output. Check 375/768/1280
in light and dark for changed screens.
```

Project instructions: after approval, add a short "RomOS work" section to `CLAUDE.md` that points to this plan, the ownership table and the common rules.

---

## 9. Wave log

### W0 Contracts: done 2026-12-14
- Gate: typecheck ✔, lint ✔, `npm test` 166 files / 1907 tests ✔. Build not run.
- `lib/types.ts`: optional fields and standalone types from §3.1 added (Transaction kind/idempotencyKey/pf/links, SalaryConfig, Reminder salary/recharge/debtId, Debt + DebtDirection as types only, pinnedAt, derivedFrom, avatarFileId, Holding.pf, MoneyCategoryId, moneyOrder, migrationsApplied).
- Store: `actions.commit(saves)` checks the whole batch first, emits once, adds no automatic balance logs. Outbox writes are queued in order but are **not** one DB transaction (a batch enqueue would need `lib/sync/engine.ts` + `local-db.ts`).
- `getFinancialSummary` in `lib/money.ts` matches today's numbers; receivables/pf = 0 until W2.
- Tests: `tests/store/vault-store-commit.test.ts`, `tests/store/vault-commit-pending.test.tsx`, `tests/backup/current-format.test.ts`, `tests/finance/financial-summary.test.ts`.

Open items carried forward:
- **W2 decision (finance-engine + orchestrator):** on Android, `commit` currently refuses a batch when a money item has pending queue entries. Options: (a) keep refusal, (b) route through the pending queue, (c) fold pending into the store first, (d) postTransaction reads base state. §3.2 "pending-aware" points to (b) or (c).
- **Exhaustive unions (W1/W2):** `BankId` → `lib/banks.ts:25` (+ `credit-card-form-sheet.tsx:298`); `CardNetwork` must grow with `CardNetworkId` in `lib/validation/card.ts:4,6,13`, `lib/cards.ts:14,16`, `card-network-mark.tsx:10-27`, `card-network-field.tsx:21`; `HoldingKind` → `lib/money.ts:28,70`.
- **Name clash:** `MoneyCategoryId` exists in both `lib/money.ts:30` (summary categories) and `lib/types.ts` (Money page order). finance-engine renames the `lib/money.ts` one in W1.
- **money-ui W1:** `money-owed-section.tsx:99` float sum → use `getFinancialSummary().personalDebts`.
- `Debt` shape chosen: `{id, direction, counterparty, amount, dueDate?, settledAt?, note?, createdAt, updatedAt}`; revisit in W2.

### W1 Core: built 2026-12-14
- Dashboard, Money page, shared kit, logos, bank/debit/credit screens built. Full suite, typecheck and lint passed before the last layout fixes; browser-checked on sample data via the dev-only `app/s/zz-romos-harness` (remove at the end).
- Missing logos (monogram for now): see `tests/validation/logos-coverage.test.ts`.

### Change of process (user, 2026-12-14): build first, test after
- Remaining waves run in parallel with light checks only (typecheck + own tests). Full testing starts only after the user approves. Full suite, build, browser checks, independent review (incl. the unfinished W1 review) and `/security-review` of lock, migration and widget changes happen once at the end.
- Android pending decision: settle (replay) the pending queue first, then post; `commit` keeps its refusal as the safety net.

### W2-W5: built 2026-12-14, awaiting the user's approval for full testing
- All nine agents finished; typecheck and lint run on the combined tree. Not run on the combined tree: full suite, `next build`, browser checks, reviews. Java (widgets, updater) never compiled: no Android SDK here.
- Integration by orchestrator: WidgetSync mounted; widgets cleared on sign-out and wipe; `/shared` kept in the offline shell; logError in sync, SMS, backup, restore, update; schema status shows "unknown" without CLI history.
- Full-testing list: each agent's "Test later" items; unfinished W1 review; `/security-review` of lock (esp. `regenerateRecoveryKey` + Stay Unlocked), migrations RPC, widgets, updater; devices on an old version skip `debts` rows (`lib/sync/engine.ts`); remove `app/s/zz-romos-harness`.
- Release order: backup → `supabase db push` (20261214000100, 20261214000200; first confirm the project has CLI migration history) → deploy → update every device → move Money Owed in About.

### Full testing and engineering audit: done 2026-12-14
- Full suite 200 files / 2,403 tests, typecheck, lint and production build passed on the final tree. Dev-only `zz-romos-harness` removed.
- Results, known limits and the go-live steps: `docs/romos/FINAL_REPORT.md`.
