# Vault — Operations: backups, restores, rollbacks, incidents

Companion to `README.md` (first-time setup) and `docs/security/SECURITY_AUDIT.md` (threat model).
Everything here assumes the production stack: Vercel (app) + one Supabase project (Postgres, Auth,
Storage, Realtime).

## 1. What needs protecting, and where it lives

| Data | Where | Encrypted by | Backed up by |
|---|---|---|---|
| Vault items, keyring, attachment metadata, shares, devices | Postgres `public.*` | Browser (AES-256-GCM); server sees ciphertext | Supabase daily backups / PITR, scheduled `pg_dump`, user `.vaultbackup` |
| Accounts (emails, password hashes) | Postgres `auth.*` | Supabase (bcrypt); emails are plaintext | Supabase backups / PITR, scheduled `pg_dump` (live sessions and tokens excluded, §3) |
| Offline copies on devices | Browser IndexedDB `vault-<userId>`, `vault-keyring` | Ciphertext only (same envelopes as the server) | Not a backup; rebuilt from the server (§13) |
| Attachment files | Storage bucket `attachments` | Browser (per-file key) | Storage backup job (§4), user `.vaultbackup` |
| Share bundles | Storage bucket `shares` | Browser (share key in URL only) | **Not backed up** — shares are short-lived by design and are re-creatable |
| Code, migrations, config | Git | — | Git remote |

Zero-knowledge consequence: **no backup can recover a Vault whose master password and recovery key
are both lost.** Server-side backups only protect against infrastructure loss and operator mistakes.

Supabase's managed backups **do not include Storage objects**; attachments need §4.

## 2. Supabase managed backups and PITR (first line of defence)

**Status: not verifiable from this repository.** Nothing in the code, CI or migrations can tell
whether managed backups or PITR are enabled for the production project: that depends on the
Supabase plan and dashboard settings. Treat them as **off** until an operator has checked the
dashboard and recorded the result in the drill log (§8).

Requirements:
- **Pro plan or higher.** Pro includes daily backups kept 7 days (Team 14, Enterprise up to 30). Free
  projects get no restorable backups and are paused when idle — not acceptable for production data.
- **Point-in-Time Recovery add-on** (Project Settings → Add-ons → PITR). Recommended: 7-day window.
  PITR requires at least the Small compute add-on. With PITR enabled, the daily snapshots are replaced
  by WAL-based recovery to any second inside the window.
- Restores happen in the dashboard (Database → Backups). A restore **replaces the whole database**
  and causes downtime; it does not touch Storage.

Check monthly: Database → Backups shows a recent successful backup (or the PITR window is green).

## 3. Scheduled encrypted dumps (`.github/workflows/db-backup.yml`)

Independent, off-platform copy so that losing the Supabase project or account is survivable.
Runs daily at 02:30 UTC and on demand (Actions → *Encrypted database backup* → Run workflow).

What it does: `scripts/backup-db.sh` streams `pg_dump --format=custom` of the `public`, `auth` and
`storage` schemas straight into `age`, so plaintext never touches the runner's disk, then writes a
SHA-256 checksum. The encrypted files are uploaded as a workflow artifact.

Live session state is **excluded** from the dump data (`auth.sessions`, `auth.refresh_tokens`,
`auth.one_time_tokens`, `auth.flow_state`, `auth.mfa_challenges`; their table definitions are still
dumped). `scripts/restore-db.sh` also skips those tables when restoring older dumps that contain them.
A restore therefore never revives a session that was signed out or revoked, and every user signs in
again after a restore (they would anyway: a new project has a new JWT secret).

**Status: the workflow is written but not proven operational.** It only runs once the secrets below
exist, and it has not been executed against a real project from this repository's tooling. A green
scheduled run plus a completed drill (§8) is the evidence; until then, do not count on it.

### One-time setup (requires secrets — the workflow fails loudly without them)
1. On a trusted offline machine: `age-keygen -o vault-backup.key`. The printed `age1…` line is the
   public key.
2. Store `vault-backup.key` (the **private** key) in your password manager **and** on paper/USB in a
   safe place. Never put it in GitHub, Vercel or Supabase. Without it the dumps are unreadable.
