import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { connect, listTables, tableRows, schemaSnapshot } from "./db.mjs";

const outDir = process.argv[2];
if (!outDir) throw new Error("Usage: node scripts/backup/export.mjs <out-dir>  (reads SOURCE_DATABASE_URL)");

const client = await connect(process.env.SOURCE_DATABASE_URL);
await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");

const meta = (await client.query("SELECT now() AS at, current_database() AS db, current_setting('server_version') AS version")).rows[0];
const tables = await listTables(client);
mkdirSync(join(outDir, "tables"), { recursive: true });

const manifest = {
  format: "asl-backup/1",
  exportedAt: new Date(meta.at).toISOString(),
  database: meta.db,
  serverVersion: meta.version,
  snapshot: "REPEATABLE READ READ ONLY",
  tables: {},
};

for (const table of tables) {
  const rows = await tableRows(client, table);
  const body = rows.length ? rows.join("\n") + "\n" : "";
  writeFileSync(join(outDir, "tables", `${table}.jsonl`), body, "utf8");
  manifest.tables[table] = { rows: rows.length, sha256: createHash("sha256").update(body).digest("hex") };
}

const schema = await schemaSnapshot(client);
manifest.schemaSha256 = createHash("sha256").update(JSON.stringify(schema)).digest("hex");
writeFileSync(join(outDir, "schema.json"), JSON.stringify(schema, null, 2), "utf8");

await client.query("COMMIT");
await client.end();

writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
const summary = Object.fromEntries(Object.entries(manifest.tables).map(([t, v]) => [t, v.rows]));
console.log(JSON.stringify({ exportedAt: manifest.exportedAt, tables: summary }, null, 1));
