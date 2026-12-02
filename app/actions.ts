"use server";

import { redirect } from "next/navigation";
import { checkPin, endSession, isAuthed, startSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { clean, removeDay, upsertDays } from "@/lib/days";
import type { Day } from "@/lib/types";

export async function login(_prev: string, form: FormData): Promise<string> {
  const pin = String(form.get("pin") ?? "");
  if (!pin || !checkPin(pin)) {
    // Без блокування: лише пауза в секунду, щоб сповільнити перебір.
    await new Promise((r) => setTimeout(r, 1000));
    return "Невірний PIN";
  }
  await startSession();
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function guarded<T>(fn: () => Promise<T>): Promise<Result<T>> {
  if (!(await isAuthed())) return { ok: false, error: "Сесія закінчилась. Увійдіть знову." };
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    console.error(e);
    const msg = e instanceof Error && e.message.startsWith("Некоректн") ? e.message : "Не вдалося зберегти. Спробуйте ще раз.";
    return { ok: false, error: msg };
  }
}

export async function saveDay(input: unknown): Promise<Result<Day>> {
  return guarded(async () => {
    const day = clean(input);
    await upsertDays([day]);
    return day;
  });
}

export async function deleteDay(date: string): Promise<Result<string>> {
  return guarded(async () => {
    await removeDay(clean({ date }).date);
    return date;
  });
}

export async function importDays(input: unknown): Promise<Result<Day[]>> {
  return guarded(async () => {
    if (!Array.isArray(input) || input.length > 5000) throw new Error("Некоректний файл");
    const days = input.map(clean);
    await upsertDays(days);
    return days;
  });
}