3. Repository → Settings → Secrets and variables → Actions:
   - `SUPABASE_DB_URL`: Supabase → Connect → **Session pooler** URI (port 5432). GitHub runners
     are IPv4-only, so the direct (IPv6) connection string will not work; the transaction pooler
     (port 6543) cannot run `pg_dump`.
   - `BACKUP_AGE_RECIPIENTS`: the `age1…` public key. Add a second key (space separated) for a
     second custodian if desired.
   - Optional variable `BACKUP_RETENTION_DAYS` (default 30; GitHub caps artifacts at 90).
4. If the Supabase Postgres major version is not 17, change `PG_MAJOR` in the workflow (pg_dump must
   be the same or newer major version than the server).
5. Run the workflow once manually and complete a restore drill (§7) before relying on it.

### Off-site copy
Artifacts expire. Once a month, download the latest artifact and copy the `.age` + `.sha256` files
to cold storage you control (external disk, or an object store with versioning + object lock).
Keep: 12 monthly copies, plus the most recent 4 weekly ones.

## 4. Storage bucket backup (attachments)

The same workflow backs up the `attachments` bucket when Supabase S3 credentials are configured
(Storage → S3 Connection → enable, then create an access key):
`SUPABASE_S3_ENDPOINT` (e.g. `https://<ref>.supabase.co/storage/v1/s3`), `SUPABASE_S3_REGION`,
`SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY`. Objects are already ciphertext; they
are still tarred and age-encrypted so object paths (user ids) are not exposed. Without these secrets
the run emits a **warning** that attachments were not backed up — treat that warning as a gap to fix.

S3 access keys bypass RLS. Create a dedicated key for backups, and rotate it if the repository's
secrets may have leaked.

## 5. User-level exports (`.vaultbackup`)

A user export is the only backup that survives losing the
whole server side and the only one a user can restore into a **different** account.
The app's export/import is built on `lib/backup/` (`createBackup`, `restoreBackup`).

- Format: JSON `{ format: "vault-backup", version: 1, createdAt, userId, kdf, wrappedKey, items[], attachments[], mac }`.
  Items are the stored ciphertext envelopes; attachments embed their ciphertext (base64url) and the
  wrapped per-file key. Nothing in the file is plaintext except ids, collection names, sizes and
  timestamps.
- Integrity: `mac = HMAC-SHA256(HKDF-SHA256(VK, info "vault-backup-mac-v1"), canonical JSON of every
  other field)` (keys sorted, no whitespace). Any edit, truncation, reordering or removal fails
  restore with `tampered` / `corrupted` before anything is written.
- Restore: needs the master password **that was current when the backup was made**. The backup's
  Vault key is unwrapped, the MAC verified, every item and file decrypted and re-encrypted under the
  current account's Vault key and user id (files get fresh per-file keys), then written by id.
  Modes: `skip-existing` (default, never duplicates or overwrites) and `overwrite`. Per-entry failures
  (e.g. `quota_exceeded`) are reported; the rest continues. Re-running a restore is safe: every write
  is an upsert by item id, so an interrupted restore is resumed by running it again in
  `skip-existing` mode (already restored items are skipped, nothing is duplicated). An ended or
  revoked session (`VAULT_SESSION_REVOKED`) aborts the whole restore instead of failing every entry.
- Version compatibility: files with a newer `version` are rejected with "made by a newer version of
  Vault" before the password is checked. New optional item fields (links, tags, checklists, custom
  type labels, favourites, …) live inside the encrypted item payload, so they are exported and restored
  without a format change.
- Audit: a successful export records `backup_exported` and a restore that wrote anything records
  `backup_restored` via `record_security_event` (best effort; a rate-limited or failed event never
  fails the backup).
- Automated drill: `tests/backup/restore-drill.test.ts` creates items through the real vault store and
  sync engine, exports, restores into an empty server (interrupted, then resumed, then overwritten)
  and compares the decrypted state field by field. It runs in CI with the rest of the suite. It uses
  an in-memory server stand-in, not Supabase.
