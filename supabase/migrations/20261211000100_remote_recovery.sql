-- Remote recovery: reset a forgotten master password from any browser.
-- Service role only. Values are sealed or MACed with a server-only secret (RECOVERY_PEPPER), so a
-- copy of this table alone can't open the doorway or be brute-forced offline.

create table if not exists public.vault_recovery (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sealed text not null,
  answers_kdf jsonb not null,
  answers_mac text not null,
  answers_wrapped jsonb not null,
  proof_mac text not null,
  failures integer not null default 0,
  lockouts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  constraint vault_recovery_sealed_check check (char_length(sealed) between 1 and 8192),
  constraint vault_recovery_failures_check check (failures >= 0),
  constraint vault_recovery_lockouts_check check (lockouts >= 0)
);

alter table public.vault_recovery enable row level security;
revoke all on table public.vault_recovery from public, anon, authenticated;
grant select, insert, update, delete on table public.vault_recovery to service_role;

alter table public.security_events drop constraint if exists security_events_kind_check;
alter table public.security_events add constraint security_events_kind_check check (kind in (
  'signed_in', 'signed_out', 'account_password_changed', 'password_reset',
  'session_revoked', 'other_sessions_revoked', 'all_sessions_revoked',
  'master_password_changed', 'recovery_used', 'recovery_key_regenerated',
  'offline_enabled', 'offline_disabled', 'backup_exported', 'backup_restored', 'device_removed',
  'remote_recovery_set', 'remote_recovery_removed', 'remote_recovery_opened',
  'remote_recovery_used', 'remote_recovery_locked'
));
