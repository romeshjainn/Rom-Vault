> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Product Overview — what exists today

## Reality check **[V]**
`CLAUDE.md` describes a UI-only mock-data app. The code is a **full-stack, encrypted, offline-capable app**:

| Capability | Evidence |
|---|---|
| Supabase auth + owner-only login | `proxy.ts`, `app/(auth)`, `lib/auth/*` |
| Master password, Argon2id KDF, recovery key, auto-lock | `lib/crypto/kdf.ts`, `lib/vault/*`, `components/lock/*` |
| Encrypted envelopes synced to Postgres, local IndexedDB cache + outbox | `lib/sync/*`, `supabase/migrations/*` |
| Encrypted attachments (PDF/images) with preview, upload queue | `lib/files/*`, `components/files/*` |
| Share links with token, optional password, expiry, revoke, activity | `app/api/shares/*`, `app/s/[token]`, `lib/sharing/*` |
| Encrypted `.vaultbackup` export/restore | `lib/backup/*` |
| Local notifications (card-bill reminders) on Android | `lib/reminders/native.ts`, `@capacitor/local-notifications` |
| SMS-based balance sync (Android) | `lib/sms/*`, `components/money/sms-sync-*` |
| OCR card scan (onnxruntime-web) | `lib/card-scan`, `components/cards/card-scanner*` |
| OTA updates, PWA service worker | `lib/ota/*`, `lib/pwa/*`, `app/ota/manifest.json` |
| ~148 test files (vitest) | `tests/`, `lib/**/*.test.ts` |

## Modules and routes
Navigation groups come from `lib/nav.ts`:

| Group | Module | Route |
|---|---|---|
| Start | Home | `/` |
| Documents & notes | Documents | `/documents` |
| | Bills & Dates | `/notes/dates` |
| | Vehicles | `/vehicle` |
| | Shared Documents | `/shared` |
| | Notes | `/notes` |
| Money & cards | Money | `/money` (+ `/money/update`) |
| | Bank Accounts | `/bank-accounts` |
| | Debit Cards | `/debit-cards` |
| | Credit Cards | `/credit-cards` |
| Sign-in & contacts | Passwords | `/passwords` |
| | Emails & Mobile | `/emails-mobile` |
| — | Settings (8 sections) | `/settings/[section]` |

Mobile bottom bar shows only Home, Documents, Cards, Passwords + Add + Menu **[V]** (`bottom-tab-bar.tsx`).

## How modules relate today **[V]**
- Debit card → bank account via `accountId`; credit card → autopay account via `autopayAccountId`.
- Passwords/bank accounts → contacts (email/phone) via `contactId`, `emailId`, `mobileId`.
- Generic `links?: ItemRef[]` on documents, vehicles, bank accounts, debit/credit cards, credentials, notes, contacts (`lib/relations.ts`, `components/relations/*`).
- Money page aggregates bank accounts + holdings + credit-card outstanding (`lib/money.ts`).
- Documents ↔ shares; vehicles carry their own document list (separate from `/documents`).

## Disconnected / redundant
- Vehicle documents are a parallel store to Documents; a vehicle RC/insurance can exist in both.
- `/investments-wallets` is a legacy redirect to `/money`.
- Bills live in two places: credit-card statements (`card-bills.ts`) and reminders with `bill` (`important-dates.ts`).
- Reminders have no `links` field; a bill cannot point to the card/document it belongs to.
