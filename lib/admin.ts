import { query } from "./db";
import type { AdminEntry, FixRequest } from "./types";

const kyivToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(new Date());

function validDate(v: unknown): string {
  const date = String(v ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new Error("Некоректна дата");
  }
  return date;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

function money(v: unknown, label: string): number {
  const n = Number(v ?? 0);
  if (!Number.isInteger(n) || n < 0 || n > 1_000_000) throw new Error(`Некоректна сума: ${label}`);
  return n;
}

/** Що адміністратор може внести: дата не в майбутньому і не давніше 62 днів, зарплата більше нуля, борг не більший за зарплату. */
export function cleanAdminInput(input: unknown, today = kyivToday()): { date: string; salary: number; debt: number } {
  const o = (input ?? {}) as Record<string, unknown>;
  const date = validDate(o.date);
  const ago = daysBetween(date, today);
  if (ago < 0) throw new Error("Некоректна дата: ще не настала");
  if (ago > 62) throw new Error("Некоректна дата: давніше двох місяців. Напишіть Колі");
  const salary = money(o.salary, "зарплата");
  const debt = money(o.debt, "борг");
  if (salary === 0) throw new Error("Некоректна сума: впишіть зарплату");
  if (debt > salary) throw new Error("Некоректна сума: борг більший за зарплату");
  return { date, salary, debt };
}

/**
 * Запис адміністратора. Якщо за дату ще немає зарплати й боргу — одразу йде в день Колі.
 * Якщо вже є — зберігається окремо, а день позначається «розбіжність», доки Коля не вирішить.
 */
export async function addAdminEntry(input: unknown, today?: string): Promise<{ state: "applied" | "pending" }> {
  const { date, salary, debt } = cleanAdminInput(input, today);
  const cur = (await query(`SELECT salary, debt FROM days WHERE date = $1::date`, [date]))[0] as { salary: number; debt: number } | undefined;
  const free = !cur || (cur.salary === 0 && cur.debt === 0);
  await query(`INSERT INTO admin_entries (date, salary, debt, state) VALUES ($1::date, $2, $3, $4)`, [date, salary, debt, free ? "applied" : "pending"]);
  if (free) await setMoney(date, salary, debt, "admin", null, "admin");
  return { state: free ? "applied" : "pending" };
}

/** Записує зарплату і борг у день (на руки = зарплата − борг), не чіпаючи чай, витрати й нотатку. */
async function setMoney(date: string, salary: number, debt: number, by: "admin" | "kolya", fixedRequest: number | null, source: string) {
  const cash = Math.max(salary - debt, 0);
  await query(
    `INSERT INTO day_history (date, action, before, after, source)
     SELECT $1::date, CASE WHEN d.date IS NULL THEN 'create' ELSE 'update' END,
            CASE WHEN d.date IS NULL THEN NULL ELSE jsonb_build_object('salary', d.salary, 'tips', d.tips, 'cash', d.cash, 'debt', d.debt, 'expenses', d.expenses, 'note', d.note) END,
            jsonb_build_object('salary', $2::int, 'tips', coalesce(d.tips, 0), 'cash', $3::int, 'debt', $4::int, 'expenses', coalesce(d.expenses, 0), 'note', coalesce(d.note, '')),
            $5
     FROM (SELECT 1) one LEFT JOIN days d ON d.date = $1::date`,
    [date, salary, cash, debt, source],
  );
  await query(
    `INSERT INTO days (date, salary, cash, debt, money_by, fixed_request) VALUES ($1::date, $2, $3, $4, $5, $6)
     ON CONFLICT (date) DO UPDATE SET salary = EXCLUDED.salary, cash = EXCLUDED.cash, debt = EXCLUDED.debt,
       money_by = EXCLUDED.money_by, fixed_request = EXCLUDED.fixed_request, updated_at = now()`,
    [date, salary, cash, debt, by, fixedRequest],
  );
}

const ENTRY_COLS = `e.id, to_char(e.created_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "createdAt", to_char(e.date, 'YYYY-MM-DD') AS date, e.salary, e.debt, e.state`;

/** Розбіжності: відкриті записи адміністратора, суми яких не збігаються з днем Колі. */
export async function listConflicts(): Promise<AdminEntry[]> {
  return (await query(
    `SELECT ${ENTRY_COLS} FROM admin_entries e LEFT JOIN days d ON d.date = e.date
     WHERE e.state IN ('applied', 'pending') AND (d.date IS NULL OR d.salary <> e.salary OR d.debt <> e.debt)
     ORDER BY e.date, e.id`,
  )) as AdminEntry[];
}

/** Коля вирішує розбіжність: лишити запис адміністратора (entryId) або свій (null). */
export async function resolveConflict(date: string, entryId: number | null): Promise<void> {
  date = validDate(date);
  if (entryId !== null) {
    const e = (await query(`SELECT salary, debt FROM admin_entries WHERE id = $1 AND date = $2::date AND state IN ('applied', 'pending')`, [entryId, date]))[0] as
      | { salary: number; debt: number }
      | undefined;
    if (!e) throw new Error("Некоректний запис: вже вирішено");
    await setMoney(date, e.salary, e.debt, "admin", null, "conflict");
    await query(`UPDATE admin_entries SET state = 'applied' WHERE id = $1`, [entryId]);
    await query(`UPDATE admin_entries SET state = 'dismissed' WHERE date = $1::date AND id <> $2 AND state IN ('applied', 'pending')`, [date, entryId]);
  } else {
    await query(`UPDATE admin_entries SET state = 'dismissed' WHERE date = $1::date AND state IN ('applied', 'pending')`, [date]);
  }
}

/**
 * Коля сам змінив зарплату або борг у дні, де стояв запис адміністратора: його правка головна,
 * тож уже застосовані записи адміністратора за цю дату закриваються. Записи, що чекають (pending), лишаються розбіжністю.
 */
export async function afterKolyaSave(date: string, before: { salary: number; debt: number; money_by: string } | undefined, after: { salary: number; debt: number }) {
  const changed = !before || before.salary !== after.salary || before.debt !== after.debt;
  if (!changed) return;
  await query(`UPDATE days SET money_by = 'kolya', fixed_request = NULL WHERE date = $1::date`, [date]);
  if (before?.money_by === "admin") await query(`UPDATE admin_entries SET state = 'dismissed' WHERE date = $1::date AND state = 'applied'`, [date]);
}

export async function afterKolyaDelete(date: string) {
  await query(`UPDATE admin_entries SET state = 'dismissed' WHERE date = $1::date AND state IN ('applied', 'pending')`, [date]);
}

// ── Запити на виправлення ──

export async function addFixRequest(input: unknown, today = kyivToday()): Promise<void> {
  const o = (input ?? {}) as Record<string, unknown>;
  const date = validDate(o.date);
  if (daysBetween(date, today) < 0) throw new Error("Некоректна дата: ще не настала");
  const text = String(o.text ?? "").trim().slice(0, 1000);
  if (text.length < 3) throw new Error("Некоректний текст: напишіть, що не так");
  // Від засмічення: не більше 30 нових запитів одночасно.
  const open = (await query(`SELECT count(*)::int AS n FROM fix_requests WHERE state = 'new'`))[0] as { n: number };
  if (open.n >= 30) throw new Error("Некоректно: забагато нерозглянутих запитів. Напишіть Колі");
  await query(`INSERT INTO fix_requests (date, text) VALUES ($1::date, $2)`, [date, text]);
}

const REQ_COLS = `r.id, to_char(r.created_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "createdAt", to_char(r.date, 'YYYY-MM-DD') AS date, r.text, r.state,
  to_char(r.resolved_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "resolvedAt"`;

/** Нові запити першими, потім 30 останніх розглянутих. */
export async function listFixRequests(): Promise<FixRequest[]> {
  return (await query(
    `(SELECT ${REQ_COLS} FROM fix_requests r WHERE r.state = 'new' ORDER BY r.id)
     UNION ALL
     (SELECT ${REQ_COLS} FROM fix_requests r WHERE r.state <> 'new' ORDER BY r.resolved_at DESC LIMIT 30)`,
  )) as FixRequest[];
}

/** «Виправити»: нові зарплата і борг за дату запиту; записи адміністратора за дату закриваються. */
export async function fixByRequest(id: number, salary: unknown, debt: unknown): Promise<void> {
  const r = (await query(`SELECT to_char(date, 'YYYY-MM-DD') AS date FROM fix_requests WHERE id = $1 AND state = 'new'`, [id]))[0] as { date: string } | undefined;
  if (!r) throw new Error("Некоректний запит: вже розглянуто");
  const s = money(salary, "зарплата"), d = money(debt, "борг");
  if (d > s) throw new Error("Некоректна сума: борг більший за зарплату");
  const cur = (await query(`SELECT money_by FROM days WHERE date = $1::date`, [r.date]))[0] as { money_by: string } | undefined;
  const hadAdmin = (await query(`SELECT 1 FROM admin_entries WHERE date = $1::date AND state <> 'dismissed' LIMIT 1`, [r.date])).length > 0;
  await setMoney(r.date, s, d, cur?.money_by === "kolya" && !hadAdmin ? "kolya" : "admin", id, "request");
  await query(`UPDATE admin_entries SET state = 'dismissed' WHERE date = $1::date AND state IN ('applied', 'pending')`, [r.date]);
  await query(`UPDATE fix_requests SET state = 'fixed', resolved_at = now() WHERE id = $1`, [id]);
}

export async function rejectRequest(id: number): Promise<void> {
  const rows = await query(`UPDATE fix_requests SET state = 'rejected', resolved_at = now() WHERE id = $1 AND state = 'new' RETURNING id`, [id]);
  if (!rows.length) throw new Error("Некоректний запит: вже розглянуто");
}
