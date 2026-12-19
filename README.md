# Vault

**One private place for everything you keep losing track of.**

Passwords, ID cards, vehicle papers, bank accounts, cards, bill dates, salary and PF, all in one app, encrypted on your own device before anything is stored. Find anything in seconds, and feel safe doing it.

Vault is built for one person: you. You host your own copy, so your data lives in your own Supabase project and nobody else's.

---

## Why

Most of us keep our important stuff in ten different places: passwords in the browser, Aadhaar in the gallery, RC and insurance in a WhatsApp chat with ourselves, card due dates in our heads. Vault puts all of it in one place and reminds you before something runs out or falls due.

## What it does

**Keep everything in one place**
- Passwords, emails and mobile numbers, with each login linked to the email or number it uses, plus a password health check
- Documents and identity cards, with tags, pinning and preview
- A document scanner that uses your phone camera and turns photos into PDFs
- Vehicle documents, with a renewals strip for insurance, PUC and the rest
- Notes and contacts

**Keep track of money**
- Bank accounts, debit cards and credit cards, with card faces that flip
- Credit card bills, due dates and usage
- Salary, PF, investments, cash, wallets, and money you owe or are owed
- A dashboard showing what needs your attention: bills due this week, documents expiring soon
- One switch hides every amount when someone is looking over your shoulder

**Stay safe**
- **Encrypted on your device.** A master password unlocks the vault, and the server only ever stores ciphertext.
- A recovery key, plus optional remote recovery
- Sensitive values stay hidden until you reveal them, and copied passwords clear from the clipboard
- Share links that expire, can be revoked, and can carry a password and a view limit

**Work anywhere**
- **Works offline.** An encrypted copy lives on the device and syncs when you're back online.
- An installable web app (PWA) with over-the-air updates and rollback
- An Android app with fingerprint unlock, SMS sync, reminders and home-screen widgets
- Encrypted `.vaultbackup` exports, plus an optional nightly encrypted database backup

## Built with

Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Supabase · Capacitor (Android) · Vercel · Vitest

---

## Fork it and make it yours

Vault is designed to be self-hosted: **one fork = one owner = one vault.** Each copy gets its own Supabase project, and no data is shared between copies.

