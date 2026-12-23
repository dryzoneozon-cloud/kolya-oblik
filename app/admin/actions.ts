"use server";

import { redirect } from "next/navigation";
import { clientIp, endAdminSession, isAdmin, startAdminSession } from "@/lib/auth";
import { checkAdminPassword, getAdminAuth } from "@/lib/adminauth";
import { clearFails, isLocked, recordFail } from "@/lib/limit";
import { addAdminEntry, addFixRequest } from "@/lib/admin";

/** Дії адміністратора: вхід, запис дня (дата, зарплата, борг) і запит на виправлення. Більше нічого. */

export async function adminLogin(_prev: string, form: FormData): Promise<string> {
  const auth = await getAdminAuth();
  if (!auth) return "Вхід адміністратора ще не налаштовано. Напишіть Колі.";
  const login = String(form.get("login") ?? "").slice(0, 100);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();
  if (await isLocked("admin", ip)) return "Забагато невдалих спроб. Зачекайте 10 хвилин.";
  if (!login || !password || !checkAdminPassword(auth, login, password)) {
    await recordFail("admin", ip);
    await new Promise((r) => setTimeout(r, 1000));
    return "Невірний логін або пароль";
  }
  await clearFails("admin", ip);
  await startAdminSession();
  redirect("/admin");
}

export async function adminLogout() {
  await endAdminSession();
  redirect("/admin/login");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Done = { ok: true; message: string } | { ok: false; error: string };

async function asAdmin(fn: () => Promise<string>): Promise<Done> {
  if (!(await isAdmin())) return { ok: false, error: "Сесія закінчилась. Увійдіть знову." };
  try {
    return { ok: true, message: await fn() };
  } catch (e) {
    console.error(e);
    const msg = e instanceof Error && e.message.startsWith("Некоректн") ? cap(e.message.replace(/^Некоректн\S*( \S+)?: /, "")) : "Не вдалося зберегти. Спробуйте ще раз.";
    return { ok: false, error: msg };
  }
}

export async function adminSaveDay(input: { date: string; salary: number; debt: number }): Promise<Done> {
  return asAdmin(async () => {
    await addAdminEntry(input);
    return "Записано";
  });
}

export async function adminAskFix(input: { date: string; text: string }): Promise<Done> {
  return asAdmin(async () => {
    await addFixRequest(input);
    return "Запит надіслано Колі";
  });
}
