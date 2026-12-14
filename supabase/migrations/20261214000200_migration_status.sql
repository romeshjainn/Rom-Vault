-- Read-only list of applied schema migrations for the About screen. Only the vault owner, with a live
-- session, can call it. Returns no rows when the Supabase CLI history table doesn't exist.

create or replace function public.vault_migration_status()
returns table (version text, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'VAULT_NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if not public.vault_session_active() then
    raise exception 'VAULT_SESSION_REVOKED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vault_owner o where o.user_id = v_uid) then
    raise exception 'VAULT_NOT_OWNER' using errcode = '42501';
  end if;
  if pg_catalog.to_regclass('supabase_migrations.schema_migrations') is null then
    return;
  end if;
  -- Read through jsonb because older CLI versions created the table without a name column.
  return query execute
    'select m.version::text, pg_catalog.to_jsonb(m) ->> ''name''
     from supabase_migrations.schema_migrations m
     order by m.version';
end;
$$;
revoke all on function public.vault_migration_status() from public, anon, authenticated, service_role;
grant execute on function public.vault_migration_status() to authenticated;