- Limits: the file is built in memory; very large attachment sets (hundreds of MiB) may exceed
  browser memory. Advise users to export regularly and keep the file somewhere private — it is only
  as strong as the master password it is wrapped with.

## 6. Retention summary

| Copy | Retention | Who can read it |
|---|---|---|
| Supabase daily backups / PITR | 7 days (plan-dependent) | Supabase project owners |
| GitHub artifact (db + storage, age-encrypted) | 30 days (configurable ≤ 90) | Holder of the age private key |
| Off-site cold copies | 12 monthly + 4 weekly | Holder of the age private key |
| `.vaultbackup` user exports | User's choice | User (master password) |

Deleting a user's account: their rows disappear from the live database immediately, but remain in
backups until those age out (≤ 12 months for cold copies). Document this in the privacy notice.

## 7. Monitoring

- **Backup job:** GitHub emails the workflow's owner when a scheduled run fails. Also check the run
  list weekly: every day should have a green run whose summary lists the dump size. A sudden size drop
  (> 30%) is a red flag — investigate before the good copies expire.
- **Storage warning:** a run with the "Storage backup skipped" annotation means attachments are unprotected.
- **Supabase:** Database → Backups (daily) / PITR status; Reports → database size and storage size;
  enable email alerts for usage limits.
- **App:** point an uptime monitor at `GET /api/health` (returns `{ ok, version }`, no secrets).
- **Logs:** Vercel function logs (structured, redacted by `lib/security/logger.ts`). Alert on spikes of
  5xx responses, `/api/shares/access` denials and `/api/cron/cleanup` failures.

## 8. Restore drills (quarterly, and after any change to backup tooling)

Goal: prove the latest backup can be decrypted and loaded, and measure how long it takes.

1. Download the latest `vault-backup-<run>` artifact (both `.age` files and their `.sha256`).
2. Verify the archive without touching any database:
   `AGE_IDENTITY=./vault-backup.key bash scripts/restore-db.sh vault-db-<stamp>.dump.age --verify`
   (checks the checksum, decrypts, lists the archive and confirms the Vault tables are present).
3. Create a **scratch** Supabase project (or `npx supabase start` locally), then apply the schema:
   `npx supabase@latest link --project-ref <scratch-ref> && npx supabase@latest db push --remote`.
4. Load the data:
   `AGE_IDENTITY=./vault-backup.key TARGET_DB_URL=<scratch session-pooler URI> bash scripts/restore-db.sh vault-db-<stamp>.dump.age --yes`
   The restore runs in one transaction with triggers disabled (`session_replication_role=replica`) so
   `seq`/`revision` values are preserved, and prints row counts. It refuses to run when
   `TARGET_DB_URL` equals `SUPABASE_DB_URL`.
