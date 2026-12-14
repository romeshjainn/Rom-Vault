import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";
import {
  envelope,
  hoursFromNow,
  kdf,
  PERMISSION_DENIED,
  randomUUID,
  RLS_VIOLATION,
  sha256Hex,
  tokenHash,
} from "./fixtures";

const MOVE_DENIED = /row-level security|VAULT_IMMUTABLE_COLUMN/;

type Seeded = { userId: string; itemId: string; attachmentId: string; shareId: string; deviceId: string };

let db: TestDb;
let alice: Seeded;
let bob: Seeded;

const USER_TABLES = [
  "vault_keyring",
  "vault_items",
  "vault_item_revisions",
  "attachments",
  "shares",
  "share_access_log",
  "devices",
] as const;

async function seed(userId: string): Promise<Seeded> {
  const itemId = `item-${randomUUID()}`;
  const attachmentId = randomUUID();
  const shareId = randomUUID();
  const deviceId = randomUUID();
  await db.asUser(userId, async (tx) => {
    await tx.query("insert into public.vault_keyring (user_id, kdf, wrapped_key) values ($1, $2, $3)", [
      userId,
      kdf(),
      envelope(),
    ]);
    await tx.query("select public.vault_upsert_item($1, 'notes', $2, 0, false, now())", [itemId, envelope()]);
    await tx.query("select public.vault_upsert_item($1, 'notes', $2, 1, false, now())", [itemId, envelope()]);
    await tx.query(
      "insert into public.attachments (id, user_id, item_id, size_bytes, sha256, wrapped_key) values ($1, $2, $3, 64, $4, $5)",
      [attachmentId, userId, itemId, sha256Hex(), envelope()],
    );
    await tx.query("insert into public.shares (id, user_id, token_hash, expires_at) values ($1, $2, $3, $4)", [
      shareId,
      userId,
      tokenHash(),
      hoursFromNow(24),
    ]);
    await tx.query("insert into public.devices (id, user_id, label) values ($1, $2, 'Edge on Windows')", [deviceId, userId]);
    await tx.query("insert into storage.objects (bucket_id, name, owner) values ('attachments', $1, $2)", [
      `${userId}/${attachmentId}`,
      userId,
    ]);
  });
  await db.asServiceRole((tx) =>
    tx.query("insert into public.share_access_log (share_id, user_id, action) values ($1, $2, 'viewed')", [shareId, userId]),
  );
  return { userId, itemId, attachmentId, shareId, deviceId };
}

beforeAll(async () => {
  db = await createTestDb();
  alice = await seed(await db.createUser());
  bob = await seed(await db.createUser());
});

afterAll(async () => {
  await db.close();
});

