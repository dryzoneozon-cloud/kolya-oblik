"use client";

import { useRef, useState, useTransition } from "react";
import type { Day } from "@/lib/types";
import { importDays, logout } from "@/app/actions";
import { Card } from "./ui";
import Report from "./Report";
import Journal from "./Journal";
import AdminAccess from "./AdminAccess";

export default function More({ days, onImported, onGuide, onBack, onRequests }: { days: Day[]; onImported: (d: Day[]) => void; onGuide: () => void; onBack: () => void; onRequests: () => void }) {
  const [view, setView] = useState<"menu" | "report" | "journal">("menu");
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const exportCsv = () => {
    const head = "Дата;Зарплата;Чай;На руки;В борг;Витрати;Нотатка";
    const rows = days.map((d) => [d.date, d.salary, d.tips, d.cash, d.debt, d.expenses, `"${d.note.replace(/"/g, '""')}"`].join(";"));
    const url = URL.createObjectURL(new Blob(["﻿" + [head, ...rows].join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `oblik-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    start(async () => {
      try {
        const res = await importDays(JSON.parse(await f.text()));
        if (!res.ok) return setMsg(res.error);
        onImported(res.data);
        setMsg(`Імпортовано записів: ${res.data.length}`);
      } catch {
        setMsg("Не вдалося прочитати файл. Потрібен JSON.");
      }
    });
  };

  const btn = "flex h-12 w-full items-center justify-between rounded-lg border border-line px-4 text-left font-medium disabled:opacity-60";

  if (view === "report") return <Report onBack={() => setView("menu")} />;
  if (view === "journal") return <Journal onBack={() => setView("menu")} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Ще</h1>
      </div>
      <Card title="Допомога">
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onGuide} className={btn}>
            Як користуватись <span aria-hidden>›</span>
          </button>
          <a href="/instruktsiya.mp4" target="_blank" rel="noreferrer" className={btn}>
            Відеоінструкція <span aria-hidden>▶</span>
          </a>
          <button type="button" onClick={() => setView("report")} className={btn}>
            Щось не так? Повідомити <span aria-hidden>›</span>
          </button>
        </div>
      </Card>
      <Card title={`Дані · записів: ${days.length}`}>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setView("journal")} className={btn}>
            Журнал записів <span aria-hidden>›</span>
          </button>
          <button type="button" onClick={onRequests} className={btn}>
            Запити адміністратора <span aria-hidden>›</span>
          </button>
          <button type="button" onClick={exportCsv} disabled={!days.length} className={btn}>
            Зберегти копію (CSV для Excel) <span aria-hidden>↓</span>
          </button>
          <button type="button" onClick={() => file.current?.click()} disabled={pending} className={btn}>
            {pending ? "Імпортую…" : "Імпорт історії (JSON)"} <span aria-hidden>↑</span>
          </button>
          <input ref={file} type="file" accept="application/json,.json" onChange={onFile} className="sr-only" tabIndex={-1} aria-label="Файл для імпорту" />
          {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
        </div>
      </Card>
      <AdminAccess />
      <form action={logout}>
        <button type="submit" className={`${btn} bg-surface text-expense`}>Вийти</button>
      </form>
    </div>
  );
}
