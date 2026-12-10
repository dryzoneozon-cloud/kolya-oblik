"use client";

import { useMemo, useState } from "react";
import type { Day, Op } from "@/lib/types";
import { daysInMonth, humanDate, num, uah, WD, WD_FULL, weekday } from "@/lib/format";
import { between, income } from "@/lib/stats";
import { coverage, cutoff, KINDS, KPIS, metrics, periodOf, valueOf, type Kind, type KpiKey, type Metrics, type Period } from "@/lib/periods";
import { Bars, Card, MonthNav, PageHeader, Row, Split } from "./ui";

type Props = { days: Day[]; ops: Op[]; today: string; onMore: () => void };
const BACK: Record<Kind, number> = { month: 12, quarter: 4, half: 2, year: 1, five: 1 };

const fmt = (key: KpiKey, v: number) => (KPIS.find((k) => k.key === key)!.money ? uah(v) : num(v));
const signed = (key: KpiKey, v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(key, Math.abs(v))}`;

function Delta({ k, now, then, label }: { k: KpiKey; now: number | null; then: number | null; label: string }) {
  if (now === null || then === null) return <span className="text-muted">{label}: немає даних</span>;
  const d = now - then, good = KPIS.find((x) => x.key === k)!.good;
  const tone = d === 0 || good === 0 ? "text-muted" : d * good > 0 ? "text-accent" : "text-expense";
  const pct = then ? Math.round((d / Math.abs(then)) * 100) : null;
  return (
    <span className={tone}>
      {d > 0 ? "▲" : d < 0 ? "▼" : "="} {pct !== null ? `${Math.abs(pct)}% · ` : ""}{signed(k, d)} <span className="text-muted">{label}</span>
    </span>
  );
}

export default function Stats({ days, ops, today, onMore }: Props) {
  const [kind, setKind] = useState<Kind>("month");
  const [shift, setShift] = useState(0);
  const [kpi, setKpi] = useState<KpiKey>("income");
  const cov = useMemo(() => coverage(days, ops), [days, ops]);

  const p = periodOf(kind, today, shift);
  const isCurrent = p.start <= today && today <= p.end;
  const prev = periodOf(kind, today, shift - 1);
  const ly = periodOf(kind, today, shift - BACK[kind]);
  const showLy = kind !== "year" && kind !== "five";
  const to = cutoff(p, today);
  const m = metrics(days, ops, p.start, to, cov);
  const mPrev = metrics(days, ops, prev.start, cutoff(prev, today, p), cov);
  const mLy = metrics(days, ops, ly.start, cutoff(ly, today, p), cov);

  // Динаміка: останні періоди до вибраного; поточний — по сьогодні.
  const series = useMemo(() => {
    const n = KINDS.find((k) => k.id === kind)!.series;
    return Array.from({ length: n }, (_, i) => {
      const per = periodOf(kind, today, shift - (n - 1 - i));
      const mm = metrics(days, ops, per.start, cutoff(per, today), cov);
      return { per, v: valueOf(mm, kpi), partial: per.start <= today && today <= per.end };
    });
  }, [kind, shift, kpi, days, ops, today, cov]);

  const kpiLabel = KPIS.find((k) => k.key === kpi)!.label;
  const list = between(days, p.start, to);
  const worked = list.filter((d) => income(d) > 0);

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Статистика" onMore={onMore} />

      <div role="group" aria-label="Період" className="grid grid-cols-5 gap-1 rounded-lg bg-surface-2 p-1">
        {KINDS.map((k) => (
          <button key={k.id} type="button" onClick={() => { setKind(k.id); setShift(0); }} aria-pressed={kind === k.id}
            className={`h-10 rounded-md text-[13px] font-medium ${kind === k.id ? "bg-surface shadow-sm" : "text-muted"}`}>
            {k.label}
          </button>
        ))}
      </div>

      <MonthNav title={p.label} onPrev={() => setShift(shift - 1)} onNext={() => setShift(shift + 1)} nextDisabled={p.end >= today} />
      <p className="-mt-1 text-center text-xs text-muted">
        {isCurrent ? `По ${humanDate(today)} · порівняння на цю ж дату` : `${humanDate(p.start)} ${p.start.slice(0, 4)} — ${humanDate(p.end)} ${p.end.slice(0, 4)}`}
      </p>

      {m.noIncome && m.spent === null ? (
        <Card><p role="status" className="py-6 text-center text-muted">За цей період даних немає.</p></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {KPIS.map((k) => {
              const v = valueOf(m, k.key);
              return (
                <button key={k.key} type="button" onClick={() => setKpi(k.key)} aria-pressed={kpi === k.key}
                  className={`rounded-xl border bg-surface p-3 text-left ${kpi === k.key ? "border-accent ring-1 ring-accent" : "border-line"}`}>
                  <span className="block text-xs text-muted">{k.label}</span>
                  <span className="mt-0.5 block text-lg font-semibold tabular-nums">
                    {v === null ? (k.card ? "немає виписок" : "—") : fmt(k.key, v)}
                  </span>
                  {k.card && m.cardPartial && v !== null && <span className="block text-[11px] text-muted">лише за місяці з виписками</span>}
                  <span className="mt-1 block text-[11px] leading-snug">
                    <Delta k={k.key} now={v} then={valueOf(mPrev, k.key)} label={`до ${prev.short}`} />
                  </span>
                  {showLy && valueOf(mLy, k.key) !== null && (
                    <span className="block text-[11px] leading-snug"><Delta k={k.key} now={v} then={valueOf(mLy, k.key)} label="рік тому" /></span>
                  )}
                </button>
              );
            })}
          </div>

          <Dynamics series={series} kpi={kpi} label={kpiLabel} selected={p} onPick={(per) => setShift(shift - (series.length - 1 - series.findIndex((x) => x.per.start === per.start)))} />

          {kind === "month" && <DayBars days={days} p={p} />}
          {worked.length > 0 && <Details worked={worked} m={m} multiYear={kind === "year" || kind === "five"} />}
        </>
      )}
    </div>
  );
}

function Dynamics({ series, kpi, label, selected, onPick }: { series: { per: Period; v: number | null; partial: boolean }[]; kpi: KpiKey; label: string; selected: Period; onPick: (p: Period) => void }) {
  const vals = series.map((s) => s.v ?? 0);
  const max = Math.max(1, ...vals.map(Math.abs));
  const has = series.filter((s) => s.v !== null);
  return (
    <Card title={`Динаміка: ${label}`}>
      <p className="text-xs text-muted">Торкніться картки вище, щоб змінити показник, або стовпчика, щоб відкрити період.</p>
      <div className="mt-3 flex h-36 items-end gap-1.5">
        {series.map((s) => {
          const on = s.per.start === selected.start;
          return (
            <button key={s.per.start} type="button" onClick={() => onPick(s.per)} aria-label={`${s.per.label}: ${s.v === null ? "немає даних" : fmt(kpi, s.v)}`}
              className="flex h-full min-w-0 flex-1 flex-col justify-end">
              {s.v === null ? <span className="h-[3px] rounded-sm bg-surface-2" /> : (
                <span className={`rounded-t-md ${s.v < 0 ? "bg-expense" : on ? "bg-accent" : "bg-accent/45"} ${s.partial ? "bg-[repeating-linear-gradient(45deg,transparent_0_4px,rgba(255,255,255,.25)_4px_8px)]" : ""}`}
                  style={{ height: `${Math.max(3, (Math.abs(s.v) / max) * 100)}%` }} />
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5" aria-hidden>
        {series.map((s) => <span key={s.per.start} className="min-w-0 flex-1 truncate text-center text-[10px] text-muted">{s.per.short}</span>)}
      </div>
      {has.length > 0 && (
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-1 font-normal">Період</th><th className="py-1 text-right font-normal">{label}</th><th className="py-1 text-right font-normal">Зміна</th></tr></thead>
          <tbody className="divide-y divide-line">
            {[...series].reverse().filter((s, i, arr) => s.v !== null || arr.slice(i).some((x) => x.v !== null)).filter((s) => s.v !== null || s.partial).map((s, i, arr) => {
              const before = arr[i + 1]?.v ?? null;
              const pct = s.v !== null && before ? Math.round(((s.v - before) / Math.abs(before)) * 100) : null;
              return (
                <tr key={s.per.start} className={s.per.start === selected.start ? "font-semibold" : ""}>
                  <td className="py-1.5">{s.per.label}{s.partial ? " *" : ""}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.v === null ? "—" : fmt(kpi, s.v)}</td>
                  <td className={`py-1.5 text-right tabular-nums ${pct === null ? "text-muted" : ""}`}>{pct === null ? "—" : `${pct > 0 ? "+" : ""}${pct}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {series.some((s) => s.partial) && <p className="mt-2 text-xs text-muted">* поточний період — по сьогодні</p>}
    </Card>
  );
}

