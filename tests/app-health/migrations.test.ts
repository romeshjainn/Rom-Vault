import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { SCHEMA_MIGRATIONS, parseMigrationFile } from "@/lib/migrations/schema-list";
import { loadSchemaStatuses, pendingSchema, resolveSchemaStatuses } from "@/lib/migrations/schema-status";
import { blockedReason, migrationStatus, runDataMigration, type DataMigration, type RunContext } from "@/lib/migrations/runner";
import type { VaultState } from "@/lib/vault-store-core";

describe("schema migration list", () => {
  it("never calls old migrations pending when the database keeps no migration history", () => {
    const resolved = resolveSchemaStatuses(SCHEMA_MIGRATIONS, []);
    expect(pendingSchema(SCHEMA_MIGRATIONS, resolved)).toEqual([]);
    expect(resolved["20261214000200"]).toBe("applied");
    expect(resolved[SCHEMA_MIGRATIONS[0].version]).toBe("unknown");
  });

  it("matches supabase/migrations exactly", () => {
    const files = readdirSync(join(process.cwd(), "supabase", "migrations")).filter((file) => file.endsWith(".sql")).sort();
    expect(SCHEMA_MIGRATIONS.map((item) => item.file)).toEqual(files);
    for (const file of files) expect(parseMigrationFile(file)).not.toBeNull();
  });

  it("reports applied, pending and unknown", async () => {
    const list = SCHEMA_MIGRATIONS.slice(0, 3);
    const rows = [{ version: list[0].version, name: list[0].name }, { version: "20261214000200", name: "migration_status" }];
    const resolved = resolveSchemaStatuses(list, rows);
    expect(Object.values(resolved)).toEqual(["applied", "pending", "pending"]);
    expect(pendingSchema(list, resolved)).toHaveLength(2);
    expect(Object.values(await loadSchemaStatuses(list, async () => ({ data: rows, error: null })))).toEqual(["applied", "pending", "pending"]);
    expect(new Set(Object.values(await loadSchemaStatuses(list, async () => ({ data: null, error: { message: "missing" } }))))).toEqual(new Set(["unknown"]));
    expect(new Set(Object.values(await loadSchemaStatuses(list, async () => { throw new Error("x"); })))).toEqual(new Set(["unknown"]));
    expect(new Set(Object.values(await loadSchemaStatuses(list, async () => ({ data: rows, error: null }), false)))).toEqual(new Set(["unknown"]));
  });
});

const schema = [{ version: "20270101000100", name: "debts_collection", file: "20270101000100_debts_collection.sql" }];

function migration(over: Partial<DataMigration> = {}): DataMigration & { pending: boolean } {
  const m: DataMigration & { pending: boolean } = {
    id: "m1",
    title: "Move",
    description: "d",
    requiresSchema: /debts/,
    pending: true,
    detect: (): boolean => m.pending,
    plan: () => [{ key: "debts", item: { id: "d1" } }] as never,
    ...over,
  };
  return m;
}

function ctx(over: Partial<RunContext> = {}): RunContext {
  return {
    state: {} as VaultState,
    history: [],
    schema,
    statuses: { [schema[0].version]: "applied" },
    commit: () => true,
    record: vi.fn(),
    now: () => "2026-12-14T00:00:00.000Z",
    ...over,
  };
}

describe("data migration runner", () => {
  it("is blocked until the schema migration is applied", () => {
    const m = migration();
    expect(blockedReason(m, schema, { [schema[0].version]: "pending" })).toMatch(/db push/);
    expect(blockedReason(m, schema, { [schema[0].version]: "unknown" })).toMatch(/can't confirm/);
    expect(blockedReason(m, [], {})).toMatch(/isn't part of this build/);
    const record = vi.fn();
    const commit = vi.fn(() => true);
    const result = runDataMigration(m, ctx({ statuses: { [schema[0].version]: "pending" }, commit, record }));
    expect(result.ok).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it("commits then records only on success", () => {
    const record = vi.fn();
    const result = runDataMigration(migration(), ctx({ record }));
    expect(result).toEqual({ ok: true, changed: true });
    expect(record).toHaveBeenCalledWith([{ id: "m1", appliedAt: "2026-12-14T00:00:00.000Z" }]);
  });

  it("does not record after a failed commit or a throw, and retry succeeds", () => {
    const m = migration();
    const record = vi.fn();
    expect(runDataMigration(m, ctx({ commit: () => false, record })).ok).toBe(false);
    expect(runDataMigration(m, ctx({ commit: () => { throw new Error("boom"); }, record })).ok).toBe(false);
    expect(record).not.toHaveBeenCalled();
    expect(runDataMigration(m, ctx({ record }))).toEqual({ ok: true, changed: true });
    expect(record).toHaveBeenCalledTimes(1);
  });

  it("is idempotent: nothing to move records without committing, and history never duplicates", () => {
    const m = migration();
    m.pending = false;
    const commit = vi.fn(() => true);
    const record = vi.fn();
    expect(runDataMigration(m, ctx({ commit, record }))).toEqual({ ok: true, changed: false });
    expect(commit).not.toHaveBeenCalled();
    runDataMigration(m, ctx({ record, history: [{ id: "m1", appliedAt: "x" }] }));
    expect(record).toHaveBeenLastCalledWith([{ id: "m1", appliedAt: "x" }]);
  });

  it("derives status", () => {
    const m = migration();
    const s = {} as VaultState;
    expect(migrationStatus(m, s, [], new Set(), null)).toBe("pending");
    expect(migrationStatus(m, s, [], new Set(), "m1")).toBe("applying");
    expect(migrationStatus(m, s, [], new Set(["m1"]), null)).toBe("failed");
    expect(migrationStatus(m, s, [{ id: "m1", appliedAt: "x" }], new Set(), null)).toBe("applied");
    m.pending = false;
    expect(migrationStatus(m, s, [], new Set(), null)).toBe("none");
  });
});
