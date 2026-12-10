"use client";

import { useState, useTransition } from "react";
import type { Op } from "@/lib/types";
import { answerOp } from "@/app/actions";
import { humanDate, uah } from "@/lib/format";
import { Card } from "./ui";

/** Питання по незрозумілих операціях: витрата (і яка) чи не рахувати. */
export default function Questions({ ops, categories, onOps, onBack }: { ops: Op[]; categories: string[]; onOps: (o: Op[]) => void; onBack: () => void }) {
  const list = ops.filter((o) => o.status === "question");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Незрозумілі операції</h1>
      </div>
      {list.length === 0 ? (
        <Card><p role="status" className="py-6 text-center text-muted">Усе розібрано. Питань немає.</p></Card>
      ) : (
        <>
          <p className="text-sm text-muted">Скажіть, що це. Відповідь запамʼятається, і схожі операції далі розберуться самі.</p>
          {list.map((o) => <Question key={o.id} op={o} categories={categories} onOps={onOps} />)}
        </>
      )}
    </div>
  );
}

function Question({ op, categories, onOps }: { op: Op; categories: string[]; onOps: (o: Op[]) => void }) {
  const [cat, setCat] = useState(op.category === "Перекази" ? "Перекази людям" : op.category);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const opts = [...new Set([cat, ...categories, "Перекази людям"])];

  const answer = (status: "expense" | "excluded") =>
    start(async () => {
      const res = await answerOp({ id: op.id, status, category: status === "expense" && cat !== op.category ? cat : null, remember });
      if (!res.ok) return setError(res.error);
      onOps(res.data);
    });

  return (
    <Card>
      <p className="text-xs text-muted">{humanDate(op.date)}, {op.ts.slice(11)} · {op.category}</p>
      <p className="mt-1 break-words font-medium">{op.description}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{uah(op.amount)}</p>
      <label htmlFor={`c-${op.id}`} className="mt-3 block text-sm text-muted">Якщо це витрата, то яка</label>
      <select id={`c-${op.id}`} value={cat} onChange={(e) => setCat(e.target.value)} className="mt-1 h-12 w-full rounded-lg border border-line bg-bg px-3 text-base">
        {opts.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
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
