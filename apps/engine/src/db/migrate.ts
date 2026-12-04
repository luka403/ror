// Applies db/migrations/*.sql in filename order, once each.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "./client.ts";

const dir = resolve(import.meta.dirname, "../../../../db/migrations");

await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const applied = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(file)) continue;
  const body = readFileSync(resolve(dir, file), "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(body);
    await tx`insert into schema_migrations (name) values (${file})`;
  });
  console.log(`applied ${file}`);
}
await sql.end();
