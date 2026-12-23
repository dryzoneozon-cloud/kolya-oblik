import { createHmac, timingSafeEqual } from "crypto";

/** Дві ролі з окремими ключами: підпис Колі не підходить адміністратору і навпаки. */
export type Role = "kolya" | "admin";

export function same(a: string, b: string): boolean {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}

/** Ключ залежить від PIN або пароля: їх зміна скидає всі сесії цієї ролі. */
/** adminHash — хеш пароля адміністратора з бази: новий пароль скидає її входи. */
export function roleKey(role: Role, env: Record<string, string | undefined>, adminHash?: string | null): string | null {
  const secret = env.AUTH_SECRET;
  if (!secret) return null;
  if (role === "kolya") return env.APP_PIN ? `${secret}:${env.APP_PIN}` : null;
  return adminHash ? `${secret}:admin:${adminHash}` : null;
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
