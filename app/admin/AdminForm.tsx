"use client";

import { useState, useTransition } from "react";
import { adminAskFix, adminLogout, adminSaveDay } from "./actions";
import { addDays, humanDate, num } from "@/lib/format";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 7);
const n = (v: string) => Number(v) || 0;

export default function AdminForm({ today }: { today: string }) {
  const [view, setView] = useState<"day" | "fix">("day");
  const [date, setDate] = useState(today);
  const [salary, setSalary] = useState("");
  const [debt, setDebt] = useState("");
  const [fixDate, setFixDate] = useState(today);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const minDate = addDays(today, -62);

  const input = "h-14 w-full rounded-lg border border-line bg-surface px-4 text-xl tabular-nums";
  const label = "mb-1 block text-sm font-medium text-muted";
  // iPhone рисує поле дати по-своєму: без цього воно не скруглене і впирається в правий край.
  const dateInput = `${input} block appearance-none text-left [&::-webkit-date-and-time-value]:text-left`;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDone("");
    if (!n(salary)) return setError("Впишіть зарплату");
    if (n(debt) > n(salary)) return setError("Борг не може бути більшим за зарплату");
    start(async () => {
      const res = await adminSaveDay({ date, salary: n(salary), debt: n(debt) });
      if (!res.ok) return setError(res.error);
      setDone(`Записано: ${humanDate(date)}, зарплата ${num(n(salary))} ₴, борг ${num(n(debt))} ₴`);
      setSalary("");
      setDebt("");
    });
  };

  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDone("");
    if (text.trim().length < 3) return setError("Напишіть, що не так");
    start(async () => {
      const res = await adminAskFix({ date: fixDate, text });
      if (!res.ok) return setError(res.error);
      setDone("Запит надіслано Колі. Він виправить сам.");
      setText("");
      setView("day");
    });
  };

  const switchTo = (v: "day" | "fix") => {
    setView(v);
    setError("");
    setDone("");
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col gap-5 px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{view === "day" ? "Записати день" : "Запит на виправлення"}</h1>
        <form action={adminLogout}>
          <button type="submit" className="h-11 rounded-lg px-3 text-sm text-muted">Вийти</button>
        </form>
      </div>

      {view === "day" ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div>
            <label htmlFor="a-date" className={label}>Дата</label>
            <input id="a-date" type="date" value={date} min={minDate} max={today} required onChange={(e) => e.target.value && setDate(e.target.value)} className={dateInput} />
          </div>
          <div>
            <label htmlFor="a-salary" className={label}>Зарплата, ₴</label>
            <input id="a-salary" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="0" value={salary} onChange={(e) => setSalary(digits(e.target.value))} className={input} />
            <p className="mt-1 text-xs text-muted">Скільки Коля заробив за день</p>
          </div>
          <div>
            <label htmlFor="a-debt" className={label}>Борг, ₴</label>
            <input id="a-debt" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="0" value={debt} onChange={(e) => setDebt(digits(e.target.value))} className={input} />
            <p className="mt-1 text-xs text-muted">Частина заробленого, яку не видали на руки</p>
          </div>
          {error && <p role="alert" className="text-sm text-expense">{error}</p>}
          {done && <p role="status" className="rounded-lg bg-accent/10 p-3 text-sm font-medium text-accent">{done}</p>}
          <button type="submit" disabled={pending} className="h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
            {pending ? "Записую…" : "Записати"}
          </button>
          <button type="button" onClick={() => switchTo("fix")} className="h-12 rounded-lg border border-line font-medium">
            Запит на виправлення
          </button>
        </form>
      ) : (
        <form onSubmit={ask} className="flex flex-col gap-4">
          <p className="text-sm text-muted">Помилились у записі? Напишіть, що не так. Виправить Коля.</p>
          <div>
            <label htmlFor="f-date" className={label}>Дата запису</label>
            <input id="f-date" type="date" value={fixDate} max={today} required onChange={(e) => e.target.value && setFixDate(e.target.value)} className={dateInput} />
          </div>
          <div>
            <label htmlFor="f-text" className={label}>Що не так</label>
            <textarea id="f-text" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Наприклад: зарплата 1 800, а не 18 000" className="w-full rounded-lg border border-line bg-surface p-3 text-base" />
          </div>
          {error && <p role="alert" className="text-sm text-expense">{error}</p>}
          <button type="submit" disabled={pending} className="h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
            {pending ? "Надсилаю…" : "Надіслати"}
          </button>
          <button type="button" onClick={() => switchTo("day")} className="h-12 rounded-lg border border-line font-medium">
            Назад
          </button>
        </form>
      )}
    </main>
  );
}