function DayBars({ days, p }: { days: Day[]; p: Period }) {
  const ym = p.start.slice(0, 7);
  const map = new Map(days.filter((d) => d.date.startsWith(ym)).map((d) => [d.date, d]));
  const bars = Array.from({ length: daysInMonth(ym) }, (_, i) => {
    const date = `${ym}-${String(i + 1).padStart(2, "0")}`;
    const d = map.get(date);
    return { key: date, label: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : "", title: `${WD[weekday(date)]}, ${humanDate(date)}`, salary: d?.salary ?? 0, tips: d?.tips ?? 0 };
  });
  return <Card title="Дохід по днях"><Bars items={bars} hint="Торкніться стовпчика, щоб побачити суму" /></Card>;
}

function Details({ worked, m, multiYear }: { worked: Day[]; m: Metrics; multiYear: boolean }) {
  const best = worked.reduce((a, d) => (income(d) > income(a) ? d : a));
  const worst = worked.reduce((a, d) => (income(d) < income(a) ? d : a));
  const byWd = WD.map((_, i) => {
    const w = worked.filter((d) => weekday(d.date) === i);
    return { n: w.length, avg: w.length ? Math.round(w.reduce((s, d) => s + income(d), 0) / w.length) : 0 };
  });
  const maxWd = Math.max(1, ...byWd.map((w) => w.avg));
  const dated = (d: Day) => `${humanDate(d.date)}${multiYear ? ` ${d.date.slice(0, 4)}` : ""}`;
  return (
    <>
      <Card title="Середній дохід за днями тижня">
        <ul className="flex flex-col gap-2">
          {byWd.map((w, i) => (
            <li key={i} className="grid grid-cols-[2rem_1fr_auto] items-center gap-2 text-sm" aria-label={`${WD_FULL[i]}: ${w.n ? uah(w.avg) : "вихідний"}`}>
              <span className="text-muted">{WD[i]}</span>
              <span className="h-3 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-accent" style={{ width: `${(w.avg / maxWd) * 100}%` }} /></span>
              <span className="w-28 text-right tabular-nums">{w.n ? uah(w.avg) : "—"} <span className="text-xs text-muted">· {w.n} дн.</span></span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Найкращий і найслабший день">
        <div className="divide-y divide-line">
          <Row label={`▲ ${dated(best)}, ${WD[weekday(best.date)]}`} value={uah(income(best))} />
          {worst !== best && <Row label={`▼ ${dated(worst)}, ${WD[weekday(worst.date)]}`} value={uah(income(worst))} />}
        </div>
      </Card>
      <Card title="На руки і в борг"><Split cash={m.cash} debt={m.debt} /></Card>
    </>
  );
}
