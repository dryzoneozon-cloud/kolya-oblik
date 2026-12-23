"use client";

import { useState, useTransition } from "react";
import type { AdminEntry, Day, FixRequest } from "@/lib/types";
import { declineRequest, fixRequest, keepConflict, type AdminInbox } from "@/app/actions";
import { humanDate, num, uah, WD_FULL, weekday } from "@/lib/format";
import { originLabel } from "@/lib/origin";
import { Card } from "./ui";

type Props = {
  requests: FixRequest[];
  conflicts: AdminEntry[];
  byDate: Map<string, Day>;
  onInbox: (inbox: AdminInbox) => void;
  onDay: (date: string, day: Day | null) => void;
  onBack: () => void;
};

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 7);
const when = (ts: string) => `${humanDate(ts.slice(0, 10))}, ${ts.slice(11, 16)}`;

/** Розділ «Запити»: запити адміністратора на виправлення і розбіжності за датами. */
export default function Requests({ requests, conflicts, byDate, onInbox, onDay, onBack }: Props) {
  const [fixing, setFixing] = useState<number | null>(null);
  const [salary, setSalary] = useState("");
  const [debt, setDebt] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const open = requests.filter((r) => r.state === "new");
  const closed = requests.filter((r) => r.state !== "new");
  const conflictByDate = new Map<string, AdminEntry[]>();
  for (const c of conflicts) conflictByDate.set(c.date, [...(conflictByDate.get(c.date) ?? []), c]);

  const startFix = (r: FixRequest) => {
    const d = byDate.get(r.date);
    setFixing(r.id);
    setSalary(d?.salary ? String(d.salary) : "");
    setDebt(d?.debt ? String(d.debt) : "");
    setError("");
  };

  const run = <T extends AdminInbox>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>, date?: string) =>
    start(async () => {
      setError("");
      const res = await p;
      if (!res.ok) return setError(res.error);
      onInbox(res.data);
      if (date && "day" in res.data) onDay(date, (res.data as unknown as { day: Day | null }).day);
      setFixing(null);
    });

  const money = (label: string, salary: number, debt: number) => (
    <p className="text-sm">
      <span className="text-muted">{label}: </span>
      зарплата <b className="tabular-nums">{uah(salary)}</b>, борг <b className="tabular-nums">{uah(debt)}</b>
    </p>
  );

  const record = (date: string) => {
    const d = byDate.get(date);
    if (!d) return <p className="text-sm text-muted">За цю дату запису немає.</p>;
    return (
      <>
        {money("Зараз у записі", d.salary, d.debt)}
        <p className="text-xs text-muted">{originLabel(d)}</p>
      </>
    );
  };

  const input = "h-12 w-full rounded-lg border border-line bg-bg px-3 text-lg tabular-nums";
  const btn = "h-11 flex-1 rounded-lg px-3 font-medium disabled:opacity-60";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Запити</h1>
      </div>
      {error && <p role="alert" className="text-sm text-expense">{error}</p>}

      {conflictByDate.size > 0 && (
        <Card title={`Розбіжності · ${conflictByDate.size}`}>
          <p className="mb-2 text-sm text-muted">За ці дати суми внесли двічі, і вони не збігаються. Залиш правильну.</p>
          <ul className="divide-y divide-line">
            {[...conflictByDate].map(([date, list]) => (
              <li key={date} className="flex flex-col gap-2 py-3">
                <p className="font-medium">{WD_FULL[weekday(date)]}, {humanDate(date)}</p>
                {record(date)}
                {list.map((e) => (
                  <div key={e.id} className="flex flex-col gap-2 rounded-lg bg-surface-2/60 p-3">
                    {money(`Адміністратор (${when(e.createdAt)})`, e.salary, e.debt)}
                    <button type="button" disabled={pending} onClick={() => run(keepConflict(date, e.id), date)} className={`${btn} bg-accent text-on-accent`}>
                      Залишити запис адміністратора
                    </button>
                  </div>
                ))}
                {byDate.get(date) && (
                  <button type="button" disabled={pending} onClick={() => run(keepConflict(date, null), date)} className={`${btn} border border-line`}>
                    Залишити той, що зараз у записі
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={open.length ? `Нові запити · ${open.length}` : "Нові запити"}>
        {open.length === 0 ? (
          <p className="text-sm text-muted">Нових запитів немає.</p>
        ) : (
          <ul className="divide-y divide-line">
            {open.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3">
                <p className="font-medium">{WD_FULL[weekday(r.date)]}, {humanDate(r.date)}</p>
                <p className="rounded-lg bg-surface-2/60 p-3 text-sm">«{r.text}»</p>
                <p className="text-xs text-muted">Надіслано {when(r.createdAt)}</p>
                {record(r.date)}
                {conflictByDate.has(r.date) && <p className="text-sm font-medium text-tips">За цю дату є розбіжність</p>}
                {fixing === r.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(fixRequest(r.id, Number(salary) || 0, Number(debt) || 0), r.date);
                    }}
                    className="flex flex-col gap-2"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor={`fs-${r.id}`} className="mb-1 block text-sm text-muted">Зарплата</label>
                        <input id={`fs-${r.id}`} inputMode="numeric" value={salary} onChange={(e) => setSalary(digits(e.target.value))} className={input} />
                      </div>
                      <div>
                        <label htmlFor={`fd-${r.id}`} className="mb-1 block text-sm text-muted">Борг</label>
                        <input id={`fd-${r.id}`} inputMode="numeric" value={debt} onChange={(e) => setDebt(digits(e.target.value))} className={input} />
                      </div>
                    </div>
                    <p className="text-xs text-muted">На руки стане {num(Math.max((Number(salary) || 0) - (Number(debt) || 0), 0))} ₴. Чай не змінюється.</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setFixing(null)} className={`${btn} border border-line`}>Скасувати</button>
                      <button type="submit" disabled={pending} className={`${btn} bg-accent text-on-accent`}>{pending ? "Зберігаю…" : "Зберегти"}</button>
                    </div>
                  </form>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" disabled={pending} onClick={() => run(declineRequest(r.id))} className={`${btn} border border-line`}>Відхилити</button>
                    <button type="button" disabled={pending} onClick={() => startFix(r)} className={`${btn} bg-accent text-on-accent`}>Виправити</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {closed.length > 0 && (
        <Card title="Розглянуті">
          <ul className="divide-y divide-line">
            {closed.map((r) => (
              <li key={r.id} className="py-2 text-sm">
                <p>
                  <span className="font-medium">{humanDate(r.date)}</span> · {r.state === "fixed" ? "виправлено" : "відхилено"}
                  {r.resolvedAt && <span className="text-muted"> {when(r.resolvedAt)}</span>}
                </p>
                <p className="text-muted">«{r.text}»</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
