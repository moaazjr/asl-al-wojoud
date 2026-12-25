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
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE \"C\"",
  );
  return rows.map((r) => r.tablename);
}

export async function tableRows(client, table) {
  const { rows } = await client.query(`SELECT row_to_json(x)::text AS j FROM ${quoteIdent(table)} x`);
  return rows.map((r) => r.j).sort();
}

export async function schemaSnapshot(client) {
  const columns = (await client.query(
    `SELECT c.relname AS table_name, a.attname AS column_name, format_type(a.atttypid, a.atttypmod) AS type,
            a.attnotnull AS not_null, pg_get_expr(d.adbin, d.adrelid) AS column_default
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r'
       JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
       LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attnum > 0 AND NOT a.attisdropped
      ORDER BY c.relname COLLATE "C", a.attname COLLATE "C"`,
  )).rows;
  const enums = (await client.query(
    "SELECT t.typname, e.enumlabel, e.enumsortorder FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' ORDER BY t.typname COLLATE \"C\", e.enumsortorder",
  )).rows.map((r) => ({ ...r, enumsortorder: Number(r.enumsortorder) }));
  const constraints = (await client.query(
    "SELECT conrelid::regclass::text AS table_name, conname, contype, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public' AND contype <> 'n' ORDER BY 1 COLLATE \"C\", 2 COLLATE \"C\"",
  )).rows;
  const indexes = (await client.query(
    "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1 COLLATE \"C\", 2 COLLATE \"C\"",
  )).rows;
  const stable = (list) => list.map((x) => JSON.stringify(x)).sort().map((x) => JSON.parse(x));
  return { columns: stable(columns), enums: stable(enums), constraints: stable(constraints), indexes: stable(indexes) };
}
