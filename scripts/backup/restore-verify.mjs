import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { connect, quoteIdent, listTables, tableRows, schemaSnapshot, endpointOf } from "./db.mjs";

const [mode, backupDir] = process.argv.slice(2);
if (!["load", "verify"].includes(mode) || !backupDir) {
  throw new Error("Usage: node scripts/backup/restore-verify.mjs <load|verify> <backup-dir>  (reads TARGET_DATABASE_URL)");
}

const targetUrl = process.env.TARGET_DATABASE_URL;
for (const name of ["PRODUCTION_DATABASE_URL", "SOURCE_DATABASE_URL"]) {
  const other = process.env[name];
  if (other && endpointOf(other) === endpointOf(targetUrl)) {
    throw new Error(`Refusing: TARGET_DATABASE_URL points at the same endpoint as ${name}`);
  }
}

const manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf8"));
const backupSchema = JSON.parse(readFileSync(join(backupDir, "schema.json"), "utf8"));
const tables = Object.keys(manifest.tables);
const rowsOf = (t) => {
  const file = join(backupDir, "tables", `${t}.jsonl`);
  const body = existsSync(file) ? readFileSync(file, "utf8") : "";
  const digest = createHash("sha256").update(body).digest("hex");
  if (digest !== manifest.tables[t].sha256) throw new Error(`Backup file for ${t} does not match its manifest checksum`);
  return body.split("\n").filter(Boolean);
};

const client = await connect(targetUrl);

if (mode === "load") {
  for (const t of tables) {
    const n = Number((await client.query(`SELECT count(*)::int AS n FROM ${quoteIdent(t)}`)).rows[0].n);
    if (n > 0) throw new Error(`Refusing: target table ${t} is not empty`);
  }
  const fks = (await client.query(
    "SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent FROM pg_constraint WHERE contype='f'",
  )).rows.map((r) => ({ child: r.child.replace(/"/g, ""), parent: r.parent.replace(/"/g, "") }));
  const order = [];
  const visit = (t, seen = new Set()) => {
    if (order.includes(t) || seen.has(t)) return;
    seen.add(t);
    for (const fk of fks) if (fk.child === t && fk.parent !== t) visit(fk.parent, seen);
    order.push(t);
  };
  tables.forEach((t) => visit(t));
  await client.query("BEGIN");
  for (const t of order) {
    const rows = rowsOf(t);
    if (!rows.length) continue;
    await client.query(
      `INSERT INTO ${quoteIdent(t)} SELECT * FROM json_populate_recordset(NULL::${quoteIdent(t)}, $1::json)`,
      ["[" + rows.join(",") + "]"],
    );
  }
  await client.query("COMMIT");
}

const targetTables = await listTables(client);
const missing = tables.filter((t) => !targetTables.includes(t));
const extra = targetTables.filter((t) => !tables.includes(t));
const targetSchema = await schemaSnapshot(client);
const schemaMatches = JSON.stringify(targetSchema) === JSON.stringify(backupSchema);
if (!schemaMatches) {
  for (const part of Object.keys(backupSchema)) {
    const a = (backupSchema[part] ?? []).map((x) => JSON.stringify(x));
    const b = (targetSchema[part] ?? []).map((x) => JSON.stringify(x));
    const onlyBackup = a.filter((x) => !b.includes(x));
    const onlyTarget = b.filter((x) => !a.includes(x));
    if (!onlyBackup.length && !onlyTarget.length && a.join("\n") !== b.join("\n")) {
      console.log(`schema part "${part}" has the same entries in a different order`);
    }
    if (onlyBackup.length || onlyTarget.length) {
      console.log(`schema part "${part}" differs`);
      for (const x of onlyBackup.slice(0, 10)) console.log("  only in backup:", x);
      for (const x of onlyTarget.slice(0, 10)) console.log("  only in restore:", x);
    }
  }
}

let ok = missing.length === 0 && extra.length === 0 && schemaMatches;
const report = {};
for (const t of tables) {
  if (missing.includes(t)) {
    report[t] = { backup: manifest.tables[t].rows, restored: null, identical: false };
    continue;
  }
  const restored = await tableRows(client, t);
  const original = rowsOf(t);
  const identical = restored.length === original.length && restored.every((r, i) => r === original[i]);
  if (!identical) ok = false;
  report[t] = { backup: original.length, restored: restored.length, identical };
}
await client.end();

console.table(report);
console.log(JSON.stringify({ schemaMatches, missingTables: missing, extraTables: extra }));
if (!ok) {
  console.error("RESTORE VERIFICATION FAILED");
  process.exit(1);
}
console.log("RESTORE VERIFIED");
