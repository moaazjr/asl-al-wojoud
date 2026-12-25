import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const blocked = /\bdb\s+push\b|\bmigrate\s+resolve\b/i;
function inspect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (![".git", ".next", "node_modules", ".vercel", "coverage"].includes(entry.name)) inspect(file);
    } else if (entry.isFile() && (/\.(?:[cm]?[jt]sx?|sh|ps1|ya?ml|cmd|bash|bat|toml)$/.test(file) ||
      /^(?:Dockerfile.*|Makefile|Procfile|vercel.json|package.json)$/.test(entry.name))) {
      const source = readFileSync(file, "utf8").replace(/\\\r?\n/g, "").replace(/["',`]/g, " ");
      assert(!blocked.test(source), "Unsafe schema command in " + file);
    }
  }
}

assert(blocked.test(["push", "db"].reverse().join(" ")));
inspect(".");
const config = JSON.parse(readFileSync("vercel.json", "utf8"));
assert.equal(config.installCommand, "node scripts/ops/check-build.mjs && npm ci && npx prisma generate");
assert.equal(config.buildCommand, "npm run build");
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
assert.equal(scripts.build, "next build");
for (const hook of ["preinstall","install","postinstall","prepare","prebuild","postbuild"]) assert(!scripts[hook], hook);
