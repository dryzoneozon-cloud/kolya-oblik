import { createHmac, timingSafeEqual } from "crypto";

/** Дві ролі з окремими ключами: підпис Колі не підходить адміністратору і навпаки. */
export type Role = "kolya" | "admin";

export function same(a: string, b: string): boolean {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}

/** Ключ залежить від PIN або пароля: їх зміна скидає всі сесії цієї ролі. */
export function roleKey(role: Role, env: Record<string, string | undefined>): string | null {
  const secret = env.AUTH_SECRET;
  if (!secret) return null;
  if (role === "kolya") return env.APP_PIN ? `${secret}:${env.APP_PIN}` : null;
  const login = env.ADMIN_LOGIN?.trim(), pass = env.ADMIN_PASSWORD?.trim();
  return login && pass ? `${secret}:admin:${login}:${pass}` : null;
}

// Підпис Колі лишився як був (його вхід не злітає після оновлення), в адміністратора — свій ключ і префікс.
const sign = (key: string, role: Role, exp: string) => createHmac("sha256", key).update(role === "kolya" ? exp : `admin.${exp}`).digest("hex");

export function makeToken(key: string, role: Role, maxAgeSec: number, now = Date.now()): string {
  const exp = String(now + maxAgeSec * 1000);
  return `${exp}.${sign(key, role, exp)}`;
}

export function checkToken(value: string | undefined, key: string | null, role: Role, now = Date.now()): boolean {
  if (!value || !key) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !(Number(exp) > now)) return false;
  return same(sig, sign(key, role, exp));
}

/** Пробіли по краях ігноруємо: значення у Vercel часто зберігається з переносом рядка. */
export function checkAdminCredentials(login: string, password: string, env: Record<string, string | undefined>): boolean {
  const l = env.ADMIN_LOGIN?.trim(), p = env.ADMIN_PASSWORD?.trim();
  if (!l || !p) return false;
  // Обидві перевірки виконуються завжди, щоб час відповіді не підказував, що саме не так.
  const a = same(login.trim().toLowerCase(), l.toLowerCase());
  const b = same(password, p);
  return a && b;
}
