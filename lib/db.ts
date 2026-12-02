type Row = Record<string, unknown>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __oblikDb?: Promise<Query> };

async function connect(): Promise<Query> {
  let q: Query;
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    q = (text, params = []) => sql.query(text, params) as Promise<Row[]>;
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL не задано");
    // Локальна розробка: Postgres у файлі, без сервера.
    const { PGlite } = await import("@electric-sql/pglite");
    (await import("fs")).mkdirSync(".data", { recursive: true });
    const pg = new PGlite(process.env.PGLITE_DIR ?? ".data/pg");
    q = async (text, params = []) => (await pg.query<Row>(text, params)).rows;
  }
  await q(`CREATE TABLE IF NOT EXISTS days (
    date date PRIMARY KEY,
    salary integer NOT NULL DEFAULT 0,
    tips integer NOT NULL DEFAULT 0,
    cash integer NOT NULL DEFAULT 0,
    debt integer NOT NULL DEFAULT 0,
    expenses integer NOT NULL DEFAULT 0,
    note text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await q(`CREATE TABLE IF NOT EXISTS reports (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    text text NOT NULL,
    screen text NOT NULL DEFAULT '',
    device text NOT NULL DEFAULT '',
    image text NOT NULL DEFAULT '',
    done boolean NOT NULL DEFAULT false
  )`);
  return q;
}

export async function query(text: string, params?: unknown[]): Promise<Row[]> {
  g.__oblikDb ??= connect();
  try {
    return await (await g.__oblikDb)(text, params);
  } catch (e) {
    if (!(await g.__oblikDb.catch(() => null))) g.__oblikDb = undefined;
    throw e;
  }
}
