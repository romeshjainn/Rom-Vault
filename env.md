# Environment setup guide

Starting with a new Supabase project? Follow [SETUP.md](SETUP.md) first.

Every key Vault needs, where to get it and where to put it.

> This file is public on GitHub. **Never type a real value in here.** Real values go only in `.env.local`, Vercel or GitHub secrets.

## The full list

**A. To run the app on your computer (`.env.local`)**

| # | Name | Get it from | Needed? |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Connect | Yes |
| 2 | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Settings > API Keys | Yes |
| 3 | `SUPABASE_SECRET_KEY` | Supabase > Settings > API Keys | Yes |
| 4 | `NEXT_PUBLIC_SITE_URL` | Type `http://localhost:3000` | Yes |
| 5 | `CRON_SECRET` | Create it yourself | Yes |
| 6 | `SHARE_IP_SALT` | Create it yourself | Yes |
| 7 | `INITIAL_PASSWORD` | Make up a temporary password | Only for the first sign-in to a new vault |
| 8 | `RECOVERY_PEPPER` | Create it yourself | Only for "forgot master password" |
| 9 | `RECOVERY_TIME_ZONE` | Type it, for example `Asia/Dubai` | Only outside India |

**B. For the nightly backup (GitHub repository secrets)**

| # | Name | Get it from | Needed? |
|---|---|---|---|
| 10 | `SUPABASE_DB_URL` | Supabase > Connect > Session pooler | Yes |
| 11 | `BACKUP_AGE_RECIPIENTS` | Create it with the `age` tool | Yes |
| 12 | `SUPABASE_S3_ENDPOINT` | Supabase > Storage > S3 | For files and photos |
| 13 | `SUPABASE_S3_REGION` | Same page | For files and photos |
| 14 | `SUPABASE_S3_ACCESS_KEY_ID` | Same page > new access key | For files and photos |
| 15 | `SUPABASE_S3_SECRET_ACCESS_KEY` | Same page > new access key | For files and photos |

**C. For Android builds (GitHub `android-release` environment)**

| # | Name | Get it from | Type |
|---|---|---|---|
| 16 | `ANDROID_KEYSTORE_BASE64` | Your existing signing key file | Secret |
| 17 | `ANDROID_KEYSTORE_PASSWORD` | `storePassword` in `android/keystore.properties` | Secret |
| 18 | `ANDROID_KEY_ALIAS` | `keyAlias` in the same file | Secret |
| 19 | `ANDROID_KEY_PASSWORD` | `keyPassword` in the same file | Secret |
| 20 | `ANDROID_CERT_SHA256` | Given in part C below | Variable |

Start with A. B and C can wait, but set up B soon: the nightly backup fails until 10 and 11 exist.

---

## A. `.env.local`

**Use the same Supabase project your live app uses.** Any other project opens an empty vault.

In the project folder, run this only if you don't have the file yet. It overwrites an existing one:

```powershell
Copy-Item .env.example .env.local
```

### 1. `NEXT_PUBLIC_SUPABASE_URL`

