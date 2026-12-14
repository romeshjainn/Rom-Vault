import { SCHEMA_PUSH_COMMAND, type SchemaMigration } from "@/lib/migrations/schema-list";

export type SchemaStatus = "applied" | "pending" | "unknown";
export type SchemaStatusRow = { version: string; name?: string };
export type SchemaRpc = () => PromiseLike<{ data: unknown; error: unknown }>;

const STATUS_MIGRATION = "20261214000200";

export function resolveSchemaStatuses(list: readonly SchemaMigration[], rows: readonly SchemaStatusRow[] | null): Record<string, SchemaStatus> {
  const out: Record<string, SchemaStatus> = {};
  const applied = new Set(rows?.map((row) => row.version));
  const missing: SchemaStatus = applied.has(STATUS_MIGRATION) ? "pending" : "unknown";
  for (const item of list) out[item.version] = applied.has(item.version) ? "applied" : missing;
  if (rows && STATUS_MIGRATION in out) out[STATUS_MIGRATION] = "applied";
  return out;
}

function toRows(data: unknown): SchemaStatusRow[] | null {
  if (!Array.isArray(data)) return null;
  const rows: SchemaStatusRow[] = [];
  for (const entry of data) {
    const version = (entry as { version?: unknown } | null)?.version;
    if (typeof version !== "string") return null;
    const name = (entry as { name?: unknown }).name;
    rows.push({ version, name: typeof name === "string" ? name : undefined });
  }
  return rows;
}

export async function loadSchemaStatuses(list: readonly SchemaMigration[], rpc: SchemaRpc, online = true): Promise<Record<string, SchemaStatus>> {
  if (!online) return resolveSchemaStatuses(list, null);
  try {
    const { data, error } = await rpc();
    if (error) return resolveSchemaStatuses(list, null);
    return resolveSchemaStatuses(list, toRows(data));
  } catch {
    return resolveSchemaStatuses(list, null);
  }
}

export function pendingSchema(list: readonly SchemaMigration[], statuses: Record<string, SchemaStatus>): SchemaMigration[] {
  return list.filter((item) => statuses[item.version] === "pending");
}

export function pushInstructions(pending: readonly SchemaMigration[]): string {
  const lines = ["Run these in the project folder, signed in to Supabase (npx supabase@latest login) and linked (npx supabase@latest link):", SCHEMA_PUSH_COMMAND, "", "This applies, in order:"];
  for (const item of pending) lines.push(item.file);
  return lines.join("\n");
}
