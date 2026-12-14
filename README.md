# Vault

A personal, single-user vault for documents, cards, bank accounts, passwords, bills and money. Everything is encrypted on the device before it is stored.

## How it fits together

| Part | What it does |
|---|---|
| Next.js app (`app/`, `components/`) | All screens. Deployed to Vercel from `main` |
| `lib/vault/`, `lib/crypto/` | Master password, lock and encryption. The server only ever sees ciphertext |
| `lib/vault-store*`, `lib/sync/` | Items in memory, the offline copy in IndexedDB, and sync with Supabase |
| `lib/finance/`, `lib/money.ts` | Every money movement and every total |
| Supabase (`supabase/migrations/`) | Sign-in, encrypted items and files |
| `public/sw.js`, `lib/ota/`, `lib/pwa/` | Offline use and over-the-air web updates with rollback |
| `android/`, `native-shell/` | The Android app: loads the deployed web app, adds fingerprint, SMS, reminders, widgets and the APK updater |

Folder map and coding rules: [CLAUDE.md](CLAUDE.md).

## Guides

| Topic | Guide |
|---|---|
| Database, local stores, migrations | [docs/romos/DATABASE.md](docs/romos/DATABASE.md) |
| Web updates, rollback, previews | [docs/romos/OTA.md](docs/romos/OTA.md) |
| GitHub Actions, signing, Android releases | [docs/romos/RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md) |
| Backups, restores, incidents | [docs/OPERATIONS.md](docs/OPERATIONS.md) |
| Requirements | [docs/ROMOS_SCREEN_REQUIREMENTS.md](docs/ROMOS_SCREEN_REQUIREMENTS.md) |

The other folders in `docs/` are a snapshot from 6 December 2026 and may be out of date.

## Run it

```bash
npm ci
cp .env.example .env.local   # fill in the values
npx next typegen
npm run dev
```

Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. On a slow computer use `npx vitest run --maxWorkers=2`; otherwise some test files may fail to start.

Use npm only. `package-lock.json` is the single lockfile for local work, CI and Vercel.

## Environment variables

Set these in `.env.local` and in Vercel. `.env.example` explains each one.

| Name | Needed | Secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` | Yes | No |
| `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `SHARE_IP_SALT` | Yes | Yes |
| `RECOVERY_PEPPER` | For remote recovery. Never change it | Yes |
| `INITIAL_PASSWORD` | First sign-in only | Yes |
| `RECOVERY_TIME_ZONE` | No | No |
| `VAULT_APP_URL` | Only with your own domain. Set it in the terminal before `npx cap sync android` | No |

GitHub secrets are separate: signing keys are listed in RELEASING_ANDROID.md, database backup keys in OPERATIONS.md. With your own domain, also set the `OTA_ORIGIN` GitHub variable. `.env.example` ends with the full checklist.

## Deploy

1. Export a backup from Settings, Data & Offline.
2. If there are new files in `supabase/migrations/`, apply them first. Follow DATABASE.md.
3. Merge to `main`. Vercel deploys the web app, and phones pick it up as an update.
4. If native code changed, GitHub Actions builds and publishes a new APK, once signing is set up.

## Troubleshooting

| Problem | Try |
|---|---|
| Phone still shows the old version | Settings, About, check for updates, then restart the app |
| An update failed or the app went back a version | OTA.md, Troubleshooting |
| About shows "Unknown" for database updates | The migration history can't be read. See DATABASE.md |
| Something went wrong and you don't know what | Settings, About, Error log. Personal details are removed, but read it before sharing |
| A test file "failed to start" | Run it again with `--maxWorkers=2` |