1. Open <https://supabase.com/dashboard> and choose your project.
2. Click **Connect** at the top ([direct link](https://supabase.com/dashboard/project/_?showConnect=true)).
3. Copy the project URL. It looks like `https://abcd1234.supabase.co`.

### 2. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

1. Open **Settings > API Keys** ([direct link](https://supabase.com/dashboard/project/_/settings/api-keys)).
2. Copy the **Publishable key**. It starts with `sb_publishable_`.

### 3. `SUPABASE_SECRET_KEY`

1. On the same page, find **Secret keys**.
2. Reveal and copy the key. It starts with `sb_secret_`.

This key bypasses all database security. Never share it, paste it in a chat or take a screenshot of it.

### 4. `NEXT_PUBLIC_SITE_URL`

Type `http://localhost:3000`.

### 5 and 6. `CRON_SECRET` and `SHARE_IP_SALT`

Run this **twice** in PowerShell. Use the first result for `CRON_SECRET` and the second for `SHARE_IP_SALT`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Each needs at least 32 characters. If either is missing or too short, nobody can sign in.

### 7. `INITIAL_PASSWORD`

**New vault:** make up a temporary password of at least 8 characters. You type it once, then choose your master password.

**You already have a master password:** leave it as `""`.

### 8. `RECOVERY_PEPPER` (optional)

Turns on remote recovery of a forgotten master password. Create it with the same command as 5 and 6.

**If it already exists in Vercel, never replace it there.** Your saved recovery questions would stop working.

### The finished file

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_SECRET_KEY=sb_secret_<your key>
CRON_SECRET=<64 random characters>
SHARE_IP_SALT=<64 different random characters>
INITIAL_PASSWORD="<temporary password, or empty>"
```

No spaces around `=`.

### Check it

1. Run `npm run dev` and open <http://localhost:3000>. This is your **real vault**, so edits there are real.
2. Sign in with your master password.
3. If it fails, read the terminal. "Invalid server environment configuration" names the variable to fix.
4. Restart `npm run dev` after every change to the file.

### The same values in Vercel

If your live app works, they are already there. **Don't replace values that work.** With a new Supabase project, replace 1, 2 and 3. To add or change one:

1. Open <https://vercel.com/dashboard> and choose the project.
2. Open **Environment Variables** (it may be under Settings).
3. Enter the name and value, choose type **Secret** for 3, 5, 6 and 8, and tick **Production**.
4. Set `NEXT_PUBLIC_SITE_URL` to your `https://` address, for example `https://romevault.vercel.app`, not localhost.
5. Redeploy. Changes only reach new deployments.

The Site URL in [Supabase URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration) must be the same `https://` address.

---

## B. Nightly backup

Add each one at <https://github.com/romeshjainn/Rom-Vault/settings/secrets/actions>:
**Settings > Secrets and variables > Actions > Secrets > New repository secret**.

### 10. `SUPABASE_DB_URL`

1. In Supabase, click **Connect** and choose **Session pooler** (port 5432).
2. Copy the text starting with `postgresql://`.
3. Replace the `[YOUR-PASSWORD]` part with your database password.

Password lost? Reset it under [Database settings](https://supabase.com/dashboard/project/_/database/settings#database-password). Anything else that uses the old one needs the new one.

### 11. `BACKUP_AGE_RECIPIENTS`

This locks the backups so only you can open them.

1. Download `age` for Windows from <https://github.com/FiloSottile/age/releases> and unzip it.
2. In that folder, run:

   ```powershell
   .\age-keygen.exe -o "$HOME\vault-backup.key"
   ```

3. It prints `Public key: age1...`. Paste only the part starting with `age1` into GitHub.
4. Keep `vault-backup.key` offline in two places. **Without it, no backup can be opened.** Never put it in this project folder.

### 12 to 15. `SUPABASE_S3_*`

Without these, your documents and photos are **not** backed up.

1. Open the Supabase [Storage S3 page](https://supabase.com/dashboard/project/_/storage/s3).
2. Copy **Endpoint** into `SUPABASE_S3_ENDPOINT` and **Region** into `SUPABASE_S3_REGION`.
3. Create a **new access key**.
4. Copy **Access key ID** into `SUPABASE_S3_ACCESS_KEY_ID` and **Secret access key** into `SUPABASE_S3_SECRET_ACCESS_KEY`. Copy the secret straight away; it isn't shown again.

### Check it

GitHub > **Actions** > **Encrypted database backup** > **Run workflow**. It should turn green.

---

## C. Android signing

You need the key that signed the app already on your phone. With any other key, the phone refuses the update.

1. Open `android/keystore.properties` on the computer that built the last APK. `storeFile` shows where the key file is.
2. Check that it is the right key. It asks for the password:

   ```powershell
   keytool -list -v -keystore "C:\path\to\your.keystore"
   ```

   `SHA256:` must match this. Colons and capitals don't matter:

   ```
   bc641f41b3567111543d014a7e6f6cd770abe847224243a7bf4a92a333911f98
   ```

3. Copy the key file as text:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\your.keystore")) | Set-Clipboard
   ```

4. Open <https://github.com/romeshjainn/Rom-Vault/settings/environments>, click **New environment** and name it `android-release`. Allow only the `main` branch.
5. Under **Environment secrets**, add:
   - `ANDROID_KEYSTORE_BASE64`: paste what step 3 copied, then copy something else to clear the clipboard
   - `ANDROID_KEYSTORE_PASSWORD`: `storePassword`
   - `ANDROID_KEY_ALIAS`: `keyAlias`
   - `ANDROID_KEY_PASSWORD`: `keyPassword`
6. Under **Environment variables**, add `ANDROID_CERT_SHA256` with the long value from step 2.

Keep an offline copy of the key file and its passwords. GitHub can't give them back.

First release: follow [RELEASING_ANDROID.md](docs/romos/RELEASING_ANDROID.md).

---

## If a secret leaks

1. Create a new one: Supabase keys in the dashboard, random ones with the command above.
2. Replace it in Vercel and `.env.local`, then redeploy.
3. Delete the old Supabase key only after the app works with the new one.

Don't do this with `RECOVERY_PEPPER`: your recovery questions would have to be set up again.
