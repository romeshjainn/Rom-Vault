import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite, type Transaction } from "@electric-sql/pglite";

export const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../supabase/migrations",
);

export type DbRole = "anon" | "authenticated" | "service_role";

export type SessionOptions = {
  notAfter?: string | null;
  refreshedAt?: string | null;
  userAgent?: string | null;
  ip?: string | null;
};

export type TestDb = {
  pg: PGlite;
  applyMigration: (file: string) => Promise<void>;
  createUser: (email?: string) => Promise<string>;
  createSession: (userId: string, options?: SessionOptions) => Promise<string>;
  sessionOf: (userId: string) => string;
  asUser: <T>(userId: string, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
  asSession: <T>(userId: string, sessionId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
  asAnon: <T>(fn: (tx: Transaction) => Promise<T>) => Promise<T>;
  asServiceRole: <T>(fn: (tx: Transaction) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const SUPABASE_STUB = /* sql */ `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  encrypted_password text,
  created_at timestamptz not null default now()
);
create type auth.aal_level as enum ('aal1', 'aal2', 'aal3');
create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz,
  updated_at timestamptz,
  factor_id uuid,
  aal auth.aal_level,
  not_after timestamptz,
  refreshed_at timestamp without time zone,
  user_agent text,
  ip inet,
  tag text
);
create index sessions_user_id_idx on auth.sessions (user_id);
create table auth.refresh_tokens (
  instance_id uuid,
  id bigserial primary key,
  token varchar(255) unique,
  user_id varchar(255),
  revoked boolean,
  created_at timestamptz,
  updated_at timestamptz,
  parent varchar(255),
  session_id uuid references auth.sessions (id) on delete cascade
);
create function auth.jwt() returns jsonb
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;
create function auth.role() returns text
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.role() to anon, authenticated, service_role;
grant execute on function auth.jwt() to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null unique,
  owner uuid,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  owner_id text,
  metadata jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (bucket_id, name)
);
create function storage.foldername(name text) returns text[]
language plpgsql immutable
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1 : array_length(_parts, 1) - 1];
end
$$;
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.buckets to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function listMigrations(): Promise<string[]> {
  const files = await readdir(MIGRATIONS_DIR);
  return files.filter((f) => f.endsWith(".sql")).sort();
}

async function withRole<T>(
  pg: PGlite,
  role: DbRole,
  sub: string | null,
  sessionId: string | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    const claims = JSON.stringify({
      ...(sub ? { sub } : {}),
      role,
      ...(sessionId ? { session_id: sessionId } : {}),
    });
    await tx.query(
      `select set_config('request.jwt.claim.sub', $1, true),
              set_config('request.jwt.claim.role', $2, true),
              set_config('request.jwt.claims', $3, true)`,
      [sub ?? "", role, claims],
    );
    return fn(tx);
  });
}

/** `through` stops after that migration version, to start from a database that isn't fully migrated. */
export async function createTestDb(options: { through?: string } = {}): Promise<TestDb> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  const applyMigration = async (file: string) => {
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    try {
      await pg.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  };
  for (const file of await listMigrations()) {
    if (options.through && file.slice(0, 14) > options.through) break;
    await applyMigration(file);
  }

  // Most suites need several accounts to prove isolation; single-owner.test.ts re-enables the guard.
  await pg.exec("alter table auth.users disable trigger vault_guard_owner_insert");

  const defaultSessions = new Map<string, string>();

  const createSession = async (userId: string, options: SessionOptions = {}) => {
    const id = randomUUID();
    await pg.query(
      `insert into auth.sessions (id, user_id, created_at, updated_at, aal, not_after, refreshed_at, user_agent, ip)
       values ($1, $2, now(), now(), 'aal1', $3, $4, $5, $6::inet)`,
      [id, userId, options.notAfter ?? null, options.refreshedAt ?? null, options.userAgent ?? null, options.ip ?? null],
    );
    await pg.query(
      `insert into auth.refresh_tokens (token, user_id, revoked, created_at, updated_at, session_id)
       values ($1, $2, false, now(), now(), $3)`,
      [randomUUID(), userId, id],
    );
    return id;
  };

  const sessionOf = (userId: string) => {
    const id = defaultSessions.get(userId);
    if (!id) throw new Error(`No default session for ${userId}`);
    return id;
  };

  return {
    pg,
    applyMigration,
    createUser: async (email) => {
      const id = randomUUID();
      await pg.query("insert into auth.users (id, email) values ($1, $2)", [
        id,
        email ?? `${id}@example.test`,
      ]);
      defaultSessions.set(id, await createSession(id));
      return id;
    },
    createSession,
    sessionOf,
    asUser: (userId, fn) => withRole(pg, "authenticated", userId, defaultSessions.get(userId) ?? null, fn),
    asSession: (userId, sessionId, fn) => withRole(pg, "authenticated", userId, sessionId, fn),
    asAnon: (fn) => withRole(pg, "anon", null, null, fn),
    asServiceRole: (fn) => withRole(pg, "service_role", null, null, fn),
    close: () => pg.close(),
  };
}
