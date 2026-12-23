"use server";

import { redirect } from "next/navigation";
import { checkPin, clientIp, endSession, isAuthed, startSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { clean, getDay, listDays, removeDay, upsertDays } from "@/lib/days";
import type { AdminEntry, Day, FixRequest, HistoryItem, Op, Report, StatementLog, VoiceItem } from "@/lib/types";
import { afterKolyaDelete, afterKolyaSave, fixByRequest, listConflicts, listFixRequests, rejectRequest, resolveConflict } from "@/lib/admin";
import { clearFails, isLocked, recordFail } from "@/lib/limit";
import { getAdminAuth, removeAdminAuth, setAdminAuth } from "@/lib/adminauth";
import { decideOp, importStatement, listOps, listStatements, reopenOp, type ImportResult } from "@/lib/cardops";
import { recognize, type VoiceResult } from "@/lib/voice";

export async function login(_prev: string, form: FormData): Promise<string> {
  const pin = String(form.get("pin") ?? "");
  const ip = await clientIp();
  if (await isLocked("pin", ip)) return "Забагато невдалих спроб. Зачекайте 10 хвилин.";
  if (!pin || !checkPin(pin)) {
    await recordFail("pin", ip);
    await new Promise((r) => setTimeout(r, 1000));
    return "Невірний PIN";
  }
  await clearFails("pin", ip);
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

export async function saveDay(input: unknown, voiceId?: number | null): Promise<Result<Day>> {
  return guarded(async () => {
    const day = clean(input);
    const vid = Number.isInteger(voiceId) ? Number(voiceId) : null;
    const before = await getDay(day.date);
    await upsertDays([day], { source: vid ? "voice" : "manual", voiceId: vid });
    await afterKolyaSave(day.date, before && { salary: before.salary, debt: before.debt, money_by: before.by ?? "kolya" }, day);
    return (await getDay(day.date)) ?? day;
  });
}

export async function deleteDay(date: string): Promise<Result<string>> {
  return guarded(async () => {
    const d = clean({ date }).date;
    await removeDay(d);
    await afterKolyaDelete(d);
    return date;
  });
}

export async function importDays(input: unknown): Promise<Result<Day[]>> {
  return guarded(async () => {
    if (!Array.isArray(input) || input.length > 5000) throw new Error("Некоректний файл");
    const days = input.map(clean);
    await upsertDays(days, { source: "import" });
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
  return guarded(async () => {
    const audio = String(input.audio ?? ""), mime = String(input.mime ?? ""), mode = input.mode === "text" ? "text" : "day";
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    // У журнал іде все: звук, що почули, що розклали по полях, і помилка, якщо була.
    const log = (transcript: string, fields: unknown, error: string) =>
      query(`INSERT INTO voice_log (mode, mime, audio, transcript, fields, error, model) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7) RETURNING id`, [
        mode, mime.slice(0, 80), audio.length <= 6_000_000 ? audio : "", transcript, JSON.stringify(fields), error.slice(0, 500), model,
      ]).then((r) => r[0]?.id as number, () => undefined);
    try {
      const res = await recognize(audio, mime, mode);
      return { ...res, id: await log(res.transcript, res.fields, "") };
    } catch (e) {
      await log("", null, e instanceof Error ? e.message : String(e));
      throw e;
    }
  }, "Не вдалося розпізнати. Спробуйте ще раз.");
}

const KYIV = (col: string) => `to_char(${col} AT TIME ZONE 'Europe/Kyiv', 'YYYY-MM-DD"T"HH24:MI')`;

export async function listJournal(): Promise<Result<{ history: HistoryItem[]; unsaved: VoiceItem[] }>> {
  return guarded(async () => {
    const history = (await query(
      `SELECT h.id, ${KYIV("h.created_at")} AS "createdAt", to_char(h.date, 'YYYY-MM-DD') AS date, h.action, h.before, h.after, h.source,
              h.voice_id AS "voiceId", v.transcript, v.fields AS heard
       FROM day_history h LEFT JOIN voice_log v ON v.id = h.voice_id ORDER BY h.id DESC LIMIT 2000`,
    )) as HistoryItem[];
    const unsaved = (await query(
      `SELECT v.id, ${KYIV("v.created_at")} AS "createdAt", v.mode, v.transcript, v.fields AS heard, v.error
       FROM voice_log v WHERE v.mode = 'day' AND NOT EXISTS (SELECT 1 FROM day_history h WHERE h.voice_id = v.id) ORDER BY v.id DESC LIMIT 500`,
    )) as VoiceItem[];
    return { history, unsaved };
  }, "Не вдалося завантажити журнал.");
}

export async function uploadStatement(input: { data: string; filename: string }): Promise<Result<{ result: ImportResult; ops: Op[] }>> {
  return guarded(async () => {
    const data = String(input.data ?? "");
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) throw new Error("Некоректний файл");
    const result = await importStatement(new Uint8Array(Buffer.from(data, "base64")), String(input.filename ?? ""), "manual");
    return { result, ops: await listOps() };
  }, "Не вдалося завантажити виписку.");
}

export async function answerOp(input: { id: string; status: "expense" | "excluded"; category: string | null; remember: boolean; note?: string | null }): Promise<Result<Op[]>> {
  return guarded(() => {
    const status = input.status === "excluded" ? "excluded" : "expense";
    return decideOp(String(input.id ?? ""), status, input.category ?? null, !!input.remember, input.note ?? null);
  });
}

export async function statementsLog(): Promise<Result<StatementLog[]>> {
  return guarded(() => listStatements(), "Не вдалося завантажити історію виписок.");
}

export async function reopenQuestion(id: string): Promise<Result<Op[]>> {
  return guarded(() => reopenOp(String(id ?? "")));
}

// ── Записи адміністратора і запити на виправлення (лише для Колі) ──

export type AdminInbox = { conflicts: AdminEntry[]; requests: FixRequest[] };

export async function adminInbox(): Promise<Result<AdminInbox>> {
  return guarded(async () => ({ conflicts: await listConflicts(), requests: await listFixRequests() }), "Не вдалося завантажити запити.");
}

/** Після кожної дії Коля отримує свіжий день, розбіжності й запити. */
async function fresh(date: string): Promise<{ day: Day | null } & AdminInbox> {
  return { day: (await getDay(date)) ?? null, conflicts: await listConflicts(), requests: await listFixRequests() };
}

export async function keepConflict(date: string, entryId: number | null): Promise<Result<{ day: Day | null } & AdminInbox>> {
  return guarded(async () => {
    const d = clean({ date }).date;
    await resolveConflict(d, entryId === null ? null : Number(entryId));
    return fresh(d);
  });
}

export async function fixRequest(id: number, salary: number, debt: number): Promise<Result<{ day: Day | null } & AdminInbox>> {
  return guarded(async () => {
    const r = (await query(`SELECT to_char(date, 'YYYY-MM-DD') AS date FROM fix_requests WHERE id = $1`, [Number(id)]))[0] as { date: string } | undefined;
    await fixByRequest(Number(id), salary, debt);
    return fresh(r!.date);
  });
}

export async function declineRequest(id: number): Promise<Result<AdminInbox>> {
  return guarded(async () => {
    await rejectRequest(Number(id));
    return { conflicts: await listConflicts(), requests: await listFixRequests() };
  });
}

/** Свіжі дані, коли застосунок знову відкрили. */
export async function syncState(): Promise<Result<{ days: Day[] } & AdminInbox>> {
  return guarded(async () => ({ days: await listDays(), conflicts: await listConflicts(), requests: await listFixRequests() }), "Не вдалося оновити.");
}

/** Вхід адміністратора: який логін зараз (пароль не показуємо — його знає лише той, хто створив). */
export async function adminAccess(): Promise<Result<{ login: string | null }>> {
  return guarded(async () => ({ login: (await getAdminAuth())?.login ?? null }), "Не вдалося завантажити.");
}

/** Новий пароль адміністратора. Показується один раз, старий одразу перестає діяти. */
export async function newAdminPassword(login: string): Promise<Result<{ login: string; password: string }>> {
  return guarded(() => setAdminAuth(String(login ?? "admin")));
}

export async function disableAdmin(): Promise<Result<null>> {
  return guarded(async () => {
    await removeAdminAuth();
    return null;
  });
}