5. Restore attachments: `age -d -i vault-backup.key vault-storage-<stamp>.tar.age | tar -x`, then
   `aws s3 sync attachments s3://attachments --endpoint-url <scratch S3 endpoint>` (scratch project's keys).
6. Point a local build at the scratch project (`.env.local`), sign in with a test account whose
   credentials you know, unlock with its master password and open an item and an attachment.
7. Record the result below, then delete the scratch project and any decrypted files.

| Date | Backup used | Verify | Restore time | App check | Operator | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |

## 9. Restore procedures (real incidents)

Pick the least destructive option that covers the damage.

1. **A few items damaged/deleted by a user:** no restore needed. `vault_item_revisions` keeps the last
   20 ciphertext versions per item (90 days), including the losing side of sync conflicts (§13). There
   is **no in-app history view yet**: recovering a revision means an operator copying the ciphertext
   envelope back with the service role (it stays encrypted; only the user's browser can read it), or the
   user restoring a `.vaultbackup` in `skip-existing` mode.
2. **Bad migration or bulk data corruption, project healthy:** PITR to a timestamp just before the
   incident (Database → Backups → Point in time). Announce downtime first. Afterwards redeploy the app
   version that matches the restored schema (§10).
3. **Project lost or unrecoverable:** create a new project, apply migrations (`supabase db push --remote`), run
   `scripts/restore-db.sh --yes` with the newest dump, restore storage (§8 step 5), recreate Auth
   settings/SMTP/templates per `README.md`, update the Vercel env vars, redeploy. User ids are
   preserved, so storage paths and AAD bindings stay valid. Users sign in with their existing passwords.
4. **Storage objects lost only:** restore just the storage tarball into the bucket (§8 step 5).

After any restore: data written between the backup time and the incident is lost server-side; clients
that were offline still hold their outbox and will re-push those edits when they reconnect.

## 10. Failed deployment rollback

- **App code:** Vercel → Deployments → pick the last good production deployment → *Instant Rollback*
  (or *Promote to Production*). No rebuild; takes seconds. CI (`.github/workflows/ci.yml`) must be green
  before merging, so a rollback target always passed typecheck, lint, tests and build.
- **Database:** migrations are **forward-only**. Never edit or delete an applied migration. To undo,
  write a new migration that reverses the change. Because schema changes follow expand → migrate →
  contract (below), the previous app version keeps working against the new schema, so an app rollback
  does not require a database rollback.
- **Migration destroyed data:** PITR (§9.2), then roll the app back to the matching version.
- **Service worker:** a broken offline shell is replaced on the next deploy; users can also disable
  offline mode in settings, which unregisters it.

## 11. Migration safety

- `node scripts/check-migrations.mjs` runs in CI and before every `supabase db push`. It fails on
  `DROP TABLE`, `DROP SCHEMA`, `ALTER TABLE … DROP [COLUMN]`, `TRUNCATE` and top-level `DELETE FROM`
  (including inside `DO` blocks), unless a comment containing `-- vault:allow-destructive` precedes
  that statement. Function bodies are ignored (they don't run at migration time); `DROP POLICY`,
  `DROP FUNCTION`, `DROP TRIGGER`, `DROP CONSTRAINT`, `DROP DEFAULT` and `DROP NOT NULL` are allowed.
- Use the marker only after: the data is provably unused or migrated by an earlier, already-deployed
  migration; a fresh backup exists; and the marker comment says why, e.g.
  `-- vault:allow-destructive: legacy_notes copied into vault_items by 20270101000100`.
- **Expand → migrate → contract:** add new columns/tables (nullable or defaulted) first, deploy code
  that writes both, backfill, deploy code that reads only the new shape, and drop the old one in a
  later release (with the marker).
- Every migration must pass the PGlite suite (`npx vitest run tests/db`) — RLS, grants and RPC
  behaviour are asserted there. Remember PGlite is not Supabase: try risky migrations against a scratch
  Supabase project first.
- Never run SQL by hand in the production SQL editor except during an incident, and then commit the
  equivalent migration immediately.

## 12. Incident runbook

First 15 minutes, any incident: write down the time, what was seen and by whom; open an incident note;
do not delete logs or projects; take a manual backup (Actions → Run workflow) if the database is reachable.

| Incident | Immediate actions |
|---|---|
| **Service-role key, `CRON_SECRET` or `SHARE_IP_SALT` leaked** | Rotate in Supabase (API → roll service_role/JWT secret) or regenerate; update Vercel env; redeploy; review `share_access_log` and Auth logs. Vault contents stay safe (ciphertext), but the service role can delete or overwrite rows — compare row counts with the latest dump. |
| **Backup age private key leaked** | Generate a new key pair, replace `BACKUP_AGE_RECIPIENTS`, delete old artifacts and cold copies after a new good backup exists. Old dumps expose account emails/hashes and ciphertext only. |
| **S3 access key leaked** | Revoke it in Storage → S3 Connection, create a new one, update secrets. |
| **User account taken over** | Help the user reset the account password (signs out other sessions). The attacker still cannot decrypt without the master password, but may have deleted or overwritten items: restore from `vault_item_revisions` or the user's `.vaultbackup`. |
| **Data loss / corruption** | Stop writes if ongoing (Vercel → pause or roll back the deployment), then follow §9. |
| **Outage (Supabase)** | Check status.supabase.com. Offline-enabled clients keep working and queue edits; other clients show "You're offline". No action unless prolonged; then consider §9.3 into another region. |
| **Outage (Vercel / bad deploy)** | Instant Rollback (§10). |
| **Suspected XSS or malicious code in a deployment** | Roll back immediately; rotate keys as above; tell users to change their master password (re-wraps the Vault key) and to review shares. |
| **Lost master password and recovery key** | Not recoverable by design. The user can only delete the account and start over. |

Afterwards: write a short post-incident note (timeline, cause, impact, what changes), and add a test or
check that would have caught it.

## 13. Offline copies, sync and device security

What a device stores when the user turns on **Use Vault offline** (Settings → Offline):

- IndexedDB `vault-<userId>` (one database per account, so two accounts on one browser never share a
  cache): the item mirror (server ciphertext rows), the outbox of unsynced changes (ciphertext), cached
  attachment ciphertext with its SHA-256, the last seen security epoch, and sync metadata.
- IndexedDB `vault-keyring`: the wrapped Vault key (needs the master password to open) so the vault
  can be unlocked without a connection.
- Nothing decrypted is ever written to disk. Decrypted items exist only in memory while unlocked and
  are dropped on lock, account switch and sign-out.

Sync behaviour:

- Pulls are paged by `seq` (500 rows), pushes go one item at a time through `vault_upsert_item`
  with the base revision. Concurrent triggers (timer, Realtime, focus, reconnect, user) are coalesced
  into one cycle and serialised across tabs with a Web Lock.
- Network and 5xx errors retry with exponential backoff and jitter. Rejected changes (invalid item,
  quota) are marked failed and shown in Settings → Offline, where the user can retry or **discard** them
  (the item returns to the server version). A local write that cannot be stored is undone in the UI.
- Conflicts: the newer `client_updated_at` wins, ties go to the server. If the local edit wins, the
  server's previous version lands in `vault_item_revisions` through the update trigger. If the server
  wins, the client first writes its losing edit and then writes the winner back on top, so the loser
  is also kept in `vault_item_revisions`; other devices see one extra revision of that item. Access-time
  updates never count as conflicts. The user sees a short notice ("An item was edited on two devices").
- Files: Settings → Offline → *Files for offline use* downloads every live attachment with progress,
  checks each against its SHA-256, replaces damaged copies, removes copies of deleted files and stops
  with a clear message on `QuotaExceededError`. Before starting it compares the size with
  `navigator.storage.estimate()`.

Offline security policy (`lib/sync/engine.ts`):

- **Session revoked or signed out elsewhere** (`vault_session_active()` is false, or a write fails with
  `VAULT_SESSION_REVOKED`): on the next contact with the server the device stops syncing (no retries),
  deletes the offline mirror, cached files and cached keyring, clears decrypted data from memory and
  shows "Your session ended" with a *Sign in again* button. Unsynced changes stay in the outbox (they
  are ciphertext) and are pushed after the same account signs in again.
- **Expired token** (401 / JWT expired): sync pauses without retries and shows *Sign in again*; it
  resumes on the next manual sync or when the app comes back online or into view.
- **Keys changed on another device** (`vault_keyring.unlock_epoch` went up: master password change,
  recovery, recovery-key change): the cached keyring is deleted, so the old master password can no
  longer unlock this device offline. The mirror is kept: it is encrypted with the Vault key, which
  does not change, and is useless without a keyring. The next online unlock caches the new keyring.
  Locking the open session on an epoch change is the vault-session layer's job.
- **Limitation:** revocation cannot reach a device that stays offline. Until it reconnects, a revoked
  device can still unlock with the master password that was valid when it last synced, and read its
  mirror. Mitigations: keep offline mode off on shared devices; after losing a device, change the
  master password (the device then cannot download the new keyring) and revoke its session; the
  device's local data is wiped the moment it next reaches the server.
- Sign-out flushes pending changes (5 s timeout), then deletes the local database, the cached keyring
  and the offline app shell. If changes could not be flushed, only the outbox is kept.

Operator actions: none routinely. Users who report "Vault doesn't work offline" should check Settings →
Offline (Ready / Preparing / Not ready), storage space, and whether the browser cleared site data
(*Keep data on this device* asks the browser to persist it).
