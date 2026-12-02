"use server";

import { redirect } from "next/navigation";
import { checkPin, endSession, isAuthed, startSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { clean, removeDay, upsertDays } from "@/lib/days";
import type { Day, Report } from "@/lib/types";
import { recognize, type VoiceResult } from "@/lib/voice";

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

async function guarded<T>(fn: () => Promise<T>, fallback = "Не вдалося зберегти. Спробуйте ще раз."): Promise<Result<T>> {
  if (!(await isAuthed())) return { ok: false, error: "Сесія закінчилась. Увійдіть знову." };
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    console.error(e);
    const msg = e instanceof Error && e.message.startsWith("Некоректн") ? e.message : fallback;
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

const REPORT_COLS = `id, to_char(created_at AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI') AS "createdAt", text, screen, device, image, done`;

export async function listReports(): Promise<Result<Report[]>> {
  return guarded(async () => (await query(`SELECT ${REPORT_COLS} FROM reports ORDER BY id DESC LIMIT 100`)) as Report[]);
}

export async function sendReport(input: { text: string; screen: string; device: string; image: string }): Promise<Result<Report>> {
  return guarded(async () => {
    const text = String(input.text ?? "").trim().slice(0, 4000);
    if (text.length < 3) throw new Error("Некоректний текст: опишіть, що не так");
    const image = String(input.image ?? "");
    if (image && (!image.startsWith("data:image/jpeg;base64,") || image.length > 700_000)) throw new Error("Некоректне фото");
    const rows = await query(
      `INSERT INTO reports (text, screen, device, image) VALUES ($1, $2, $3, $4) RETURNING ${REPORT_COLS}`,
      [text, String(input.screen ?? "").slice(0, 60), String(input.device ?? "").slice(0, 300), image],
    );
    return rows[0] as Report;
  });
}

export async function setReportDone(id: number, done: boolean): Promise<Result<number>> {
  return guarded(async () => {
    await query(`UPDATE reports SET done = $2 WHERE id = $1`, [Number(id), !!done]);
    return id;
  });
}

export async function voice(input: { audio: string; mime: string; mode: "day" | "text" }): Promise<Result<VoiceResult>> {
  return guarded(
    () => recognize(String(input.audio ?? ""), String(input.mime ?? ""), input.mode === "text" ? "text" : "day"),
    "Не вдалося розпізнати. Спробуйте ще раз.",
  );
}
