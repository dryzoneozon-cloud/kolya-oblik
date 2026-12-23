import { randomBytes, randomInt, scryptSync } from "crypto";
import { query } from "./db";
import { same } from "./token";

export type AdminAuth = { login: string; salt: string; hash: string };

const hashOf = (password: string, salt: string) => scryptSync(password, salt, 32).toString("hex");

/** Легкий для передачі пароль: 12 знаків без схожих (0/o, 1/l), групами по 4. */
export function newPassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const s = Array.from({ length: 12 }, () => abc[randomInt(abc.length)]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

export async function getAdminAuth(): Promise<AdminAuth | null> {
  return ((await query(`SELECT login, salt, hash FROM admin_auth WHERE id = 1`))[0] as AdminAuth | undefined) ?? null;
}

/** Новий логін і пароль. Старий пароль і всі входи адміністратора одразу перестають діяти. */
export async function setAdminAuth(login: string): Promise<{ login: string; password: string }> {
  const l = login.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(l)) throw new Error("Некоректний логін: 3–30 латинських літер або цифр");
  const password = newPassword();
  const salt = randomBytes(16).toString("hex");
  await query(
    `INSERT INTO admin_auth (id, login, salt, hash) VALUES (1, $1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET login = EXCLUDED.login, salt = EXCLUDED.salt, hash = EXCLUDED.hash, updated_at = now()`,
    [l, salt, hashOf(password, salt)],
  );
  return { login: l, password };
}

export function checkAdminPassword(auth: AdminAuth | null, login: string, password: string): boolean {
  if (!auth) return false;
  // Обидві перевірки завжди, щоб час відповіді не підказував, що саме не так.
  const a = same(login.trim().toLowerCase(), auth.login);
  const b = same(hashOf(password.trim(), auth.salt), auth.hash);
  return a && b;
}

/** Відключити вхід адміністратора повністю. */
export async function removeAdminAuth(): Promise<void> {
  await query(`DELETE FROM admin_auth WHERE id = 1`);
}
