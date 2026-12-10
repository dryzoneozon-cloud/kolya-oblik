// Періоди для KPI: місяць, квартал, півроку, рік, 5 років; порівняння з попереднім і з минулим роком.
import type { Day, Op } from "./types";
import { addDays, daysInMonth, MONTHS, MONTHS_SHORT } from "./format";
import { between, total } from "./stats";

export type Kind = "month" | "quarter" | "half" | "year" | "five";
export const KINDS: { id: Kind; label: string; months: number; series: number }[] = [
  { id: "month", label: "Місяць", months: 1, series: 12 },
  { id: "quarter", label: "Квартал", months: 3, series: 8 },
  { id: "half", label: "Півроку", months: 6, series: 6 },
  { id: "year", label: "Рік", months: 12, series: 5 },
  { id: "five", label: "5 років", months: 60, series: 5 },
];
const meta = (k: Kind) => KINDS.find((x) => x.id === k)!;

export type Period = { kind: Kind; start: string; end: string; label: string; short: string };

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`; // m: 1..12
const lastDay = (y: number, m: number) => `${ym(y, m)}-${String(daysInMonth(ym(y, m))).padStart(2, "0")}`;
const ROMAN = ["I", "II", "III", "IV"];

/** Період виду kind, що містить дату date; n — зсув на стільки періодів. */
export function periodOf(kind: Kind, date: string, n = 0): Period {
  const y0 = Number(date.slice(0, 4)), m0 = Number(date.slice(5, 7));
  const len = meta(kind).months;
  // Початок у місяцях від нуля; «5 років» — пʼятирічка, що закінчується роком дати.
  const base = kind === "five" ? (y0 - 4) * 12 : y0 * 12 + Math.floor((m0 - 1) / len) * len;
  const s = base + n * len, e = s + len - 1;
  const sy = Math.floor(s / 12), sm = (s % 12) + 1, ey = Math.floor(e / 12), em = (e % 12) + 1;
  const start = `${ym(sy, sm)}-01`, end = lastDay(ey, em);
  const yy = String(sy).slice(2);
  const label =
    kind === "month" ? `${MONTHS[sm - 1]} ${sy}` :
    kind === "quarter" ? `${ROMAN[(sm - 1) / 3]} квартал ${sy}` :
    kind === "half" ? `${sm === 1 ? "1-ше" : "2-ге"} півріччя ${sy}` :
    kind === "year" ? `${sy} рік` : `${sy}–${ey}`;
  const short =
    kind === "month" ? (sm === 1 ? `${MONTHS_SHORT[0]}'${yy}` : MONTHS_SHORT[sm - 1]) :
    kind === "quarter" ? `${ROMAN[(sm - 1) / 3]}'${yy}` :
    kind === "half" ? `${sm === 1 ? 1 : 2}п'${yy}` :
    kind === "year" ? String(sy) : `${sy}–${String(ey).slice(2)}`;
  return { kind, start, end, label, short };
}

/** Межі, які порівнюємо: поточний період — лише по сьогодні, а попередні — на ту ж дату. */
export function cutoff(p: Period, today: string, ref?: Period): string {
  if (!ref) return p.end < today ? p.end : today;
  if (ref.end < today || ref.start > today) return p.end;
  const offset = Math.round((Date.parse(today) - Date.parse(ref.start)) / 86400000);
  const c = addDays(p.start, offset);
  return c < p.end ? c : p.end;
}

export type Coverage = { incomeFrom: string | null; cardFrom: string | null; cardTo: string | null };
export const coverage = (days: Day[], ops: Op[]): Coverage => {
  const dd = days.filter((d) => d.salary + d.tips > 0).map((d) => d.date).sort();
  const od = ops.map((o) => o.date).sort();
  // Виписки покривають цілі місяці: від 1-го числа першого до кінця останнього.
  const last = od.at(-1);
  return { incomeFrom: dd[0] ?? null, cardFrom: od[0] ? `${od[0].slice(0, 7)}-01` : null, cardTo: last ? `${last.slice(0, 7)}-${String(daysInMonth(last.slice(0, 7))).padStart(2, "0")}` : null };
};

export type Metrics = {
  income: number; salary: number; tips: number; avg: number; avgTips: number; worked: number; cash: number; debt: number;
  spent: number | null; net: number | null;
  noIncome: boolean; cardPartial: boolean;
};

export function metrics(days: Day[], ops: Op[], from: string, to: string, cov: Coverage): Metrics {
  const t = total(between(days, from, to));
  const noIncome = !cov.incomeFrom || to < cov.incomeFrom;
  let spent: number | null = null, cardPartial = false;
  if (cov.cardFrom && cov.cardTo && to >= cov.cardFrom && from <= cov.cardTo) {
    spent = Math.round(ops.reduce((a, o) => (o.status === "expense" && o.date >= from && o.date <= to ? a + o.amount : a), 0));
    cardPartial = from < cov.cardFrom || to > cov.cardTo;
  }
  // Різниця — лише за дні, де є і доходи, і виписка, щоб не віднімати витрати лише кількох місяців від доходу за рік.
  const netIncome = spent === null ? 0 : total(between(days, from > cov.cardFrom! ? from : cov.cardFrom!, to < cov.cardTo! ? to : cov.cardTo!)).income;
  return {
    income: t.income, salary: t.salary, tips: t.tips, avg: t.avg, avgTips: t.avgTips, worked: t.worked, cash: t.cash, debt: t.debt,
    spent, net: spent === null ? null : netIncome - spent, noIncome, cardPartial,
  };
}

export type KpiKey = "income" | "spent" | "net" | "avg" | "salary" | "tips" | "avgTips" | "worked" | "cash" | "debt";
/** good: «більше — краще» (+1), «менше — краще» (−1), нейтрально (0). */
export const KPIS: { key: KpiKey; label: string; good: 1 | -1 | 0; money: boolean; card?: boolean }[] = [
  { key: "income", label: "Дохід", good: 1, money: true },
  { key: "spent", label: "Витрати з картки", good: -1, money: true, card: true },
  { key: "net", label: "Різниця", good: 1, money: true, card: true },
  { key: "avg", label: "Середній день", good: 1, money: true },
  { key: "salary", label: "Зарплата", good: 1, money: true },
  { key: "tips", label: "Чай", good: 1, money: true },
  { key: "avgTips", label: "Середній чай", good: 1, money: true },
  { key: "worked", label: "Робочих днів", good: 1, money: false },
  { key: "cash", label: "На руки", good: 0, money: true },
  { key: "debt", label: "В борг", good: 0, money: true },
];

/** Значення показника або null, якщо даних за період немає. */
export function valueOf(m: Metrics, key: KpiKey): number | null {
  if (key === "spent" || key === "net") return m[key];
  return m.noIncome ? null : m[key];
}