describe("catalog invariants", () => {
  it("every table in public has row level security enabled", async () => {
    const res = await db.pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p')
       order by c.relname`,
    );
    expect(res.rows.length).toBeGreaterThanOrEqual(8);
    expect(res.rows.filter((row) => !row.relrowsecurity)).toEqual([]);
  });

  it("every SECURITY DEFINER function pins an empty search_path", async () => {
    const res = await db.pg.query<{ proname: string; proconfig: string[] | null }>(
      `select p.proname, p.proconfig
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef`,
    );
    expect(res.rows.length).toBeGreaterThan(0);
    for (const row of res.rows) {
      expect(row.proconfig ?? [], row.proname).toContain("search_path=\"\"");
    }
  });

  it("anon cannot execute any public function", async () => {
    const res = await db.pg.query<{ proname: string }>(
      `select p.proname
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`,
    );
    expect(res.rows).toEqual([]);
  });

  it("authenticated can execute only the reviewed RPC allow-list", async () => {
    const res = await db.pg.query<{ proname: string; prosecdef: boolean }>(
      `select p.proname, p.prosecdef
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE')
       order by p.proname`,
    );
    expect(res.rows).toEqual([
      { proname: "list_my_sessions", prosecdef: true },
      { proname: "record_security_event", prosecdef: true },
      { proname: "revoke_all_my_sessions", prosecdef: true },
      { proname: "revoke_my_other_sessions", prosecdef: true },
      { proname: "revoke_my_session", prosecdef: true },
      { proname: "vault_migration_status", prosecdef: true },
      { proname: "vault_request_session_id", prosecdef: false },
      { proname: "vault_session_active", prosecdef: true },
      { proname: "vault_storage_has_room", prosecdef: true },
      { proname: "vault_upsert_item", prosecdef: false },
    ]);
  });

  it("anon and authenticated hold no sequence privileges", async () => {
    const res = await db.pg.query<{ relname: string }>(
      `select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'S'
         and (has_sequence_privilege('anon', c.oid, 'USAGE,SELECT,UPDATE')
           or has_sequence_privilege('authenticated', c.oid, 'USAGE,SELECT,UPDATE'))`,
    );
    expect(res.rows).toEqual([]);
  });
});

describe("cross-user: moving rows to another owner", () => {
  it("cannot re-assign own keyring or device rows to another user", async () => {
    await expect(
      db.asUser(bob.userId, (tx) =>
        tx.query("update public.vault_keyring set user_id = $1 where user_id = $2", [alice.userId, bob.userId]),
      ),
    ).rejects.toThrow(MOVE_DENIED);
    await expect(
      db.asUser(bob.userId, (tx) =>
        tx.query("update public.devices set user_id = $1 where id = $2", [alice.userId, bob.deviceId]),
      ),
    ).rejects.toThrow(MOVE_DENIED);
  });

  it("cannot move an own storage object into another user's folder", async () => {
    await expect(
      db.asUser(bob.userId, (tx) =>
        tx.query("update storage.objects set name = $1 where name = $2", [
          `${alice.userId}/${randomUUID()}`,
          `${bob.userId}/${bob.attachmentId}`,
        ]),
      ),
    ).rejects.toThrow(RLS_VIOLATION);
  });

  it("cannot overwrite another user's keyring through an insert conflict", async () => {
    await expect(
      db.asUser(bob.userId, (tx) =>
        tx.query(
          `insert into public.vault_keyring (user_id, kdf, wrapped_key) values ($1, $2, $3)
           on conflict (user_id) do update set wrapped_key = excluded.wrapped_key`,
          [alice.userId, kdf(), envelope()],
        ),
      ),
    ).rejects.toThrow(RLS_VIOLATION);
  });

  it("cannot attach an access log entry or view count to another user's share", async () => {
    await expect(
      db.asUser(bob.userId, (tx) => tx.query("select public.share_register_view($1)", [alice.shareId])),
    ).rejects.toThrow(PERMISSION_DENIED);
    const views = await db.pg.query<{ view_count: number }>("select view_count from public.shares where id = $1", [alice.shareId]);
    expect(views.rows[0].view_count).toBe(0);
  });
});

describe("cross-user: server-owned tables are read-only for clients", () => {
  it.each([
    ["vault_item_revisions", "deleted = true"],
    ["share_access_log", "device = 'tampered'"],
    ["rate_limits", "count = 0"],
  ])("authenticated cannot update %s", async (table, assignment) => {
    await expect(db.asUser(bob.userId, (tx) => tx.query(`update public.${table} set ${assignment}`))).rejects.toThrow(
      PERMISSION_DENIED,
    );
  });

  it("authenticated cannot read or write rate limits", async () => {
    await expect(db.asUser(bob.userId, (tx) => tx.query("select * from public.rate_limits"))).rejects.toThrow(
      PERMISSION_DENIED,
    );
    await expect(
      db.asUser(bob.userId, (tx) => tx.query("insert into public.rate_limits (key, count) values ('auth:sign-in:ip:x', 0)")),
    ).rejects.toThrow(PERMISSION_DENIED);
  });

  it("another user's revisions stay invisible even when item ids collide", async () => {
    await db.asUser(bob.userId, async (tx) => {
      await tx.query("select public.vault_upsert_item($1, 'notes', $2, 0, false, now())", [alice.itemId, envelope()]);
      await tx.query("select public.vault_upsert_item($1, 'notes', $2, 1, false, now())", [alice.itemId, envelope()]);
    });
    const seen = await db.asUser(bob.userId, (tx) =>
      tx.query<{ user_id: string }>("select user_id from public.vault_item_revisions where item_id = $1", [alice.itemId]),
    );
    expect(seen.rows.length).toBeGreaterThan(0);
    expect(seen.rows.every((row) => row.user_id === bob.userId)).toBe(true);
  });
});

describe("account deletion", () => {
  it("removes every row the user owns and nothing else", async () => {
    const doomed = await seed(await db.createUser());
    const count = async (userId: string) => {
      const parts = USER_TABLES.map((table) => `(select count(*) from public.${table} where user_id = $1)`).join(" + ");
      const res = await db.pg.query<{ n: number }>(`select (${parts})::int as n`, [userId]);
      return res.rows[0].n;
    };
    expect(await count(doomed.userId)).toBeGreaterThanOrEqual(USER_TABLES.length);
    const before = await count(alice.userId);

    await db.pg.query("delete from auth.users where id = $1", [doomed.userId]);

    expect(await count(doomed.userId)).toBe(0);
    expect(await count(alice.userId)).toBe(before);
  });
});
