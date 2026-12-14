# Vault

A personal, single-user vault for documents, identity cards, vehicle papers, bank accounts, cards, passwords, bills and money. Everything is encrypted on your device before it is stored, so the server only ever holds ciphertext.

**Find anything in seconds, and feel safe doing it.**

## What it does

- **Stores what matters:** documents, identity cards, vehicle documents, bank accounts, debit and credit cards, passwords, emails and mobile numbers.
- **Tracks money:** balances, transactions, bills and due dates, salary, PF, money owed, cash, wallets and investments.
- **Encrypts on the device:** a master password unlocks the vault, with a recovery key and optional remote recovery.
- **Works offline:** an encrypted copy lives on the device and syncs when you're back online.
- **Backs itself up:** export an encrypted `.vaultbackup` file yourself, plus a nightly encrypted database backup.
- **Shares safely:** share links that expire and can be revoked, with an optional password and view limit.
- **Runs everywhere:** installable web app (PWA) and an Android app with fingerprint unlock, SMS sync, reminders and home-screen widgets.

Built with Next.js 16, React 19, TypeScript, Tailwind CSS v4 and shadcn/ui, on Supabase, with Capacitor for Android. The web app is hosted on Vercel.

## Quick start

This gets Vault running on your computer in about 15 minutes. For the complete walkthrough, including rescuing old data, going online, backups and Android, follow **[SETUP.md](SETUP.md)**.

### Before you start

| You need | Get it from |
|---|---|
| Node.js 24 | <https://nodejs.org> |
| Git | <https://git-scm.com/downloads> |
| A Supabase account | <https://supabase.com> |

Use **npm only**. `package-lock.json` is the single lockfile for local work, CI and Vercel.

### 1. Get the code

```powershell
git clone https://github.com/romeshjainn/Rom-Vault.git
cd Rom-Vault
npm ci
```

### 2. Create a Supabase project

1. Open <https://supabase.com/dashboard/new> and create a project.
2. Save the **database password** somewhere safe.
3. Note the **project ref**: the 20 letters in `https://supabase.com/dashboard/project/<project-ref>`.

### 3. Create the database

The files in `supabase/migrations/` create every table, security rule and storage bucket. Don't create anything by hand.

```powershell
npx supabase@latest login
npx supabase@latest link --project-ref <project-ref>
npx supabase@latest db push --remote --dry-run
npx supabase@latest db push --remote
```

The dry run only lists what would run; it should show all 13 files. **Don't leave out `--remote`**, or the command looks for a database on your own computer.

Then, in the Supabase dashboard, under Authentication, turn **off** "Allow new users to sign up". Don't create a user by hand: Vault creates its single account at your first sign-in.

### 4. Fill in `.env.local`

```powershell
Copy-Item .env.example .env.local
```

On macOS or Linux: `cp .env.example .env.local`.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Settings > API Keys > Publishable key |
| `SUPABASE_SECRET_KEY` | Same page > Secret key. Never share it |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |
| `CRON_SECRET` | A generated secret (command below) |
| `SHARE_IP_SALT` | Another generated secret |
| `INITIAL_PASSWORD` | A temporary password, at least 8 characters, for the first sign-in |

Generate a secret. Run it once per variable:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`.env.local` is ignored by git. Never commit real values.

### 5. Run it

```powershell
npx next typegen
npm run dev
```

1. Open <http://localhost:3000>.
2. Sign in with the temporary `INITIAL_PASSWORD`.
3. Choose your **master password** (at least 12 characters).
4. Save the **recovery key** Vault shows you, on paper or somewhere else safe.

> Lose both the master password and the recovery key, and nobody can open your vault.

The temporary password stops working after this, so you can empty `INITIAL_PASSWORD`.

**Next:** put it online, turn on backups and build the Android app with [SETUP.md](SETUP.md), steps 8 to 10.

## Environment variables

The required ones are in [step 4](#4-fill-in-envlocal). Set the same names in Vercel, with `NEXT_PUBLIC_SITE_URL` as your `https://` address. `.env.example` explains each one, and [env.md](env.md) has the detail.

Optional:

| Name | When |
|---|---|
| `RECOVERY_PEPPER` | Turns on remote recovery. A generated secret. Never change it afterwards |
| `RECOVERY_TIME_ZONE` | Time zone for the recovery sign-in code. Default `Asia/Kolkata` |
| `VAULT_APP_URL` | Only with your own domain. Set it in the terminal before `npx cap sync android` |

GitHub secrets are separate: signing keys are listed in [RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md), database backup keys in [OPERATIONS.md](docs/OPERATIONS.md). With your own domain, also set the `OTA_ORIGIN` GitHub variable. `.env.example` ends with the full checklist.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app at <http://localhost:3000> |
| `npx next typegen` | Generate route types. Run once on a fresh checkout |
| `npm run typecheck` | Check types |
| `npm run lint` | Lint |
| `npm test` | Run the test suite |
| `npm run build` | Production build |

On a slow computer use `npx vitest run --maxWorkers=2`; otherwise some test files may fail to start.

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

## Deploy

1. Export a backup from Settings > Data & Offline.
2. If there are new files in `supabase/migrations/`, apply them first. Follow [DATABASE.md](docs/romos/DATABASE.md).
3. Merge to `main`. Vercel deploys the web app, and phones pick it up as an update.
4. If native code changed, GitHub Actions builds and publishes a new APK, once signing is set up.

First deploy? See [SETUP.md, step 8](SETUP.md#8-put-it-online-with-vercel). Check it afterwards: `https://<your address>/api/health` shows `"ok":true`.

## Android app

The Android app opens your deployed website inside an app, so put the website online first. It is built and signed by GitHub Actions and published as `rom-vault.apk` on the GitHub release page.

Setup: [SETUP.md, step 10](SETUP.md#10-android-app). Releases and signing: [RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md).

## Troubleshooting

| Problem | Try |
|---|---|
| Setup or sign-in errors | [SETUP.md, Something not working?](SETUP.md#something-not-working) |
| Phone still shows the old version | Settings > About, check for updates, then restart the app |
| An update failed or the app went back a version | [OTA.md](docs/romos/OTA.md), Troubleshooting |
| About shows "Unknown" for database updates | The migration history can't be read. See [DATABASE.md](docs/romos/DATABASE.md) |
| Something went wrong and you don't know what | Settings > About > Error log. Personal details are removed, but read it before sharing |
| A test file "failed to start" | Run it again with `--maxWorkers=2` |

## Guides

| Topic | Guide |
|---|---|
| **Set up from nothing** | [SETUP.md](SETUP.md) |
| Environment variables | [env.md](env.md) |
| Database, local stores, migrations | [docs/romos/DATABASE.md](docs/romos/DATABASE.md) |
| Web updates, rollback, previews | [docs/romos/OTA.md](docs/romos/OTA.md) |
| GitHub Actions, signing, Android releases | [docs/romos/RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md) |
| Backups, restores, incidents | [docs/OPERATIONS.md](docs/OPERATIONS.md) |
| Requirements | [docs/ROMOS_SCREEN_REQUIREMENTS.md](docs/ROMOS_SCREEN_REQUIREMENTS.md) |

The other folders in `docs/` are a snapshot from 6 December 2026 and may be out of date.
