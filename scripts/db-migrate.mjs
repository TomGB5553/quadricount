// Apply pending migrations from supabase/migrations/ to the hosted database
// over HTTPS (Supabase Management API, port 443).
//
// Why not `npx supabase db push`? It talks to Postgres directly on ports
// 5432/6543, which some networks (e.g. campus Wi-Fi) block. HTTPS always works.
//
// Needs SUPABASE_ACCESS_TOKEN in .env.local: a personal access token from
// https://supabase.com/dashboard/account/tokens (never commit it).
//
//   node scripts/db-migrate.mjs            → apply pending migrations
//   node scripts/db-migrate.mjs --dry-run  → only list what would be applied
//
// Each migration runs in one transaction together with its bookkeeping row in
// supabase_migrations.schema_migrations, so `supabase db push` / `migration
// list` stay in sync when used from a network where they work.

import { readFileSync, readdirSync } from "node:fs";

const dryRun = process.argv.includes("--dry-run");

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
    .filter(Boolean)
    .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "")]),
);
const token = process.env.SUPABASE_ACCESS_TOKEN ?? env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error(
    "Missing SUPABASE_ACCESS_TOKEN in .env.local.\n" +
      "Create one at https://supabase.com/dashboard/account/tokens",
  );
  process.exit(1);
}
const ref = readFileSync("supabase/.temp/project-ref", "utf8").trim();

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body}`);
  return JSON.parse(body);
}

const quote = (s) => `'${s.replaceAll("'", "''")}'`;

const applied = new Set(
  (await sql("select version from supabase_migrations.schema_migrations")).map((r) => r.version),
);
const pending = readdirSync("supabase/migrations")
  .filter((f) => /^\d+_.+\.sql$/.test(f))
  .sort()
  .map((f) => ({ file: f, version: f.split("_")[0], name: f.replace(/^\d+_|\.sql$/g, "") }))
  .filter((m) => !applied.has(m.version));

if (pending.length === 0) {
  console.log("Database is up to date.");
  process.exit(0);
}

for (const m of pending) {
  if (dryRun) {
    console.log(`would apply ${m.file}`);
    continue;
  }
  const body = readFileSync(`supabase/migrations/${m.file}`, "utf8");
  await sql(
    `begin;\n${body}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values (${quote(m.version)}, ${quote(m.name)});\ncommit;`,
  );
  console.log(`applied ${m.file}`);
}
