import { query } from "./db";

/** Обмеження підбору: 5 невдалих спроб з однієї адреси або 20 загалом за 10 хвилин — вхід зачиняється на 10 хвилин. */
export const LIMIT = { windowMin: 10, perIp: 5, total: 20 };
export type LoginKind = "pin" | "admin";

export async function isLocked(kind: LoginKind, ip: string): Promise<boolean> {
  const rows = await query(
    `SELECT count(*) FILTER (WHERE ip = $2)::int AS mine, count(*)::int AS total
     FROM login_fails WHERE kind = $1 AND at > now() - make_interval(mins => $3)`,
    [kind, ip, LIMIT.windowMin],
  );
  const r = rows[0] as { mine: number; total: number };
  return r.mine >= LIMIT.perIp || r.total >= LIMIT.total;
}

export async function recordFail(kind: LoginKind, ip: string): Promise<void> {
  await query(`INSERT INTO login_fails (kind, ip) VALUES ($1, $2)`, [kind, ip]);
  await query(`DELETE FROM login_fails WHERE at < now() - interval '2 days'`);
}

/** Після вдалого входу спроби з цієї адреси забуваємо. */
export async function clearFails(kind: LoginKind, ip: string): Promise<void> {
  await query(`DELETE FROM login_fails WHERE kind = $1 AND ip = $2`, [kind, ip]);
}
