import { PrismaNeon } from "@prisma/adapter-neon";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error(key);
  return value;
}

async function verifiedTarget() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production" ||
      process.env.NEXT_PUBLIC_ANALYTICS_ENV !== "preview") throw new Error();
  const url = new URL(required("PREVIEW_SEED_URL"));
  if (url.protocol !== "postgresql:" || url.hash) throw new Error();
  if (url.hostname === "127.0.0.1" && url.pathname === "/asl_preview" && !url.search) return url.href;
  if (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) ||
      url.search !== "?sslmode=verify-full" || url.port || url.hostname.includes("-pooler.")) throw new Error();
  const project = required("PREVIEW_NEON_PROJECT");
  const branch = required("PREVIEW_NEON_BRANCH");
  if (!/^[a-z0-9-]+$/.test(project) || !/^br-[a-z0-9-]+$/.test(branch)) throw new Error();
  async function get(path: string) {
    const response = await fetch("https://console.neon.tech/api/v2/projects/" + project + "/" + path, {
      headers: { Authorization: "Bearer " + required("PREVIEW_NEON_API_KEY") }, redirect: "error",
    });
    if (!response.ok) throw new Error();
    return response.json();
  }
  const info = (await get("branches/" + branch)).branch;
  if (info.id !== branch || info.name !== "preview" || info.default !== false || info.protected !== false) throw new Error();
  const endpoint = (await get("endpoints/" + url.hostname.split(".")[0])).endpoint;
  if (endpoint.branch_id !== branch || endpoint.host !== url.hostname || endpoint.type !== "read_write") throw new Error();
  return url.href;
}

async function main() {
  const users = (["ADMIN", "USER"] as const).map(role => {
    const email = required("PREVIEW_" + role + "_EMAIL").toLowerCase();
    const password = required("PREVIEW_" + role + "_PASSWORD");
    if (!/^[a-z0-9._+-]+@example\.test$/.test(email) || password.trim().length < 20 || password.length > 200) throw new Error();
    const salt = randomBytes(16).toString("hex");
    return { id: "preview-only-" + role, role, name: "Preview " + role, email,
      passwordHash: salt + ":" + scryptSync(password, salt, 64).toString("hex") };
  });
  if (users[0].email === users[1].email || process.env.PREVIEW_ADMIN_PASSWORD === process.env.PREVIEW_USER_PASSWORD) throw new Error();
  const connectionString = await verifiedTarget();
  const driver = process.env.DATABASE_DRIVER || "pg";
  if (driver !== "pg" && driver !== "neon-ws") throw new Error();
  if (driver === "neon-ws" && !new URL(connectionString).hostname.endsWith(".neon.tech")) throw new Error();
  const adapter = driver === "neon-ws" ? new PrismaNeon({ connectionString }) : new PrismaPg({ connectionString });
  const client = new PrismaClient({ adapter });
  try {
    await client.$transaction(async tx => {
      if (await tx.user.count({ where: { NOT: { email: { endsWith: "@example.test" } } } })) throw new Error();
      for (const data of users) {
        const existing = await tx.user.findUnique({ where: { id: data.id } });
        if (!existing) await tx.user.create({ data });
        else {
          if (existing.email !== data.email || existing.role !== data.role) throw new Error();
          await tx.session.deleteMany({ where: { userId: data.id } });
          await tx.user.update({ where: { id: data.id }, data: { passwordHash: data.passwordHash } });
        }
      }
    });
    console.log("Preview accounts ready");
  } finally { await client.$disconnect(); }
}
main().catch(() => { console.error("Preview seed refused or failed"); process.exitCode = 1; });
