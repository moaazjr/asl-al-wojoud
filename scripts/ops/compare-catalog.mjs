import { readFileSync } from "node:fs";
import { connect } from "../backup/db.mjs";

const evidencePath = process.argv[2];
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
const client = await connect(process.env.TARGET_DATABASE_URL);

let ok = true;
for (const [table, expected] of Object.entries(evidence.tables)) {
  const columns = (await client.query(
    "SELECT column_name, data_type, is_nullable, column_default, ordinal_position FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",
    [table],
  )).rows;
  const constraints = (await client.query(
    "SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = format('public.%I', $1::text)::regclass AND contype <> 'n' ORDER BY conname",
    [table],
  )).rows;
  const indexes = (await client.query(
    "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename=$1 ORDER BY indexname",
    [table],
  )).rows;
  const checks = {
    columns: JSON.stringify(columns) === JSON.stringify(expected.columns),
    constraints: JSON.stringify(constraints) === JSON.stringify(expected.constraints),
    indexes: JSON.stringify(indexes) === JSON.stringify(expected.indexes),
  };
  if (!Object.values(checks).every(Boolean)) ok = false;
  console.log(table, JSON.stringify(checks));
}
await client.end();
if (!ok) {
  console.error("CATALOG DIFFERS FROM PRODUCTION EVIDENCE");
  process.exit(1);
}
console.log("CATALOG MATCHES PRODUCTION EVIDENCE");
