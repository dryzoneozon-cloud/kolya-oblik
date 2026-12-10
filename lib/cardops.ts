import { query } from "./db";
import { needsQuestion, parseStatement, ruleKey } from "./statement";
import type { Op, StatementLog } from "./types";
import type { LastStatement } from "./due";

const COLS = `id, to_char(ts, 'YYYY-MM-DD"T"HH24:MI') AS ts, to_char(date, 'YYYY-MM-DD') AS date, category, my_category AS "myCategory",
  description, amount::float8 AS amount, status, asked, answer_note AS "answerNote",
  to_char(decided_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "decidedAt"`;

export const listOps = async () => (await query(`SELECT ${COLS} FROM card_ops ORDER BY ts DESC`)) as Op[];

export const listStatements = async () =>
  (await query(
    `SELECT id, to_char(created_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "createdAt", filename, source,
            to_char(period_from, 'YYYY-MM-DD') AS "from", to_char(period_to, 'YYYY-MM-DD') AS "to", total, added, questions
     FROM statements ORDER BY id DESC LIMIT 24`,
  )) as StatementLog[];

export type ImportResult = { total: number; added: number; questions: number; skippedIncome: number; from: string; to: string };

export async function importStatement(bytes: Uint8Array, filename: string, source: "manual" | "gmail"): Promise<ImportResult> {
  if (bytes.length > 5_000_000) throw new Error("Некоректний файл: завеликий");
  const parsed = parseStatement(bytes);
  const rules = new Map((await query(`SELECT key, status, my_category FROM op_rules`)).map((r) => [r.key as string, r]));
  const rows = parsed.ops.map((o) => {
    const rule = rules.get(ruleKey(o.description));
    return { ...o, status: rule ? rule.status : needsQuestion(o) ? "question" : "expense", my_category: rule?.my_category ?? null };
  });
  const [st] = await query(
    `INSERT INTO statements (filename, source, period_from, period_to, total) VALUES ($1, $2, NULLIF($3,'')::date, NULLIF($4,'')::date, $5) RETURNING id`,
    [filename.slice(0, 200), source, parsed.from, parsed.to, rows.length],
  );
  const added = rows.length
    ? await query(
        `INSERT INTO card_ops (id, ts, date, category, description, amount, card, status, my_category, statement_id, asked)
         SELECT x->>'id', (x->>'ts')::timestamp, (x->>'date')::date, x->>'category', x->>'description', (x->>'amount')::numeric,
                x->>'card', x->>'status', x->>'my_category', $2::int, x->>'status' = 'question'
         FROM jsonb_array_elements($1::jsonb) x
         ON CONFLICT (id) DO NOTHING
         RETURNING status`,
        [JSON.stringify(rows), st.id],
      )
    : [];
  const questions = added.filter((r) => r.status === "question").length;
  await query(`UPDATE statements SET added = $2, questions = $3 WHERE id = $1`, [st.id, added.length, questions]);
  return { total: rows.length, added: added.length, questions, skippedIncome: parsed.skippedIncome, from: parsed.from, to: parsed.to };
}

/** Відповідь на питання по операції; remember — те саме для схожих операцій зараз і в майбутніх виписках. */
export async function decideOp(id: string, status: "expense" | "excluded", category: string | null, remember: boolean, note: string | null = null): Promise<Op[]> {
  const [op] = await query(`SELECT description FROM card_ops WHERE id = $1`, [id]);
  if (!op) throw new Error("Некоректна операція");
  const cat = category?.trim().slice(0, 40) || null;
  const text = note?.trim().slice(0, 300) || null;
  await query(`UPDATE card_ops SET status = $2, my_category = $3, answer_note = $4, decided_at = now(), asked = true WHERE id = $1`, [id, status, cat, text]);
  if (remember) {
    const key = ruleKey(op.description as string);
    if (key) {
      await query(
        `INSERT INTO op_rules (key, status, my_category) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET status = EXCLUDED.status, my_category = EXCLUDED.my_category, created_at = now()`,
        [key, status, cat],
      );
      const same = (await query(`SELECT id, description FROM card_ops WHERE status = 'question'`)).filter((r) => ruleKey(r.description as string) === key).map((r) => r.id);
      if (same.length) await query(`UPDATE card_ops SET status = $2, my_category = $3, answer_note = COALESCE($4, answer_note), decided_at = now() WHERE id = ANY($1::text[])`, [same, status, cat, text]);
    }
  }
  return listOps();
}

export async function lastStatement(): Promise<LastStatement> {
  const [r] = await query(
    `SELECT to_char(max(period_to), 'YYYY-MM-DD') AS "to", to_char(max((created_at AT TIME ZONE 'Europe/Kyiv')::date), 'YYYY-MM-DD') AS received FROM statements WHERE total > 0 OR added > 0`,
  );
  return { to: (r?.to as string) ?? null, received: (r?.received as string) ?? null };
}

/** Повернути операцію в питання, щоб відповісти інакше. */
export async function reopenOp(id: string): Promise<Op[]> {
  await query(`UPDATE card_ops SET status = 'question', asked = true WHERE id = $1`, [id]);
  return listOps();
}
