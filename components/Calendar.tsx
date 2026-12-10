"use client";

import { useState } from "react";
import type { Day, Op } from "@/lib/types";
import { daysInMonth, humanDate, monthTitle, shiftMonth, short, uah, WD, weekday } from "@/lib/format";
import { income, ofMonth, spent, total } from "@/lib/stats";
import { Card, MonthNav, PageHeader, Row } from "./ui";

type Props = { days: Day[]; ops: Op[]; today: string; byDate: Map<string, Day>; onEdit: (date: string) => void; onMore: () => void };

export default function Calendar({ days, ops, today, byDate, onEdit, onMore }: Props) {
  const [ym, setYm] = useState(today.slice(0, 7));
  const list = ofMonth(days, ym);
  const t = total(list);
  const max = Math.max(1, ...list.map(income));
  const offset = weekday(`${ym}-01`);
  const cells = Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Календар" onMore={onMore} />
      <MonthNav title={monthTitle(ym)} onPrev={() => setYm(shiftMonth(ym, -1))} onNext={() => setYm(shiftMonth(ym, 1))} nextDisabled={ym >= today.slice(0, 7)} />

      <Card className="!p-2">
        <div className="grid grid-cols-7 gap-1" aria-hidden>
          {WD.map((w) => (
            <span key={w} className="py-1 text-center text-xs text-muted">{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: offset }, (_, i) => <span key={`e${i}`} />)}
          {cells.map((date) => {
            const d = byDate.get(date);
            const sum = d ? income(d) : 0;
            const future = date > today;
            return (
              <button
                key={date}
                type="button"
                disabled={future}
                onClick={() => onEdit(date)}
                aria-label={`${humanDate(date)}: ${sum ? uah(sum) : "немає запису"}`}
                style={sum ? { backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(14 + 46 * (sum / max))}%, transparent)` } : undefined}
                className={`flex aspect-[5/6] flex-col items-center justify-center rounded-lg ${sum ? "" : "bg-surface-2/60"} ${date === today ? "ring-2 ring-accent" : ""} disabled:opacity-35`}
              >
                <span className="text-sm font-medium">{Number(date.slice(8))}</span>
                <span className="text-[11px] tabular-nums text-muted">{sum ? short(sum) : d ? "0" : "·"}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="Підсумок місяця">
        <p className="text-3xl font-semibold tabular-nums tracking-tight">{uah(t.income)}</p>
        <p className="mb-2 text-sm text-muted">Робочих днів: {t.worked} · у середньому {uah(t.avg)} за день</p>
        <div className="divide-y divide-line border-t border-line">
          <Row label="Зарплата" value={uah(t.salary)} dot="bg-accent" />
          <Row label="Чай" value={uah(t.tips)} dot="bg-tips" />
          <Row label="Видали на руки" value={uah(t.cash)} />
          <Row label="Записали в борг" value={uah(t.debt)} dot="bg-debt" />
          <Row label="Витрати з картки" value={uah(spent(ops, `${ym}-01`, `${ym}-31`))} dot="bg-expense" />
        </div>
      </Card>
    </div>
  );
}
