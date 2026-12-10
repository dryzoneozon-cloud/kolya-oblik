// Розбір виписки Приватбанку (.xlsx): беремо лише списання, поступлення ігноруємо.
import { unzipSync, strFromU8 } from "fflate";
import { createHash } from "crypto";

export type CardOp = {
  id: string; // відбиток операції: та сама операція з повторної виписки не задвоїться
  ts: string; // YYYY-MM-DDTHH:MM:SS
  date: string; // YYYY-MM-DD
  category: string; // категорія банку
  description: string;
  amount: number; // витрачено, гривні, додатне число
  card: string;
};

export type Parsed = { ops: CardOp[]; from: string; to: string; skippedIncome: number };

const unxml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");

const colIndex = (ref: string) => [...ref.replace(/\d/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

function readRows(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(f.name) });
  } catch {
    throw new Error("Некоректний файл: це не таблиця Excel (.xlsx)");
  }
  const shared = files["xl/sharedStrings.xml"]
    ? [...strFromU8(files["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")))
    : [];
  const sheet = Object.keys(files).filter((n) => n.startsWith("xl/worksheets/")).sort()[0];
  if (!sheet) throw new Error("Некоректний файл: у таблиці немає аркуша");
  return [...strFromU8(files[sheet]).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const out: string[] = [];
    for (const c of row[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1], body = c[2] ?? "";
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1];
      if (!ref) continue;
      const t = /t="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let val = "";
      if (t === "s" && v !== undefined) val = shared[+v] ?? "";
      else if (t === "inlineStr") val = unxml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
      else if (v !== undefined) val = unxml(v);
      out[colIndex(ref)] = val;
    }
    return out;
  });
}

/** 30.11.2026 19:07:41 або число Excel → ISO. */
function toIso(v: string): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(v.trim());
  if (m) return `${m[3]}-${m[2]}-${m[1]}T${(m[4] ?? "0").padStart(2, "0")}:${m[5] ?? "00"}:${m[6] ?? "00"}`;
  const n = Number(v);
  if (Number.isFinite(n) && n > 30000 && n < 80000) return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 19);
  return null;
}

export function parseStatement(bytes: Uint8Array): Parsed {
  const rows = readRows(bytes);
  const hi = rows.findIndex((r) => r.some((c) => c?.trim() === "Дата") && r.some((c) => /Опис операції/.test(c ?? "")));
  if (hi < 0) throw new Error("Некоректний файл: не схоже на виписку Приватбанку (немає колонок «Дата» і «Опис операції»)");
  const head = rows[hi].map((c) => (c ?? "").trim());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const C = { date: col(/^Дата/), cat: col(/^Категорія/), card: col(/^Картка/), desc: col(/^Опис операції/), sum: col(/^Сума в валюті картки/) };
  if (C.date < 0 || C.desc < 0 || C.sum < 0) throw new Error("Некоректний файл: у виписці бракує потрібних колонок");

  const ops: CardOp[] = [];
  let skippedIncome = 0;
  for (const r of rows.slice(hi + 1)) {
    const ts = toIso(r[C.date] ?? "");
    const sum = Number(String(r[C.sum] ?? "").replace(/\s/g, "").replace(",", "."));
    if (!ts || !Number.isFinite(sum)) continue;
    if (sum >= 0) { skippedIncome++; continue; } // поступлення не рахуємо
    const description = (r[C.desc] ?? "").trim();
    const card = (r[C.card] ?? "").trim();
    const amount = Math.round(-sum * 100) / 100;
    const id = createHash("sha256").update(`${ts}|${amount}|${description}|${card}`).digest("hex").slice(0, 24);
    ops.push({ id, ts, date: ts.slice(0, 10), category: (r[C.cat] ?? "").trim() || "Інше", description, amount, card });
  }
  if (!ops.length && !skippedIncome) throw new Error("Некоректний файл: у виписці не знайдено жодної операції");
  const dates = ops.map((o) => o.date).sort();
  return { ops, from: dates[0] ?? "", to: dates.at(-1) ?? "", skippedIncome };
}

/** Ключ для правил «запамʼятати»: опис без номерів, сум і зайвих пробілів. */
export const ruleKey = (description: string) =>
  description.toLowerCase().replace(/коментар:.*$/i, "").replace(/[0-9№#*]+/g, " ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/** Чи треба питати власника: перекази людям, платежі без зрозумілого призначення, «Інше». */
export function needsQuestion(op: Pick<CardOp, "category" | "description">): boolean {
  if (op.category === "Перекази" || op.category === "Інше") return true;
  if (op.category === "Платежі за реквізитами") return !/Коментар:\s*\S{3,}/i.test(op.description);
  return false;
}
