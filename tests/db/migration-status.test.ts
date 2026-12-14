import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PERMISSION_DENIED } from "./fixtures";
import { createTestDb, type TestDb } from "./harness";

let db: TestDb;
let ownerId: string;
let otherId: string;

beforeAll(async () => {
  db = await createTestDb();
  ownerId = await db.createUser();
  otherId = await db.createUser();
  await db.pg.query("insert into public.vault_owner (user_id) values ($1)", [ownerId]);
});

afterAll(async () => {
  await db.close();
});

const SQL = "select * from public.vault_migration_status()";
const asOwner = async () => (await db.asUser(ownerId, (tx) => tx.query(SQL))).rows;

describe("vault_migration_status", () => {
  it("returns nothing when the CLI history table doesn't exist", async () => {
    expect(await asOwner()).toEqual([]);
  });

  it("is refused to everyone but the owner with a live session", async () => {
    await expect(db.asAnon((tx) => tx.query(SQL))).rejects.toThrow(PERMISSION_DENIED);
    await expect(db.asServiceRole((tx) => tx.query(SQL))).rejects.toThrow(PERMISSION_DENIED);
    await expect(db.asUser(otherId, (tx) => tx.query(SQL))).rejects.toThrow("VAULT_NOT_OWNER");
    await expect(db.asSession(ownerId, null, (tx) => tx.query(SQL))).rejects.toThrow("VAULT_SESSION_REVOKED");
  });

  it("lists versions, with or without a name column", async () => {
    await db.pg.exec(`create schema supabase_migrations;
      create table supabase_migrations.schema_migrations (version text primary key, statements text[]);
      insert into supabase_migrations.schema_migrations values ('20261128000200', '{select 1}'), ('20261128000100', null);`);
    expect(await asOwner()).toEqual([
      { version: "20261128000100", name: null },
      { version: "20261128000200", name: null },
    ]);
    await db.pg.exec(`alter table supabase_migrations.schema_migrations add column name text;
      update supabase_migrations.schema_migrations set name = 'vault_core' where version = '20261128000100';`);
    expect((await asOwner())[0]).toEqual({ version: "20261128000100", name: "vault_core" });
  });
});
