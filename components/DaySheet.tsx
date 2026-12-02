"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Day } from "@/lib/types";
import { deleteDay, saveDay } from "@/app/actions";
import { humanDate, num, uah, WD_FULL, weekday } from "@/lib/format";
import { parseSpeech } from "@/lib/parse";
import Dictate from "./Dictate";

type Fields = { salary: string; tips: string; cash: string; debt: string; expenses: string; note: string };
const s = (n?: number) => (n ? String(n) : "");
const n = (v: string) => Number(v.replace(/\D/g, "")) || 0;
const load = (d?: Day): Fields => ({ salary: s(d?.salary), tips: s(d?.tips), cash: s(d?.cash), debt: s(d?.debt), expenses: s(d?.expenses), note: d?.note ?? "" });

const MONEY: { key: keyof Fields; label: string; hint?: string }[] = [
  { key: "salary", label: "Зарплата", hint: "Скільки заробив за день" },
  { key: "tips", label: "Чай", hint: "Чайові за день" },
  { key: "cash", label: "Видали на руки", hint: "Скільки отримав сьогодні" },
  { key: "debt", label: "Записали в борг", hint: "Рахується сама: зарплата мінус видане" },
  { key: "expenses", label: "Витрати за день", hint: "Не обовʼязково" },
];

type Props = {
  initialDate: string;
  today: string;
  byDate: Map<string, Day>;
  onClose: () => void;
  onSaved: (d: Day) => void;
  onDeleted: (date: string) => void;
};

export default function DaySheet({ initialDate, today, byDate, onClose, onSaved, onDeleted }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(initialDate);
  const [f, setF] = useState(() => load(byDate.get(initialDate)));
  const [debtManual, setDebtManual] = useState(() => byDate.has(initialDate));
  const [error, setError] = useState("");
  const [speech, setSpeech] = useState("");
  const [heard, setHeard] = useState("");
  const [pending, start] = useTransition();
  const existing = byDate.get(date);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  const changeDate = (v: string) => {
    if (!v) return;
    setDate(v);
    setF(load(byDate.get(v)));
    setDebtManual(byDate.has(v));
    setError("");
  };

  const change = (key: keyof Fields, raw: string) => {
    const v = key === "note" ? raw : raw.replace(/\D/g, "").slice(0, 8);
    setF((prev) => {
      const next = { ...prev, [key]: v };
      if ((key === "salary" || key === "cash") && !debtManual && next.salary && next.cash) {
        next.debt = s(Math.max(n(next.salary) - n(next.cash), 0));
      }
      return next;
    });
    if (key === "debt") setDebtManual(v !== ""); // очистили поле: знову рахуємо самі
  };

  const NAMES = { salary: "зарплата", tips: "чай", cash: "на руки", debt: "в борг", expenses: "витрати" } as const;
  const applySpeech = (text: string) => {
    const p = parseSpeech(text);
    const found = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((k) => p[k] !== undefined);
    if (!found.length) return setHeard("Не знайшов сум. Скажіть, наприклад: «зарплата 10000, чай 500, на руки 6000».");
    setF((prev) => {
      const next = { ...prev };
      for (const k of found) next[k] = s(p[k]);
      if (p.debt === undefined && next.salary && next.cash) next.debt = s(Math.max(n(next.salary) - n(next.cash), 0));
      return next;
    });
    setDebtManual(p.debt !== undefined);
    setHeard(`Заповнив: ${found.map((k) => `${NAMES[k]} ${num(p[k]!)}`).join(", ")}. Перевірте і натисніть «Зберегти».`);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      const res = await saveDay({ date, salary: n(f.salary), tips: n(f.tips), cash: n(f.cash), debt: n(f.debt), expenses: n(f.expenses), note: f.note.trim() });
      if (!res.ok) return setError(res.error);
      onSaved(res.data);
      ref.current?.close();
    });
  };

  const remove = () => {
    if (!confirm(`Видалити запис за ${humanDate(date)}?`)) return;
    start(async () => {
      const res = await deleteDay(date);
      if (!res.ok) return setError(res.error);
      onDeleted(date);
      ref.current?.close();
    });
  };

  const input = "h-12 w-full rounded-lg border border-line bg-bg px-3 text-lg tabular-nums";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="sheet-title"
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[94dvh] w-full max-w-[480px] overflow-y-auto rounded-t-2xl bg-surface text-text backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between">
          <div>
            <h2 id="sheet-title" className="text-xl font-semibold">
              {existing ? "Редагувати запис" : "Новий запис"}
            </h2>
            <p className="text-sm text-muted">
              {WD_FULL[weekday(date)]}, {humanDate(date)}
            </p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Закрити" className="grid size-11 place-items-center rounded-lg text-2xl text-muted">
            ×
          </button>
        </div>

        <div>
          <label htmlFor="f-date" className="mb-1 block text-sm text-muted">Дата</label>
          <input id="f-date" type="date" value={date} max={today} onChange={(e) => changeDate(e.target.value)} className={input} />
        </div>

        <div className="rounded-xl bg-surface-2/60 p-3">
          <Dictate
            id="f-speech"
            label="Голосом одним реченням"
            value={speech}
            onChange={setSpeech}
            onDone={applySpeech}
            placeholder="зарплата 10000, чай 500, на руки 6000"
          />
          <div className="mt-2 flex items-center gap-3">
            <button type="button" onClick={() => applySpeech(speech)} disabled={!speech.trim()} className="h-10 shrink-0 rounded-lg border border-line bg-surface px-3 text-sm font-medium disabled:opacity-50">
              Заповнити поля
            </button>
            {heard && <p role="status" className="text-xs text-muted">{heard}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {MONEY.map(({ key, label, hint }) => (
            <div key={key} className={key === "expenses" ? "col-span-2" : ""}>
              <label htmlFor={`f-${key}`} className="mb-1 block text-sm text-muted">{label}</label>
              <input
                id={`f-${key}`}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="0"
                value={f[key]}
                onChange={(e) => change(key, e.target.value)}
                aria-describedby={hint ? `h-${key}` : undefined}
                className={input}
              />
              {hint && <p id={`h-${key}`} className="mt-1 text-xs text-muted">{hint}</p>}
            </div>
          ))}
        </div>

        <div>
          <label htmlFor="f-note" className="mb-1 block text-sm text-muted">Нотатка</label>
          <input id="f-note" maxLength={200} value={f.note} onChange={(e) => change("note", e.target.value)} className={`${input} text-base`} />
        </div>

        <p className="flex items-baseline justify-between border-t border-line pt-3">
          <span className="text-muted">Дохід за день</span>
          <span className="text-2xl font-semibold tabular-nums">{uah(n(f.salary) + n(f.tips))}</span>
        </p>

        {error && <p role="alert" className="text-sm text-expense">{error}</p>}

        <div className="flex gap-3">
          {existing && (
            <button type="button" onClick={remove} disabled={pending} className="h-14 rounded-lg border border-line px-4 font-medium text-expense disabled:opacity-60">
              Видалити
            </button>
          )}
          <button type="submit" disabled={pending} className="h-14 flex-1 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
            {pending ? "Зберігаю…" : "Зберегти"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
