import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export async function connect(url) {
  if (!url) throw new Error("Missing database URL");
  if (process.env.BACKUP_DRIVER === "neon-ws") {
    const { Client, neonConfig } = require("@neondatabase/serverless");
    neonConfig.webSocketConstructor = globalThis.WebSocket;
    const client = new Client({ connectionString: url });
    await client.connect();
    return client;
  }
  const { Client } = require("pg");
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

export function endpointOf(url) {
  const host = new URL(url).hostname;
  return host.split(".")[0].replace(/-pooler$/, "");
}

export async function listTables(client) {
  const { rows } = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name",
  );
  return rows.map((r) => r.table_name);
}

export async function tableRows(client, table) {
  const { rows } = await client.query(`SELECT row_to_json(x)::text AS j FROM ${quoteIdent(table)} x`);
  return rows.map((r) => r.j).sort();
}

export async function schemaSnapshot(client) {
  const columns = (await client.query(
    "SELECT table_name, ordinal_position, column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position",
  )).rows;
  const enums = (await client.query(
    "SELECT t.typname, e.enumlabel, e.enumsortorder FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' ORDER BY t.typname, e.enumsortorder",
  )).rows.map((r) => ({ ...r, enumsortorder: Number(r.enumsortorder) }));
  const constraints = (await client.query(
    "SELECT conrelid::regclass::text AS table_name, conname, contype, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public' AND contype <> 'n' ORDER BY 1,2",
  )).rows;
  const indexes = (await client.query(
    "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2",
  )).rows;
  return { columns, enums, constraints, indexes };
}
