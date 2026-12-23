import { cookies, headers } from "next/headers";
import { checkToken, makeToken, roleKey, same, type Role } from "./token";
import { getAdminAuth } from "./adminauth";

const COOKIE: Record<Role, string> = { kolya: "oblik_session", admin: "oblik_admin" };
const MAX_AGE: Record<Role, number> = { kolya: 60 * 60 * 24 * 180, admin: 60 * 60 * 24 * 365 };

function env(name: "APP_PIN" | "AUTH_SECRET"): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} не задано`);
  return v;
}

export const checkPin = (pin: string) => same(pin.trim(), env("APP_PIN").trim());

const keyFor = async (role: Role) => roleKey(role, process.env, role === "admin" ? (await getAdminAuth())?.hash : null);

async function has(role: Role): Promise<boolean> {
  const value = (await cookies()).get(COOKIE[role])?.value;
  if (!value) return false;
  return checkToken(value, await keyFor(role), role);
}

/** Коля: повний доступ. */
export const isAuthed = () => has("kolya");
/** Адміністратор: лише форма «дата, зарплата, борг» і запит на виправлення. */
export const isAdmin = () => has("admin");

async function start(role: Role) {
  const key = await keyFor(role);
  if (!key) throw new Error("Вхід не налаштовано");
  (await cookies()).set(COOKIE[role], makeToken(key, role, MAX_AGE[role]), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE[role],
    path: "/",
  });
}

export const startSession = () => start("kolya");
export const startAdminSession = () => start("admin");
export async function endSession() {
  (await cookies()).delete(COOKIE.kolya);
}
export async function endAdminSession() {
  (await cookies()).delete(COOKIE.admin);
}

/** IP для обмеження спроб входу (Vercel кладе справжній у x-forwarded-for першим). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
}
