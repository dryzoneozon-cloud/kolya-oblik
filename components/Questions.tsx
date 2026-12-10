"use client";

import { useState, useTransition } from "react";
import type { Op } from "@/lib/types";
import { answerOp, reopenQuestion } from "@/app/actions";
import { humanDate, monthTitle, uah } from "@/lib/format";
import { opCategory } from "@/lib/stats";
import { Card } from "./ui";

type Props = { ops: Op[]; categories: string[]; onOps: (o: Op[]) => void; onBack: () => void };

/** Питання по виписках: окремо по кожному місяцю, з відповідями і поясненнями — облік. */
export default function Questions({ ops, categories, onOps, onBack }: Props) {
  const asked = ops.filter((o) => o.asked || o.status === "question");
  const months = [...new Set(asked.map((o) => o.date.slice(0, 7)))].sort().reverse();
  const firstPending = months.find((m) => asked.some((o) => o.date.startsWith(m) && o.status === "question"));
  const [ym, setYm] = useState(firstPending ?? months[0] ?? "");
  const list = asked.filter((o) => o.date.startsWith(ym));
  const pending = list.filter((o) => o.status === "question");
  const answered = list.filter((o) => o.status !== "question").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Питання по виписках</h1>
      </div>

      {months.length === 0 ? (
        <Card><p role="status" className="py-6 text-center text-muted">Питань ще не було.</p></Card>
      ) : (
        <>
          <div role="group" aria-label="Місяць" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {months.map((m) => {
              const n = asked.filter((o) => o.date.startsWith(m) && o.status === "question").length;
              return (
                <button key={m} type="button" onClick={() => setYm(m)} aria-pressed={ym === m}
                  className={`h-10 shrink-0 rounded-full border px-4 text-sm font-medium ${ym === m ? "border-accent bg-accent text-on-accent" : "border-line bg-surface"}`}>
                  {monthTitle(m)}{n ? ` · ${n}` : " ✓"}
                </button>
              );
            })}
          </div>

          <p className="text-sm text-muted">
            {pending.length ? `Чекають відповіді: ${pending.length}. ` : "Усе розібрано. "}
            Відповіли: {answered.length}. Відповідь запамʼятається, і схожі операції далі розберуться самі.
          </p>

          {pending.map((o) => <Question key={o.id} op={o} categories={categories} onOps={onOps} />)}

          {answered.length > 0 && (
            <Card title="Відповіді за місяць">
              <ul className="divide-y divide-line">
                {answered.map((o) => <Answered key={o.id} op={o} onOps={onOps} />)}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Answered({ op, onOps }: { op: Op; onOps: (o: Op[]) => void }) {
  const [pending, start] = useTransition();
  return (
    <li className="py-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="min-w-0 break-words font-medium">{op.description}</span>
        <span className="shrink-0 tabular-nums">{uah(op.amount)}</span>
      </div>
      <p className="text-xs text-muted">{humanDate(op.date)}</p>
      <p className={`mt-1 font-medium ${op.status === "excluded" ? "text-muted" : "text-accent"}`}>
        {op.status === "excluded" ? "Не рахуємо" : `Витрата · ${opCategory(op)}`}
      </p>
      {op.answerNote && <p className="mt-0.5">«{op.answerNote}»</p>}
      <div className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>{op.decidedAt ? `Відповідь ${humanDate(op.decidedAt.slice(0, 10))}, ${op.decidedAt.slice(11)}` : ""}</span>
        <button type="button" disabled={pending} onClick={() => start(async () => { const r = await reopenQuestion(op.id); if (r.ok) onOps(r.data); })} className="font-medium text-accent">
          Змінити відповідь
        </button>
      </div>
    </li>
  );
}

function Question({ op, categories, onOps }: { op: Op; categories: string[]; onOps: (o: Op[]) => void }) {
  const [cat, setCat] = useState(op.myCategory ?? (op.category === "Перекази" ? "Перекази людям" : op.category));
  const [note, setNote] = useState(op.answerNote ?? "");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const opts = [...new Set([...categories, "Перекази людям", "Особисте", "Кредит"].filter(Boolean))];

  const answer = (status: "expense" | "excluded") =>
    start(async () => {
      const c = cat.trim();
      if (status === "expense" && !c) return setError("Вкажіть категорію витрати");
      const res = await answerOp({ id: op.id, status, category: status === "expense" && c !== op.category ? c : null, remember, note });
      if (!res.ok) return setError(res.error);
      onOps(res.data);
    });

  return (
    <Card>
      <p className="text-xs text-muted">{humanDate(op.date)}, {op.ts.slice(11)} · {op.category}</p>
      <p className="mt-1 break-words font-medium">{op.description}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{uah(op.amount)}</p>
      <label htmlFor={`n-${op.id}`} className="mt-3 block text-sm text-muted">Що це? (коротко, для обліку)</label>
      <input id={`n-${op.id}`} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Наприклад: переказ собі на Gold"
        className="mt-1 h-12 w-full rounded-lg border border-line bg-bg px-3 text-base" />
      <label htmlFor={`c-${op.id}`} className="mt-3 block text-sm text-muted">Якщо це витрата, то яка (виберіть або впишіть нову)</label>
      <input id={`c-${op.id}`} list={`l-${op.id}`} value={cat} maxLength={40} onChange={(e) => setCat(e.target.value)} onFocus={(e) => e.target.select()}
        className="mt-1 h-12 w-full rounded-lg border border-line bg-bg px-3 text-base" />
      <datalist id={`l-${op.id}`}>{opts.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {opts.filter((c) => c !== cat).slice(0, 6).map((c) => (
          <button key={c} type="button" onClick={() => setCat(c)} className="h-8 rounded-full border border-line px-3 text-xs">{c}</button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-5 accent-[var(--accent)]" />
        Запамʼятати для схожих операцій
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-expense">{error}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={pending} onClick={() => answer("excluded")} className="h-12 rounded-lg border border-line font-medium disabled:opacity-60">Не рахувати</button>
        <button type="button" disabled={pending} onClick={() => answer("expense")} className="h-12 rounded-lg bg-accent font-semibold text-on-accent disabled:opacity-60">Це витрата</button>
      </div>
    </Card>
  );
}
