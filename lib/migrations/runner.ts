import type { SchemaMigration } from "@/lib/migrations/schema-list";
import type { SchemaStatus } from "@/lib/migrations/schema-status";
import type { CommitSave, VaultState } from "@/lib/vault-store-core";

export type MigrationStatus = "pending" | "applying" | "applied" | "failed";
export type MigrationRecord = { id: string; appliedAt: string };

export type DataMigration = {
  id: string;
  title: string;
  description: string;
  requiresSchema?: RegExp;
  requiresMessage?: string;
  detect(state: VaultState): boolean;
  plan(state: VaultState): CommitSave[];
};

export type RunContext = {
  state: VaultState;
  history: readonly MigrationRecord[];
  schema: readonly SchemaMigration[];
  statuses: Record<string, SchemaStatus>;
  commit(saves: readonly CommitSave[]): boolean;
  record(history: MigrationRecord[]): void;
  now(): string;
};

export type RunResult = { ok: true; changed: boolean } | { ok: false; reason: string };

export function withRecord(history: readonly MigrationRecord[], id: string, appliedAt: string): MigrationRecord[] {
  return history.some((entry) => entry.id === id) ? [...history] : [...history, { id, appliedAt }];
}

export function blockedReason(migration: DataMigration, schema: readonly SchemaMigration[], statuses: Record<string, SchemaStatus>): string | null {
  if (!migration.requiresSchema) return null;
  const needed = schema.filter((item) => migration.requiresSchema!.test(item.name));
  const message = migration.requiresMessage ?? "A database update has to be applied first.";
  if (needed.length === 0) return `${message} It isn't part of this build yet.`;
  const missing = needed.filter((item) => statuses[item.version] !== "applied");
  if (missing.length === 0) return null;
  const unknown = missing.some((item) => statuses[item.version] === "unknown");
  return unknown
    ? "Vault can't confirm which database updates are applied, so this stays off until it can. Go online and check again."
    : `${message} Run "npx supabase@latest db push --remote" first, then check again.`;
}

export function migrationStatus(migration: DataMigration, state: VaultState, history: readonly MigrationRecord[], failed: ReadonlySet<string>, running: string | null): MigrationStatus | "none" {
  if (running === migration.id) return "applying";
  if (history.some((entry) => entry.id === migration.id)) return "applied";
  if (failed.has(migration.id)) return "failed";
  return migration.detect(state) ? "pending" : "none";
}

export function runDataMigration(migration: DataMigration, ctx: RunContext): RunResult {
  const blocked = blockedReason(migration, ctx.schema, ctx.statuses);
  if (blocked) return { ok: false, reason: blocked };
  try {
    let changed = false;
    if (migration.detect(ctx.state)) {
      const saves = migration.plan(ctx.state);
      if (saves.length > 0) {
        if (!ctx.commit(saves)) return { ok: false, reason: "Vault couldn't save the changes. Nothing was recorded; you can retry." };
        changed = true;
      }
    }
    ctx.record(withRecord(ctx.history, migration.id, ctx.now()));
    return { ok: true, changed };
  } catch (error) {
    return { ok: false, reason: error instanceof Error && error.message ? "The migration failed. Nothing was recorded; you can retry." : "The migration failed. You can retry." };
  }
}
