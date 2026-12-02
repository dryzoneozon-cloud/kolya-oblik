import { query } from "./db";
import type { Day } from "./types";

const COLS = `to_char(date, 'YYYY-MM-DD') AS date, salary, tips, cash, debt, expenses, note`;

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

export async function upsertDays(days: Day[]): Promise<void> {
  if (!days.length) return;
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
  await query(`DELETE FROM days WHERE date = $1::date`, [date]);
}
