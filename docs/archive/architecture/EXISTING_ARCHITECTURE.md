> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Existing Architecture

## Stack **[V: package.json]**
Next.js `^16.4.6` (App Router, `cacheComponents`, partial prefetching), React `^19.3.1`, TypeScript `^6.0.3`, Tailwind `^4.3.5`, shadcn + radix-ui, Supabase (`@supabase/ssr`, `supabase-js`), zod 4, idb, hash-wasm (Argon2), onnxruntime-web (OCR), pdfjs-dist, Capacitor 9 (Android, local notifications), motion, sonner, vaul, cmdk. Tests: vitest 5 + jsdom + fake-indexeddb + PGlite. Note: `yarn.lock` and `package-lock.json` both exist.

## Layers
```
app/                      routes
  (auth)/login            guest-only
  (app)/…                 protected shell (vault gate, nav, search)
  s/[token]               public share viewer
  api/{health,shares,cron/cleanup}, ota/manifest.json
proxy.ts                  Supabase session check, redirects, 401 for API
components/<feature>/     UI per module (documents, passwords, vehicles, …)
lib/                      domain + infrastructure
  vault-store(.tsx|-core) in-memory state + actions  (central store)
  crypto/                 Argon2id KDF, AEAD, keys, password generator
  vault/                  session, keyring, auto-lock, backoff, device key store
  sync/                   IndexedDB local DB, outbox, conflict, engine
  files/                  encrypted attachments, upload queue, cache
  sharing/                token, bundle, server handlers
  backup/                 .vaultbackup create/restore (MAC)
  sms/ reminders/ ota/ pwa/ native/ card-scan/
supabase/migrations/      9 migrations (core, attachments/shares/devices, storage, rate limits, sessions epoch, quota, single owner, holdings, reminders)
android/ native-shell/    Capacitor shell
src/                      app/ core/ design-data/ design-system/ features/ pwa/ shared/  (relationship to root dirs unclear)
```

## Data flow **[V]**
Unlock (master password → Argon2id → keyring) → vault state decrypted in memory → UI reads via `useVault()` / selectors → mutations through `vault.actions.save` → encrypted envelopes written to local IndexedDB outbox → sync engine pushes envelopes via Supabase RPC with revision/conflict handling (`p_envelope`, `server_envelope`).

## Routing & auth
`classifyPath` → bypass (`/s`, `/api/cron`, health, OTA manifest, `/api/shares/access`), guest (`/login`), protected API (401), protected (redirect to login with `next`). Server actions bypass redirect. 8 s timeouts with claims fallback.

## Security headers
`next.config.ts` → `securityHeaderRules`: CSP, XFO DENY, nosniff, Referrer-Policy, restrictive Permissions-Policy, COOP/CORP same-origin, HSTS (prod), build headers.

## Conventions
Server components by default; `PageProps<'/route'>` with awaited `searchParams`; deep links `?id=`, `?new=1`. Each module page is a thin server wrapper that renders a client `*View`.

## Observations
- Documentation (`CLAUDE.md`) says no backend: stale.
- Largest views: documents (500), passwords (395), notes (325), contacts (324).
- 14 route folders have `loading.tsx`; `error.tsx`, `not-found.tsx`, `global-error.tsx` exist.
