
# Vault setup guide

Set up Vault from nothing: a new Supabase project, the database, the keys, the website and the Android app. Allow about 45 minutes; Android is extra.

> This file is public on GitHub. **Never type a real key or password in here.**

## Order

1. [Rescue old data](#1-rescue-old-data-first) (only if you had a vault before)
2. [Install the tools](#2-install-the-tools)
3. [Create the Supabase project](#3-create-the-supabase-project)
4. [Create the database tables](#4-create-the-database-tables-migrations)
5. [Check the Supabase settings](#5-check-the-supabase-settings)
6. [Fill in `.env.local`](#6-fill-in-envlocal)
7. [Run it and create your vault](#7-run-it-and-create-your-vault)
8. [Put it online with Vercel](#8-put-it-online-with-vercel)
9. [Turn on the nightly backup](#9-turn-on-the-nightly-backup)
10. [Android app](#10-android-app)
11. [Final checklist](#11-final-checklist)

---

## 1. Rescue old data first

Skip this if your old vault had nothing you need.

Supabase can't recover a deleted project. Your data can only come from:

- **A `.vaultbackup` file** you exported earlier. Look in Downloads, Drive and email. You also need the master password from that time.
- **A device that still has an offline copy:** the Android app, or a browser where you turned on offline use.

If a device may have a copy, do this before anything else:

1. Turn on airplane mode on it. If the old app meets the new server, it can treat the session as ended and erase its copy.
2. **Don't** sign out, tap "Sign in again", uninstall, clear app storage or clear browser data.
3. Open Vault offline, unlock it and check that your items are there.
4. Write down anything you can't lose. **Export backup doesn't work offline**, because it reads from the server.

---

## 2. Install the tools

| Tool | Get it from |
|---|---|
| Node.js 24 | <https://nodejs.org> |
| Git | <https://git-scm.com/downloads> |

Then in PowerShell:

```powershell
git clone https://github.com/romeshjainn/Rom-Vault.git
cd Rom-Vault
npm ci
```

Already have the folder? Open it and run only `npm ci`. Use npm, not yarn or pnpm.

You also need accounts on [Supabase](https://supabase.com), [Vercel](https://vercel.com) and [GitHub](https://github.com).

---

## 3. Create the Supabase project

1. Open <https://supabase.com/dashboard/new>.
2. Name it, for example `vault`.
3. Create a **database password** and save it in a safe place. You need it in steps 4 and 9.
4. Choose the region nearest to you, for example Mumbai.
5. If it offers a **Data API** option, leave it on. The app needs it.
6. Create the project and wait until it's ready.

Note the **project ref**: the 20 letters in the address, `https://supabase.com/dashboard/project/<project-ref>`.

The Free plan has no backups you can restore, and it pauses idle projects. Set up step 9, or use a paid plan.

---

## 4. Create the database tables (migrations)

The 13 files in `supabase/migrations/` create every table, security rule and storage bucket. Don't create anything by hand.

Run these in the project folder, one at a time:

```powershell
npx supabase@latest login
npx supabase@latest link --project-ref <project-ref>
npx supabase@latest db push --remote --dry-run
npx supabase@latest db push --remote
npx supabase@latest migration list --remote
```

| Command | What happens |
|---|---|
| `login` | Signs you in through the browser |
| `link` | Connects this folder to your new project. It may ask for the database password |
| `db push --remote --dry-run` | Only lists what would run. It should show all 13 files |
| `db push --remote` | Runs them. Confirm when asked |
| `migration list --remote` | Every file should now also appear as applied on the remote side |

**Don't leave out `--remote`.** Without it, the command looks for a database on your own computer.

**Check it:** in the dashboard, **Table Editor** shows tables such as `vault_items` and `vault_owner`, and **Storage** shows the buckets `attachments` and `shares`.

The files, in order:

| File | Creates |
|---|---|
| `20261128000100_vault_core` | Encrypted items, history and keys |
| `20261128000200_attachments_shares_devices` | Files, share links, devices |
| `20261128000300_storage` | Private storage buckets |
| `20261128000400_rate_limits_maintenance` | Attempt limits and cleanup |
| `20261128000500_sessions_security_epoch` | Session control and security log |
| `20261129000100_storage_quota` | Storage limit |
| `20261130000100_single_owner` | One owner account only |
| `20261201000100_holdings_collection` | Cash, wallets, investments |
| `20261201000200_reminders_collection` | Reminders |
| `20261211000100_remote_recovery` | Password recovery |
| `20261211000200_transactions_collection` | Transactions |
| `20261214000100_debts_collection` | Money Owed |
| `20261214000200_migration_status` | Update status in Settings > About |

**Later, when new files are added:** export a backup, run the last three commands again, then deploy.

---

## 5. Check the Supabase settings

| Setting | Where | Value |
|---|---|---|
| Site URL | [Authentication > URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration) | Your Vercel address, for example `https://romevault.vercel.app` |
| Allow new users to sign up | [Authentication > Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers) | Off |

Don't create a user by hand. Vault creates its single account at your first sign-in, and the database refuses any other.

---

## 6. Fill in `.env.local`

Create the file. This overwrites an existing one, so rename yours first if you want to keep it:

```powershell
Copy-Item .env.example .env.local
```

| Name | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > **Connect** ([link](https://supabase.com/dashboard/project/_?showConnect=true)) > project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > **Settings > API Keys** ([link](https://supabase.com/dashboard/project/_/settings/api-keys)) > Publishable key |
| `SUPABASE_SECRET_KEY` | Same page > Secret keys. Never share it |
| `NEXT_PUBLIC_SITE_URL` | Type `http://localhost:3000` |
| `CRON_SECRET` | Create it with the command below |
| `SHARE_IP_SALT` | Run the command again and use the new result |
| `INITIAL_PASSWORD` | Make up a temporary password of at least 8 characters. **A new vault needs it for the first sign-in** |
| `RECOVERY_PEPPER` (optional) | Run the command again. It turns on "forgot master password" recovery. Never change it afterwards |

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The finished file:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_SECRET_KEY=sb_secret_<your key>
CRON_SECRET=<64 random characters>
SHARE_IP_SALT=<64 different random characters>
INITIAL_PASSWORD="<your temporary password>"
```

`.env.local` is ignored by git and never uploaded. More detail: [env.md](env.md).

---

## 7. Run it and create your vault

```powershell
npm run dev
```

1. Open <http://localhost:3000>.
2. Enter the temporary `INITIAL_PASSWORD`.
3. Choose your **master password**: at least 12 characters, different from the temporary one.
4. Save the **recovery key** Vault shows you, on paper or somewhere else safe. Not in this folder.

> Lose both the master password and the recovery key, and nobody can open your vault. The only other way in is remote recovery, if you set it up.

The temporary password stops working now. You can empty `INITIAL_PASSWORD`.

**Have a backup file?** Open Settings > Data & Offline > **Restore from backup** and choose it. Enter the master password **from when the backup was made**. Then open Settings > About and apply "Move Money Owed" if it's listed.

Your computer and the website use the same database, so you do this once.

---

## 8. Put it online with Vercel

**Project already in Vercel:** open it and go to **Environment Variables** (it may be under Settings).
**No project yet:** open <https://vercel.com/new>, import `Rom-Vault` from GitHub and add the variables before you deploy.

Add these for **Production**:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Same as `.env.local`. **Replace the values of the deleted project** |
| `CRON_SECRET`, `SHARE_IP_SALT` | Same as `.env.local` |
| `RECOVERY_PEPPER` | Exactly the same as `.env.local`, if you use it |
| `NEXT_PUBLIC_SITE_URL` | Your `https://` address, **not** localhost |
| `INITIAL_PASSWORD` | Only if you skipped step 7. Remove it after the first sign-in |

Then **redeploy**: Deployments > the latest one > Redeploy. Old deployments keep the old values.

**Check it:**

1. `https://<your address>/api/health` shows `"ok":true`.
2. `https://<your address>` opens, and your master password signs you in.

Every push to `main` deploys by itself. The daily cleanup job in `vercel.json` needs no setup beyond `CRON_SECRET`.

**Changed your web address?** Update all of these:

- `NEXT_PUBLIC_SITE_URL` in Vercel, then redeploy
- The Site URL in Supabase
- The GitHub variable `OTA_ORIGIN`: Settings > Secrets and variables > Actions > **Variables**
- The address in `capacitor.config.ts`, then a new Android app (step 10)

---

## 9. Turn on the nightly backup

Add these on GitHub: **Settings > Secrets and variables > Actions > New repository secret** ([link](https://github.com/romeshjainn/Rom-Vault/settings/secrets/actions)).

| Name | Where to get it |
|---|---|
| `SUPABASE_DB_URL` | Supabase > Connect > **Session pooler** (port 5432), with your database password filled in |
| `BACKUP_AGE_RECIPIENTS` | Install [age](https://github.com/FiloSottile/age/releases), run `.\age-keygen.exe -o "$HOME\vault-backup.key"` and copy the part starting with `age1` |
| `SUPABASE_S3_ENDPOINT`, `SUPABASE_S3_REGION` | Supabase > [Storage > S3](https://supabase.com/dashboard/project/_/storage/s3) |
| `SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY` | Same page > new access key |

- Keep `vault-backup.key` offline in two places. Without it, no backup can be opened.
- Without the four S3 values, documents and photos aren't backed up.

**Check it:** GitHub > Actions > **Encrypted database backup** > Run workflow. It should turn green.

Also export a backup yourself now and then: Settings > Data & Offline > **Export backup**. Restoring: [docs/OPERATIONS.md](docs/OPERATIONS.md).

---

## 10. Android app

The Android app opens your website inside an app, so finish step 8 first.

**Web address.** The app has one address built in, in `capacitor.config.ts`. If it isn't your current address, change it before building. An app built for an address that no longer exists can't update or sync.

**Signing key.** Every version must be signed with the same key.

- **You have the old key:** use it, and the new app installs over the old one.
- **The old key is lost:** create a new one. You must then uninstall the old app first, which **erases the data on that phone**. Read step 1 before you do.

```powershell
keytool -genkeypair -v -keystore "$HOME\vault-release.keystore" -alias vault -keyalg RSA -keysize 4096 -validity 10000
```

**Build it on GitHub:**

1. Add the signing values to the `android-release` environment: [env.md, part C](env.md#c-android-signing). With a new key, use its own SHA-256 fingerprint, not the one in that guide.
2. Open Actions > **Android** > Run workflow, choose `main`, **untick** "Publish the release" and run it.
3. If it's green, run it again with the box ticked.
4. On the phone, download `rom-vault.apk` from the GitHub release page and install it.

Details: [docs/romos/RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md).

---

## 11. Final checklist

- [ ] `migration list --remote` shows all 13 files applied
- [ ] You can sign in on your computer and on the website
- [ ] The recovery key is saved somewhere safe
- [ ] Add a test item on the website; it appears on your computer. Upload a photo and open it
- [ ] Settings > About shows the database updates as applied
- [ ] The nightly backup ran green once
- [ ] You exported one backup yourself
- [ ] The phone app opens, unlocks and syncs

---

## Something not working?

| Problem | Fix |
|---|---|
| "Invalid server environment configuration" | The message names the missing or too short variable. Fix it, then restart `npm run dev` or redeploy |
| The website shows an error 500 | Usually a missing key in Vercel, or keys of the deleted project. Check step 8, then redeploy |
| "Sign-in isn't set up on this server yet", or the temporary password is refused | `INITIAL_PASSWORD` must have at least 8 characters. Restart or redeploy after changing it |
| "Vault has a setup problem" at sign-in | The migrations haven't run, or the keys belong to another project. Check steps 4 and 6 |
| `db push` can't connect, or wants Docker | Add `--remote` |
| `link` refuses the password | Reset it in [Database settings](https://supabase.com/dashboard/project/_/database/settings#database-password) and update `SUPABASE_DB_URL` on GitHub |
| A key was shared by mistake | Follow "If a secret leaks" in [env.md](env.md#if-a-secret-leaks) |
| The phone shows the old vault or won't sync | It's built for an old address or session. See steps 1 and 10 |

## More guides

[env.md](env.md) · [Database](docs/romos/DATABASE.md) · [Web updates](docs/romos/OTA.md) · [Android releases](docs/romos/RELEASING_ANDROID.md) · [Backups and incidents](docs/OPERATIONS.md)
