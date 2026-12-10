"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Day, Op, StatementLog } from "@/lib/types";
import { answerOp, statementsLog, uploadStatement } from "@/app/actions";
import { humanDate, monthTitle, shiftMonth, uah } from "@/lib/format";
import { daysInMonth } from "@/lib/format";
import { ofMonth, opCategory, total } from "@/lib/stats";
import { Card, MonthNav, PageHeader, Row } from "./ui";
import Questions from "./Questions";

const toBase64 = (f: File) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = fail;
    r.readAsDataURL(f);
  });

type Props = { days: Day[]; ops: Op[]; today: string; onOps: (o: Op[]) => void; uploadReq?: number; onStatement?: (to: string) => void; onMore: () => void };

export default function Expenses({ days, ops, today, onOps, uploadReq = 0, onStatement, onMore }: Props) {
  const lastWithOps = ops.find((o) => o.status !== "question")?.date.slice(0, 7);
  const [ym, setYm] = useState(lastWithOps ?? today.slice(0, 7));
  const [view, setView] = useState<"main" | "questions">("main");
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [log, setLog] = useState<StatementLog[] | null>(null);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { statementsLog().then((r) => r.ok && setLog(r.data)); }, [ops.length]);
  // Кнопка «Завантажити вручну» з вікна-нагадування одразу відкриває вибір файлу.
  useEffect(() => { if (uploadReq) file.current?.click(); }, [uploadReq]);

  const questions = ops.filter((o) => o.status === "question").length;
  const categories = [...new Set(ops.filter((o) => o.status === "expense").map(opCategory))].sort();
  if (view === "questions") return <Questions ops={ops} categories={categories} onOps={onOps} onBack={() => setView("main")} />;

  const month = ops.filter((o) => o.date.startsWith(ym));
  const exp = month.filter((o) => o.status === "expense");
  const excluded = month.filter((o) => o.status === "excluded");
  const spentSum = Math.round(exp.reduce((a, o) => a + o.amount, 0));
  const income = total(ofMonth(days, ym)).income;
  const byCat = Object.entries(
    exp.reduce<Record<string, Op[]>>((a, o) => ((a[opCategory(o)] ??= []).push(o), a), {}),
  ).map(([name, list]) => ({ name, list, sum: Math.round(list.reduce((a, o) => a + o.amount, 0)) })).sort((a, b) => b.sum - a.sum);
  const max = Math.max(1, ...byCat.map((c) => c.sum));
  const top = [...exp].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const daysCount = ym === today.slice(0, 7) ? Number(today.slice(8)) : daysInMonth(ym);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg("");
    start(async () => {
      const res = await uploadStatement({ data: await toBase64(f), filename: f.name });
      if (!res.ok) return setMsg(res.error);
      const r = res.data.result;
      onOps(res.data.ops);
      onStatement?.(r.to);
      if (r.to) setYm(r.to.slice(0, 7));
      setMsg(`Виписка ${humanDate(r.from)} — ${humanDate(r.to)}: нових списань ${r.added} з ${r.total}${r.added < r.total ? " (решта вже були)" : ""}. Поступлення пропущено: ${r.skippedIncome}.${r.questions ? ` Питань: ${r.questions}.` : ""}`);
    });
  };

  const restore = (o: Op) => start(async () => { const r = await answerOp({ id: o.id, status: "expense", category: null, remember: false }); if (r.ok) onOps(r.data); });

  const upload = (
    <button type="button" onClick={() => file.current?.click()} disabled={pending} className="flex h-12 w-full items-center justify-between rounded-lg border border-line px-4 text-left font-medium disabled:opacity-60">
      {pending ? "Завантажую…" : "Завантажити виписку (.xlsx)"} <span aria-hidden>↑</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Витрати" onMore={onMore} />
      <input ref={file} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} className="sr-only" tabIndex={-1} aria-label="Файл виписки" />

      {ops.some((o) => o.asked || o.status === "question") && (
        <button type="button" onClick={() => setView("questions")}
          className={`flex items-center justify-between rounded-xl border bg-surface p-4 text-left ${questions ? "border-tips" : "border-line"}`}>
          <span>
            <span className="block font-semibold">Питання по виписках</span>
            <span className="text-sm text-muted">
              {questions ? `Чекають відповіді: ${questions}` : "Усе розібрано"} · відповідей: {ops.filter((o) => o.asked && o.status !== "question").length}
            </span>
          </span>
          <span aria-hidden className={`text-xl ${questions ? "text-tips" : "text-muted"}`}>›</span>
        </button>
      )}

      <MonthNav title={monthTitle(ym)} onPrev={() => setYm(shiftMonth(ym, -1))} onNext={() => setYm(shiftMonth(ym, 1))} nextDisabled={ym >= today.slice(0, 7)} />

      {month.length === 0 ? (
        <Card>
          <p role="status" className="py-4 text-center text-muted">За цей місяць виписки ще немає.</p>
          {upload}
        </Card>
      ) : (
        <>
          <section className="rounded-xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">Витрачено з картки</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight">{uah(spentSum)}</p>
            <p className="mt-1 text-sm text-muted">У середньому {uah(spentSum / Math.max(1, daysCount))} на день</p>
            <div className="mt-3 divide-y divide-line border-t border-line">
              <Row label="Заробив за місяць" value={uah(income)} dot="bg-accent" />
              <Row label="Витратив з картки" value={uah(spentSum)} dot="bg-expense" />
              <Row label="Різниця" value={`${income - spentSum < 0 ? "−" : ""}${uah(Math.abs(income - spentSum))}`} />
            </div>
          </section>

          <Card title="По категоріях">
            <ul className="flex flex-col gap-1">
              {byCat.map((c) => (
                <li key={c.name}>
                  <button type="button" onClick={() => setOpen(open === c.name ? null : c.name)} aria-expanded={open === c.name} className="w-full py-2 text-left">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{c.name} <span className="text-xs font-normal text-muted">· {c.list.length}</span></span>
                      <span className="tabular-nums">{uah(c.sum)}</span>
                    </span>
                    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-surface-2">
                      <span className="block h-full rounded-full bg-expense" style={{ width: `${(c.sum / max) * 100}%` }} />
                    </span>
                  </button>
                  {open === c.name && (
                    <ul className="mb-2 divide-y divide-line rounded-lg bg-surface-2/50 px-3 text-sm">
                      {c.list.map((o) => (
                        <li key={o.id} className="flex justify-between gap-3 py-2">
                          <span className="min-w-0"><span className="block truncate">{o.description}</span><span className="text-xs text-muted">{humanDate(o.date)}</span></span>
                          <span className="shrink-0 tabular-nums">{uah(o.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Найбільші платежі">
            <ul className="divide-y divide-line">
              {top.map((o) => (
                <li key={o.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0"><span className="block truncate font-medium">{o.description}</span><span className="text-xs text-muted">{humanDate(o.date)} · {opCategory(o)}</span></span>
                  <span className="shrink-0 font-semibold tabular-nums">{uah(o.amount)}</span>
                </li>
              ))}
            </ul>
          </Card>

          {excluded.length > 0 && (
            <Card title={`Не враховано · ${uah(excluded.reduce((a, o) => a + o.amount, 0))}`}>
              <ul className="divide-y divide-line">
                {excluded.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0"><span className="block truncate">{o.description}</span><span className="text-xs text-muted">{humanDate(o.date)} · {uah(o.amount)}</span></span>
                    <button type="button" disabled={pending} onClick={() => restore(o)} className="shrink-0 text-sm font-medium text-accent">Рахувати</button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <Card title="Виписка">
        {month.length > 0 && upload}
        {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
        <p className="mt-2 text-xs text-muted">Рахуються лише списання з картки. Поступлення пропускаються. Виписку можна завантажити повторно: ті самі операції не задвояться.</p>
        {log && log.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-t border-line text-xs text-muted">
            {log.slice(0, 6).map((l) => (
              <li key={l.id} className="py-1.5">
                {humanDate(l.createdAt.slice(0, 10))}, {l.createdAt.slice(11)} · {l.source === "gmail" ? "з пошти" : "вручну"} · {l.from ? `${humanDate(l.from)} — ${humanDate(l.to!)}` : "—"} · нових {l.added}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
