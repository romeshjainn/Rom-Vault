# Security Audit

Static review of selected files + header probe. **Not a penetration test.** Nothing was executed against authenticated endpoints. Only claims backed by code are marked implemented.

## Implemented (verified in code) **[V]**
| Area | Evidence |
|---|---|
| Server session gate | `proxy.ts` + `lib/auth/routes.ts`: all non-bypass paths need a Supabase user; API → 401 JSON; `no-store` on redirects |
| Single owner | migration `…_single_owner.sql`, `lib/auth/owner.ts` |
| Master password | min 12, max 1024 chars, strength check for < 16 (`lib/vault/policy.ts`) |
| Key derivation | Argon2id, 64 MiB / 3 iter / p=1 default; parameter bounds enforced (`lib/crypto/kdf.ts`, `KDF_LIMITS`) |
| Client-side encryption | Items synced as `envelope`; attachments encrypted with wrapped keys (`wrappedKey`); backups have MAC (`lib/backup/mac.ts`) |
| Recovery key | create/regenerate/unlock flows (`components/lock/*`, settings dialog) |
| Auto-lock | idle + on-hide with grace (`lib/vault/auto-lock.ts`); preference `autoLockMinutes` |
| Brute-force | backoff (`lib/vault/backoff.ts`, `use-retry-countdown`); DB rate-limits migration |
| Local storage | IndexedDB (`vault-local` DB, outbox, attachments); device key in IDB (`vault-device-key`); "Encrypted device cache" referenced in sync engine; `localStorage` holds only flags/ids (markers, offline flag, OTA record) |
| Clipboard | auto-clear after 30 s if unchanged (`lib/use-copy.ts`) |
| Masking | `maskByDefault` preference; privacy toggle; amounts hide toggle |
| Headers | CSP, XFO DENY, nosniff, strict Referrer-Policy, Permissions-Policy, COOP/CORP, HSTS in prod **[R: CSP and XFO observed on `/login`]** |
| Sessions/devices | `sessions_security_epoch` migration, sessions panel, device registry, wipe-device-data, security activity |
| RLS | `enable row level security` present in 5 migrations (core, shares/devices, rate limits, sessions, single owner) — policies themselves not reviewed |
| Shares | 32-byte random token, optional password, expiry, revoke, noindex viewer |

## Not found in code **[V: grep]**
- Biometric / WebAuthn unlock.
- TOTP/2FA secret storage or account 2FA.
- Breach-database checking.
- Screenshot/screen-recording protection (Android `FLAG_SECURE`) — not searched in `android/`; **unknown**.

## Issues & risks
| ID | Severity | Finding |
|---|---|---|
| S1 | Low | Test harness routes `/s/zz-cc-harness`, `/s/zz-docs-harness` live under the auth-bypassing `/s` prefix but return `notFound()` unless `NODE_ENV === "development"` **[V]**. Delete when unused. |
| S2 | Medium | CSP allows `'unsafe-inline'` scripts (and `'wasm-unsafe-eval'`); `'unsafe-eval'` only in dev. XSS mitigation is weaker than a nonce CSP. |
| S3 | Medium | `permissions-policy` allows `clipboard-read=(self)` — needed for clear-if-unchanged, but increases surface if XSS occurs. |
| S4 | Medium | Clipboard clearing is best-effort: without clipboard-read permission it cannot compare contents and falls back to a blind clear (skipped if the app marked the entry `dirty`); it may fail silently on some browsers/Android WebView. |
| S5 | Resolved | Share URL is built as `/s/<token>#k=<key>` (`lib/sharing/token.ts:58`) and the viewer reads `window.location.hash` (`share-viewer.tsx:83`), so the decryption key stays in the fragment and is not sent to the server **[V]**. Anyone holding the full link can decrypt; the optional share password is the second factor. |
| S6 | Low | `localStorage` flags reveal vault existence/user id markers (`vault:device-key:<userId>`). Low impact, but not secret. |
| S7 | Low | Sample-data seeding writes fake records into a real vault. |
| S8 | Info | No backup recency tracking → data-loss risk if device is lost. |
| S9 | Info | RLS and grants reviewed across all migrations **[V]**: user tables use `user_id = auth.uid()` policies (re-created in `sessions_security_epoch` to also require an active session); storage policies scope objects to `attachments/<uid>/…` (`storage.foldername(name)[1] = auth.uid()`, single folder level enforced on insert/update) and `vault_shares_*`; `rate_limits`, `vault_owner` and purge/maintenance functions are revoked from `anon`/`authenticated` and granted only to `service_role`; `security_events` is select-only for users with inserts via a function; device writes are column-restricted with server-stamped `revoked_at`. `anon` has all table/function privileges revoked. `/api/cron/cleanup` bypasses the session proxy but requires a bearer secret. |

**Remaining review:** the `holdings_collection` and `reminders_collection` migrations (not read) and live behaviour of RLS (requires a running Supabase; not tested). Verification: `tsc` 0 errors, `eslint` 0 errors / 9 warnings, `vitest` 1760/1760 passing.

## UX/visual improvements are tracked separately
See `design/` and `pages/`.
