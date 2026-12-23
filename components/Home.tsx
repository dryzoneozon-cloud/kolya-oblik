"use client";

import type { Day, Op } from "@/lib/types";
import { addDays, humanDate, monthTitle, MONTHS_GEN, shiftMonth, uah, WD, WD_FULL, weekday } from "@/lib/format";
import { between, income, ofMonth, spent, total } from "@/lib/stats";
import { Bars, Card, Kpi, PageHeader, Row, Split } from "./ui";
import { originLabel } from "@/lib/origin";

type Props = { days: Day[]; ops: Op[]; today: string; byDate: Map<string, Day>; conflicts: Set<string>; pending: number; onRequests: () => void; onEdit: (date: string) => void; onExpenses: () => void; onMore: () => void };

/** Вихідні Колі: понеділок і четвер (0 = понеділок). */
const DAYS_OFF = [0, 3];
/** Скільки днів назад нагадувати про незаписаний робочий день. */
const MISSED_WINDOW = 7;

export default function Home({ days, ops, today, byDate, conflicts, pending, onRequests, onEdit, onExpenses, onMore }: Props) {
  const cardSpent = spent(ops, `${today.slice(0, 7)}-01`, today);
  const questions = ops.filter((o) => o.status === "question").length;
  const ym = today.slice(0, 7);
  const prevYm = shiftMonth(ym, -1);
  const month = total(ofMonth(days, ym));
  // Порівнюємо з тим самим відрізком минулого місяця.
  const prevSame = total(between(days, `${prevYm}-01`, `${prevYm}-${today.slice(8)}`));
  const week = total(between(days, addDays(today, -weekday(today)), today));
  const todayEntry = byDate.get(today);
  const delta = prevSame.income ? Math.round(((month.income - prevSame.income) / prevSame.income) * 100) : null;

  const last14 = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    const d = byDate.get(date);
    return { key: date, label: String(Number(date.slice(8))), title: `${WD[weekday(date)]}, ${humanDate(date)}`, salary: d?.salary ?? 0, tips: d?.tips ?? 0 };
  });
  // Минулі робочі дні без запису, найсвіжіший перший.
  const missed = Array.from({ length: MISSED_WINDOW }, (_, i) => addDays(today, -i - 1)).filter(
    (date) => !DAYS_OFF.includes(weekday(date)) && !byDate.has(date) && days.length > 0 && date > days[0].date,
  );
  const forgot = missed[0]; // одна кнопка: запише цей день, і зʼявиться наступний пропущений
  const recent = days.slice(-5).reverse();

  return (
    <div className="flex flex-col gap-3">
      <PageHeader sub={`${WD_FULL[weekday(today)]}, ${humanDate(today)}`} title={monthTitle(ym)} onMore={onMore} />

      {pending > 0 && (
        <button type="button" onClick={onRequests} className="flex min-h-12 items-center justify-between rounded-xl border border-tips bg-tips/10 px-4 py-3 text-left">
          <span className="font-semibold">Запити</span>
          <span className="flex items-center gap-2">
            <span className="grid min-w-7 place-items-center rounded-full bg-tips px-2 py-0.5 text-sm font-semibold text-bg" aria-label={`нових: ${pending}`}>{pending}</span>
            <span aria-hidden className="text-muted">›</span>
          </span>
        </button>
      )}

      <section className="rounded-xl bg-accent p-5 text-on-accent">
        <p className="text-sm opacity-85">Дохід за місяць</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight">{uah(month.income)}</p>
        <p className="mt-2 text-sm opacity-85">
          {month.worked === 0
            ? "Цього місяця ще немає записів"
            : delta === null
            ? `Робочих днів: ${month.worked}`
            : `${delta >= 0 ? "▲ +" : "▼ −"}${Math.abs(delta)}% до ${MONTHS_GEN[Number(prevYm.slice(5)) - 1]} на цю ж дату`}
        </p>
      </section>

      {todayEntry ? (
        <button type="button" onClick={() => onEdit(today)} className="flex items-center justify-between rounded-xl border border-line bg-surface p-4 text-left">
          <span>
            <span className="block text-sm text-muted">Сьогодні записано</span>
            <span className="text-xl font-semibold tabular-nums">{uah(income(todayEntry))}</span>
          </span>
          <span className="text-sm font-medium text-accent">Змінити</span>
        </button>
      ) : (
        <button type="button" onClick={() => onEdit(today)} className="h-14 rounded-xl border border-dashed border-accent text-base font-semibold text-accent">
          + Записати сьогоднішній день
        </button>
      )}

      <div className={forgot ? "grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] gap-2" : "grid grid-cols-2 gap-3"}>
        <Kpi compact={!!forgot} label="Цей тиждень" value={uah(week.income)} hint={`Робочих днів: ${week.worked}`} />
        {forgot && (
          <button
            type="button"
            onClick={() => onEdit(forgot)}
            aria-label={`Не записано зарплату: ${WD_FULL[weekday(forgot)]}, ${humanDate(forgot)}. Записати`}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-tips bg-tips/10 px-1 py-2 text-center"
          >
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-tips text-xl font-semibold leading-none text-bg">+</span>
            <span className="text-sm font-semibold">{WD[weekday(forgot)]}, {Number(forgot.slice(8))}</span>
            <span className="text-[11px] leading-tight text-tips">{missed.length > 1 ? `забули ${missed.length}` : "забули"}</span>
          </button>
        )}
        <Kpi compact={!!forgot} label="Середній день" value={uah(month.avg)} hint={forgot ? `Днів: ${month.worked}` : `За місяць · днів: ${month.worked}`} />
      </div>

      <Card title="Останні 14 днів">
        <Bars items={last14} hint="Торкніться стовпчика, щоб побачити суму" />
      </Card>

      <Card title="Куди пішла зарплата цього місяця">
        <Split cash={month.cash} debt={month.debt} />
        <div className="mt-1 border-t border-line pt-1">
          <Row label="Чай" value={uah(month.tips)} dot="bg-tips" />
          <button type="button" onClick={onExpenses} className="w-full text-left">
            <Row label={questions ? `Витрати з картки · питань ${questions}` : "Витрати з картки"} value={uah(cardSpent)} dot="bg-expense" />
          </button>
        </div>
      </Card>

      <Card title="Останні записи">
        {recent.length === 0 ? (
          <p className="text-sm text-muted">Записів ще немає. Натисніть «+», щоб додати перший день.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((d) => (
              <li key={d.date}>
                <button type="button" onClick={() => onEdit(d.date)} className="flex min-h-12 w-full items-center justify-between py-2 text-left">
                  <span>
                    <span className="block font-medium">{humanDate(d.date)}</span>
                    <span className="text-xs text-muted">
                      {WD_FULL[weekday(d.date)]}
                      {d.tips > 0 && ` · чай ${uah(d.tips)}`}
                    </span>
                    <span className="block text-xs text-muted">
                      {originLabel(d)}
                      {conflicts.has(d.date) && <span className="font-semibold text-tips"> · розбіжність</span>}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{uah(income(d))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
