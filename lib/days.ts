import { query } from "./db";
import type { Day } from "./types";

const COLS = `to_char(date, 'YYYY-MM-DD') AS date, salary, tips, cash, debt, expenses, note, money_by AS "by", fixed_request AS "fixedRequest"`;

export async function getDay(date: string): Promise<Day | undefined> {
  return (await query(`SELECT ${COLS} FROM days WHERE date = $1::date`, [date]))[0] as Day | undefined;
}

export async function listDays(): Promise<Day[]> {
  return (await query(`SELECT ${COLS} FROM days ORDER BY date`)) as Day[];
}

const money = (v: unknown) => {
  const n = Number(v ?? 0);
  if (!Number.isInteger(n) || n < 0 || n > 100_000_000) throw new Error("Некоректна сума");
  return n;
};

export function clean(input: unknown): Day {
  const o = (input ?? {}) as Record<string, unknown>;
  const date = String(o.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new Error("Некоректна дата");
  }
  return {
    date,
    salary: money(o.salary),
    tips: money(o.tips),
    cash: money(o.cash),
    debt: money(o.debt),
    expenses: money(o.expenses),
    note: String(o.note ?? "").slice(0, 200),
  };
}

type Origin = { source: "manual" | "voice" | "import"; voiceId?: number | null };

export async function upsertDays(days: Day[], origin: Origin = { source: "manual" }): Promise<void> {
  if (!days.length) return;
  // Спершу журнал: стан до зміни і новий стан. Потім сама зміна.
  await query(
    `INSERT INTO day_history (date, action, before, after, source, voice_id)
     SELECT (x->>'date')::date,
            CASE WHEN $2 = 'import' THEN 'import' WHEN d.date IS NULL THEN 'create' ELSE 'update' END,
            CASE WHEN d.date IS NULL THEN NULL ELSE jsonb_build_object('salary', d.salary, 'tips', d.tips, 'cash', d.cash, 'debt', d.debt, 'expenses', d.expenses, 'note', d.note) END,
            x - 'date', $2, $3::int
     FROM jsonb_array_elements($1::jsonb) x LEFT JOIN days d ON d.date = (x->>'date')::date`,
    [JSON.stringify(days), origin.source, origin.voiceId ?? null],
  );
  await query(
    `INSERT INTO days (date, salary, tips, cash, debt, expenses, note)
     SELECT (x->>'date')::date, (x->>'salary')::int, (x->>'tips')::int, (x->>'cash')::int,
            (x->>'debt')::int, (x->>'expenses')::int, x->>'note'
     FROM jsonb_array_elements($1::jsonb) x
     ON CONFLICT (date) DO UPDATE SET salary = EXCLUDED.salary, tips = EXCLUDED.tips, cash = EXCLUDED.cash,
       debt = EXCLUDED.debt, expenses = EXCLUDED.expenses, note = EXCLUDED.note, updated_at = now()`,
    [JSON.stringify(days)],
  );
}

export async function removeDay(date: string): Promise<void> {
  await query(
    `INSERT INTO day_history (date, action, before, source)
     SELECT d.date, 'delete', jsonb_build_object('salary', d.salary, 'tips', d.tips, 'cash', d.cash, 'debt', d.debt, 'expenses', d.expenses, 'note', d.note), 'manual'
     FROM days d WHERE d.date = $1::date`,
    [date],
  );
  await query(`DELETE FROM days WHERE date = $1::date`, [date]);
}
