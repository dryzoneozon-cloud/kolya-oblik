import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

const COOKIE = "oblik_session";
const MAX_AGE = 60 * 60 * 24 * 180;

function env(name: "APP_PIN" | "AUTH_SECRET"): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} не задано`);
  return v;
}

// Ключ залежить від PIN: зміна PIN скидає всі сесії.
const sign = (payload: string) =>
  createHmac("sha256", `${env("AUTH_SECRET")}:${env("APP_PIN")}`).update(payload).digest("hex");

function same(a: string, b: string): boolean {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}

// Пробіли по краях ігноруємо: значення у Vercel часто зберігається з переносом рядка.
export const checkPin = (pin: string) => same(pin.trim(), env("APP_PIN").trim());

export async function isAuthed(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  return same(sig, sign(exp));
}

export async function startSession() {
  const exp = String(Date.now() + MAX_AGE * 1000);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
