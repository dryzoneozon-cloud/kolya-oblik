"use client";

import { useState } from "react";
import type { Day, Op } from "@/lib/types";
import { daysInMonth, humanDate, MONTHS, MONTHS_SHORT, monthTitle, shiftMonth, uah, WD, WD_FULL, weekday } from "@/lib/format";
import { income, ofMonth, spent, total } from "@/lib/stats";
import { Bars, Card, Kpi, MonthNav, PageHeader, Row, Split, type Bar } from "./ui";

type Mode = "month" | "year" | "all";
const MODES: { id: Mode; label: string }[] = [
  { id: "month", label: "Місяць" },
  { id: "year", label: "Рік" },
  { id: "all", label: "Весь час" },
];

function monthBars(days: Day[], months: string[], withYear: boolean): Bar[] {
  return months.map((ym) => {
    const t = total(ofMonth(days, ym));
    const m = Number(ym.slice(5)) - 1;
    return { key: ym, label: MONTHS_SHORT[m], title: withYear ? monthTitle(ym) : MONTHS[m], salary: t.salary, tips: t.tips };
  });
}

export default function Stats({ days, ops, today, onMore }: { days: Day[]; ops: Op[]; today: string; onMore: () => void }) {
  const [mode, setMode] = useState<Mode>("month");
  const [ym, setYm] = useState(today.slice(0, 7));
  const [year, setYear] = useState(Number(today.slice(0, 4)));

  let list: Day[];
  let bars: Bar[];
  let chartTitle: string;
  if (mode === "month") {
    list = ofMonth(days, ym);
    const map = new Map(list.map((d) => [d.date, d]));
    bars = Array.from({ length: daysInMonth(ym) }, (_, i) => {
      const date = `${ym}-${String(i + 1).padStart(2, "0")}`;
      const d = map.get(date);
      return { key: date, label: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : "", title: `${WD[weekday(date)]}, ${humanDate(date)}`, salary: d?.salary ?? 0, tips: d?.tips ?? 0 };
    });
    chartTitle = "Дохід по днях";
  } else if (mode === "year") {
    list = days.filter((d) => d.date.startsWith(String(year)));
    bars = monthBars(days, Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`), false);
    chartTitle = "Дохід по місяцях";
  } else {
    list = days;
    const months: string[] = [];
    if (days.length) for (let m = days[0].date.slice(0, 7); m <= today.slice(0, 7); m = shiftMonth(m, 1)) months.push(m);
    bars = monthBars(days, months.slice(-18), true);
    chartTitle = "Дохід по місяцях";
  }

  const t = total(list);
  const worked = list.filter((d) => income(d) > 0);
  const best = worked.reduce<Day | null>((a, d) => (!a || income(d) > income(a) ? d : a), null);
  const worst = worked.reduce<Day | null>((a, d) => (!a || income(d) < income(a) ? d : a), null);
  const byWd = WD.map((_, i) => {
    const w = worked.filter((d) => weekday(d.date) === i);
    return { n: w.length, avg: w.length ? Math.round(w.reduce((s, d) => s + income(d), 0) / w.length) : 0 };
  });
  const maxWd = Math.max(1, ...byWd.map((w) => w.avg));
  const dated = (d: Day) => `${humanDate(d.date)}${mode === "month" ? "" : ` ${d.date.slice(0, 4)}`}`;

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Статистика" onMore={onMore} />

      <div role="group" aria-label="Період" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
        {MODES.map((m) => (
          <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id} className={`h-10 rounded-md text-sm font-medium ${mode === m.id ? "bg-surface shadow-sm" : "text-muted"}`}>
            {m.label}
          </button>
        ))}
      </div>

      {mode === "month" && <MonthNav title={monthTitle(ym)} onPrev={() => setYm(shiftMonth(ym, -1))} onNext={() => setYm(shiftMonth(ym, 1))} nextDisabled={ym >= today.slice(0, 7)} />}
      {mode === "year" && <MonthNav title={String(year)} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} nextDisabled={year >= Number(today.slice(0, 4))} />}

      {t.worked === 0 ? (
        <Card>
          <p role="status" className="py-6 text-center text-muted">За цей період записів немає.</p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Kpi label="Дохід" value={uah(t.income)} hint={`Зарплата ${uah(t.salary)}`} />
            <Kpi label="Середній день" value={uah(t.avg)} hint="Зарплата + чай" />
            <Kpi label="Середній чай" value={uah(t.avgTips)} hint={`Усього ${uah(t.tips)} · ${Math.round((t.tips / t.income) * 100)}% доходу`} />
            <Kpi label="Робочих днів" value={String(t.worked)} hint={(() => { const sp = list.length ? spent(ops, list[0].date.slice(0, 7) + "-01", list.at(-1)!.date.slice(0, 7) + "-31") : 0; return sp ? `Витрати з картки ${uah(sp)}` : "Виписок за період немає"; })()} />
          </div>

          <Card title={chartTitle}>
            <Bars items={bars} hint="Торкніться стовпчика, щоб побачити суму" />
          </Card>

          <Card title="Середній дохід за днями тижня">
            <ul className="flex flex-col gap-2">
              {byWd.map((w, i) => (
                <li key={i} className="grid grid-cols-[2rem_1fr_auto] items-center gap-2 text-sm" aria-label={`${WD_FULL[i]}: ${w.n ? uah(w.avg) : "вихідний"}`}>
                  <span className="text-muted">{WD[i]}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${(w.avg / maxWd) * 100}%` }} />
                  </span>
                  <span className="w-28 text-right tabular-nums">
                    {w.n ? uah(w.avg) : "—"} <span className="text-xs text-muted">· {w.n} дн.</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Найкращий і найслабший день">
            <div className="divide-y divide-line">
              {best && <Row label={`▲ ${dated(best)}, ${WD[weekday(best.date)]}`} value={uah(income(best))} />}
              {worst && worst !== best && <Row label={`▼ ${dated(worst)}, ${WD[weekday(worst.date)]}`} value={uah(income(worst))} />}
            </div>
          </Card>

          <Card title="На руки і в борг">
            <Split cash={t.cash} debt={t.debt} />
          </Card>
        </>
      )}
    </div>
  );
}
