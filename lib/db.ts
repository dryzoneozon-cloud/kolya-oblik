type Row = Record<string, unknown>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __oblikDb?: Promise<Query>; __oblikSchema?: Promise<void>; __oblikSchemaV?: number };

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
  return q;
}

// Версія схеми: змініть, коли додаєте таблиці чи колонки, і її застосує навіть уже відкрите підключення.
const SCHEMA = 8;

async function migrate(q: Query) {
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
  // Журнал: сирий голосовий ввід (разом зі звуком) і кожна зміна запису. Нічого не видаляється.
  await q(`CREATE TABLE IF NOT EXISTS voice_log (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    mode text NOT NULL,
    mime text NOT NULL DEFAULT '',
    audio text NOT NULL DEFAULT '',
    transcript text NOT NULL DEFAULT '',
    fields jsonb,
    error text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT ''
  )`);
  await q(`CREATE TABLE IF NOT EXISTS day_history (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    date date NOT NULL,
    action text NOT NULL,
    before jsonb,
    after jsonb,
    source text NOT NULL DEFAULT 'manual',
    voice_id integer
  )`);
  // Витрати з картки (лише списання з виписки), правила «запамʼятати» і журнал завантажених виписок.
  await q(`CREATE TABLE IF NOT EXISTS card_ops (
    id text PRIMARY KEY,
    ts timestamp NOT NULL,
    date date NOT NULL,
    category text NOT NULL,
    description text NOT NULL,
    amount numeric(12,2) NOT NULL,
    card text NOT NULL DEFAULT '',
    status text NOT NULL,
    my_category text,
    statement_id integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz
  )`);
  // Облік відповідей по виписці: чи питали про операцію, пояснення Колі.
  await q(`ALTER TABLE card_ops ADD COLUMN IF NOT EXISTS asked boolean NOT NULL DEFAULT false`);
  await q(`ALTER TABLE card_ops ADD COLUMN IF NOT EXISTS answer_note text`);
  await q(`UPDATE card_ops SET asked = true WHERE NOT asked AND (status = 'question' OR decided_at IS NOT NULL)`);
  await q(`CREATE TABLE IF NOT EXISTS op_rules (
    key text PRIMARY KEY,
    status text NOT NULL,
    my_category text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await q(`CREATE TABLE IF NOT EXISTS statements (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    filename text NOT NULL DEFAULT '',
    source text NOT NULL DEFAULT 'manual',
    period_from date,
    period_to date,
    total integer NOT NULL DEFAULT 0,
    added integer NOT NULL DEFAULT 0,
    questions integer NOT NULL DEFAULT 0
  )`);
  // v7: вхід адміністратора. Перед першою зміною — копія записів у тій самій базі (один раз).
  await q(`CREATE TABLE IF NOT EXISTS backup_v6_days AS SELECT * FROM days`);
  await q(`CREATE TABLE IF NOT EXISTS backup_v6_day_history AS SELECT * FROM day_history`);
  // Хто вніс зарплату і борг: kolya або admin; fixed_request — виправлено за запитом №.
  await q(`ALTER TABLE days ADD COLUMN IF NOT EXISTS money_by text NOT NULL DEFAULT 'kolya'`);
  await q(`ALTER TABLE days ADD COLUMN IF NOT EXISTS fixed_request integer`);
  // Записи адміністратора. state: applied — пішов у день, pending — за дату вже є інша сума, dismissed — закрито.
  await q(`CREATE TABLE IF NOT EXISTS admin_entries (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    date date NOT NULL,
    salary integer NOT NULL,
    debt integer NOT NULL,
    state text NOT NULL DEFAULT 'applied'
  )`);
  // Запити адміністратора на виправлення. state: new, fixed, rejected.
  await q(`CREATE TABLE IF NOT EXISTS fix_requests (
    id serial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    date date NOT NULL,
    text text NOT NULL,
    state text NOT NULL DEFAULT 'new',
    resolved_at timestamptz
  )`);
  // v8: логін і пароль адміністратора задає Коля в застосунку («Ще → Вхід адміністратора»). Пароль — лише хеш scrypt.
  await q(`CREATE TABLE IF NOT EXISTS admin_auth (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    login text NOT NULL,
    salt text NOT NULL,
    hash text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  // Невдалі спроби входу: обмеження підбору PIN і пароля.
  await q(`CREATE TABLE IF NOT EXISTS login_fails (
    id serial PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    kind text NOT NULL,
    ip text NOT NULL DEFAULT ''
  )`);
}

export async function query(text: string, params?: unknown[]): Promise<Row[]> {
  g.__oblikDb ??= connect();
  try {
    const q = await g.__oblikDb;
    if (g.__oblikSchemaV !== SCHEMA) {
      g.__oblikSchemaV = SCHEMA;
      g.__oblikSchema = migrate(q).catch((e) => { g.__oblikSchemaV = undefined; throw e; });
    }
    await g.__oblikSchema;
    return await q(text, params);
  } catch (e) {
    if (!(await g.__oblikDb.catch(() => null))) g.__oblikDb = undefined;
    throw e;
  }
}
