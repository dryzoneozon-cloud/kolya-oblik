// Завантажує data/seed-2026.json у базу.
// Локально:  node scripts/seed.mjs            (сервер розробки має бути зупинений)
// На Neon:   DATABASE_URL=... node scripts/seed.mjs
import { readFileSync, mkdirSync } from "fs";

const days = JSON.parse(readFileSync(process.argv[2] ?? "data/seed-2026.json", "utf8")).map((d) => ({ note: "", ...d }));
const SQL = `INSERT INTO days (date, salary, tips, cash, debt, expenses, note)
  SELECT (x->>'date')::date, (x->>'salary')::int, (x->>'tips')::int, (x->>'cash')::int,
         (x->>'debt')::int, (x->>'expenses')::int, x->>'note'
  FROM jsonb_array_elements($1::jsonb) x
  ON CONFLICT (date) DO NOTHING`;
const CHECK = `SELECT count(*)::int AS rows, sum(salary)::int AS salary, sum(tips)::int AS tips, sum(cash)::int AS cash, sum(debt)::int AS debt FROM days`;

let q;
if (process.env.DATABASE_URL) {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);
  q = (t, p = []) => sql.query(t, p);
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  mkdirSync(".data", { recursive: true });
  const pg = new PGlite(".data/pg");
  q = async (t, p = []) => (await pg.query(t, p)).rows;
}
await q(SQL, [JSON.stringify(days)]);
console.log("у файлі:", days.length, "| у базі:", (await q(CHECK))[0]);
process.exit(0);