1. **Fork** this repo on GitHub (top-right **Fork** button).
2. Follow the [Quick start](#quick-start) below with **your fork's URL** and **your own Supabase project**.
3. To put it online, import your fork into [Vercel](https://vercel.com/new) ([SETUP.md, step 8](SETUP.md#8-put-it-online-with-vercel)).
4. If you want the Android app or over-the-air updates, change these to your own web address:

| Where | What to change |
|---|---|
| `capacitor.config.ts` | The default app address, or set `VAULT_APP_URL` before `npx cap sync android` |
| GitHub > Settings > Secrets and variables > Actions > **Variables** | Add `OTA_ORIGIN` with your `https://` address |
| GitHub > `android-release` environment | Your own signing key ([RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md)) |
| GitHub secrets for backups | Your own database and backup keys ([SETUP.md, step 9](SETUP.md#9-turn-on-the-nightly-backup)) |

Everything else (secrets, keys, site URL) comes from environment variables, so there's nothing else to hunt for in the code.

---

## Quick start

This gets Vault running on your computer in about 15 minutes. For the full walkthrough, including going online, backups and Android, see **[SETUP.md](SETUP.md)**.

### Before you start

| You need | Get it from |
|---|---|
| Node.js 24 | <https://nodejs.org> |
| Git | <https://git-scm.com/downloads> |
| A free Supabase account | <https://supabase.com> |

Use **npm only**. `package-lock.json` is the lockfile for local work, CI and Vercel.

### 1. Get the code

```bash
git clone https://github.com/<your-username>/Rom-Vault.git
cd Rom-Vault
npm ci
```

### 2. Create a Supabase project

1. Open <https://supabase.com/dashboard/new> and create a project.
2. Save the **database password** somewhere safe.
3. Note the **project ref**: the 20 letters in `https://supabase.com/dashboard/project/<project-ref>`.

### 3. Create the database

The files in `supabase/migrations/` create every table, security rule and storage bucket. Don't create anything by hand.

```bash
npx supabase@latest login
npx supabase@latest link --project-ref <project-ref>
npx supabase@latest db push --remote --dry-run
npx supabase@latest db push --remote
```

The dry run only lists what would run, and it should show every migration file. **Don't leave out `--remote`**, or the command looks for a database on your own computer.

Then go to Supabase > Authentication and turn **off** "Allow new users to sign up". Don't create a user yourself: Vault creates its single account the first time you sign in.

### 4. Fill in `.env.local`

```bash
cp .env.example .env.local        # PowerShell: Copy-Item .env.example .env.local
```

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Settings > API Keys > Publishable key |
| `SUPABASE_SECRET_KEY` | Same page > Secret key. Never share it |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |
| `CRON_SECRET` | A generated secret |
| `SHARE_IP_SALT` | Another generated secret |
| `INITIAL_PASSWORD` | A temporary password, at least 8 characters, for the first sign-in |

To generate a secret, run this once for each variable:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`.env.local` is ignored by git. Never commit real values.

### 5. Run it

```bash
npx next typegen
npm run dev
```

1. Open <http://localhost:3000>.
2. Sign in with your temporary `INITIAL_PASSWORD`.
3. Choose your **master password** (at least 12 characters).
4. Save the **recovery key** Vault shows you, on paper or somewhere else safe.

> ⚠️ If you lose both the master password and the recovery key, nobody can open your vault, including you. That's the point of encrypting on the device.

After this, the temporary password stops working and you can clear `INITIAL_PASSWORD`.

**Next:** put it online, turn on backups and build the Android app with [SETUP.md](SETUP.md), steps 8 to 10.

---

## Environment variables

The required ones are listed in [step 4](#4-fill-in-envlocal). In Vercel, set the same names, using your `https://` address for `NEXT_PUBLIC_SITE_URL`. `.env.example` explains each one.

Optional:

| Name | When |
|---|---|
| `RECOVERY_PEPPER` | Turns on remote recovery. A generated secret. Never change it afterwards |
| `RECOVERY_TIME_ZONE` | Time zone for the recovery sign-in code. Default `Asia/Kolkata` |
| `VAULT_APP_URL` | Your web address for the Android app. Set it before `npx cap sync android` |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app at <http://localhost:3000> |
| `npx next typegen` | Generate route types. Run once on a fresh checkout |
| `npm run typecheck` | Check types |
| `npm run lint` | Lint |
| `npm test` | Run the test suite |
| `npm run build` | Production build |

On a slow computer, use `npx vitest run --maxWorkers=2`.

## How it fits together

| Part | What it does |
|---|---|
| `app/`, `components/` | All screens. Deployed to Vercel from `main` |
| `lib/vault/`, `lib/crypto/` | Master password, lock and encryption. The server only ever sees ciphertext |
| `lib/vault-store*`, `lib/sync/` | Items in memory, the offline copy in IndexedDB, and sync with Supabase |
| `lib/finance/`, `lib/money.ts` | Every money movement and every total |
| `supabase/migrations/` | Sign-in, encrypted items and files |
| `public/sw.js`, `lib/ota/`, `lib/pwa/` | Offline use and over-the-air web updates with rollback |
| `android/`, `native-shell/` | The Android app: it loads the deployed web app and adds fingerprint unlock, SMS, reminders, widgets and an APK updater |

The folder map and coding rules are in [CLAUDE.md](CLAUDE.md).

## Deploying updates

1. Export a backup from Settings > Data & Offline.
2. If `supabase/migrations/` has new files, apply them first ([DATABASE.md](docs/romos/DATABASE.md)).
3. Merge to `main`. Vercel deploys the web app, and phones pick it up as an update.
4. If native code changed, GitHub Actions builds and publishes a new APK, once signing is set up.

To check a deploy, open `https://<your address>/api/health`. It should show `"ok":true`.

## Troubleshooting

| Problem | Try |
|---|---|
| Setup or sign-in errors | [SETUP.md, Something not working?](SETUP.md#something-not-working) |
| Phone still shows the old version | Settings > About, check for updates, then restart the app |
| An update failed or the app rolled back | [OTA.md](docs/romos/OTA.md), Troubleshooting |
| About shows "Unknown" for database updates | [DATABASE.md](docs/romos/DATABASE.md) |
| Something broke and you don't know what | Settings > About > Error log. Personal details are removed, but read it before you share it |
| A test file "failed to start" | Run it again with `--maxWorkers=2` |

## Guides

| Topic | Guide |
|---|---|
| **Set up from nothing** | [SETUP.md](SETUP.md) |
| Environment variables | [.env.example](.env.example) |
| Database and migrations | [docs/romos/DATABASE.md](docs/romos/DATABASE.md) |
| Web updates, rollback, previews | [docs/romos/OTA.md](docs/romos/OTA.md) |
| GitHub Actions, signing, Android releases | [docs/romos/RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md) |
| Backups, restores, incidents | [docs/OPERATIONS.md](docs/OPERATIONS.md) |
| Requirements | [docs/ROMOS_SCREEN_REQUIREMENTS.md](docs/ROMOS_SCREEN_REQUIREMENTS.md) |
