"use client";

import { useState } from "react";
import { uah } from "@/lib/format";

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-4 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, compact }: { label: string; value: string; hint?: string; compact?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border border-line bg-surface ${compact ? "whitespace-nowrap px-2.5 py-4" : "p-4"}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${compact ? "text-lg" : "text-xl"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Row({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="flex items-center gap-2 text-muted">
        {dot && <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />}
        {label}
      </span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

/** Смуга «на руки / в борг» */
export function Split({ cash, debt }: { cash: number; debt: number }) {
  const sum = cash + debt;
  if (!sum) return <p className="text-sm text-muted">Ще немає даних.</p>;
  const p = Math.round((cash / sum) * 100);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`На руки ${p}%, в борг ${100 - p}%`}>
        <div className="bg-accent" style={{ width: `${p}%` }} />
        <div className="bg-debt" style={{ width: `${100 - p}%` }} />
      </div>
      <div className="mt-2">
        <Row label={`На руки · ${p}%`} value={uah(cash)} dot="bg-accent" />
        <Row label={`В борг · ${100 - p}%`} value={uah(debt)} dot="bg-debt" />
      </div>
    </div>
  );
}

export type Bar = { key: string; label: string; title: string; salary: number; tips: number };

export function Bars({ items, hint }: { items: Bar[]; hint: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const max = Math.max(1, ...items.map((i) => i.salary + i.tips));
  const cur = items.find((i) => i.key === sel);
  return (
    <div>
      <p className="min-h-5 text-sm tabular-nums text-muted" aria-live="polite">
        {cur ? (
          <>
            <span className="font-medium text-text">{cur.title}:</span> {uah(cur.salary + cur.tips)}
            {cur.tips > 0 && ` · чай ${uah(cur.tips)}`}
          </>
        ) : (
          hint
        )}
      </p>
      <div className="mt-2 flex h-36 items-end gap-[3px]">
        {items.map((i) => (
          <button
            key={i.key}
            type="button"
            onClick={() => setSel(sel === i.key ? null : i.key)}
            aria-label={`${i.title}: ${uah(i.salary + i.tips)}`}
            aria-pressed={sel === i.key}
            className={`flex h-full min-w-0 flex-1 flex-col justify-end ${sel && sel !== i.key ? "opacity-40" : ""}`}
          >
            {i.salary + i.tips === 0 ? (
              <span className="h-[3px] rounded-sm bg-surface-2" />
            ) : (
              <>
                <span className="rounded-t-sm bg-tips" style={{ height: `${(i.tips / max) * 100}%` }} />
                <span className={`bg-accent ${i.tips ? "" : "rounded-t-sm"}`} style={{ height: `${(i.salary / max) * 100}%` }} />
              </>
            )}
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px]" aria-hidden>
        {items.map((i) => (
          <span key={i.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[11px] text-muted">
            {i.label}
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-accent" />Зарплата</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-tips" />Чай</span>
      </div>
    </div>
  );
}

export function MonthNav({ title, onPrev, onNext, nextDisabled }: { title: string; onPrev: () => void; onNext: () => void; nextDisabled?: boolean }) {
  const btn = "grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl disabled:opacity-30";
  return (
    <div className="flex items-center justify-between">
      <button type="button" onClick={onPrev} aria-label="Назад" className={btn}>‹</button>
      <h2 className="text-lg font-semibold">{title}</h2>
      <button type="button" onClick={onNext} disabled={nextDisabled} aria-label="Вперед" className={btn}>›</button>
    </div>
  );
}

/** Заголовок екрана: назва зліва, кнопка «Ще» (меню) справа. */
export function PageHeader({ title, sub, onMore }: { title: string; sub?: string; onMore?: () => void }) {
  return (
    <header className="flex items-start justify-between gap-3 pb-1">
      <div className="min-w-0">
        {sub && <p className="text-sm text-muted">{sub}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      {onMore && (
        <button type="button" onClick={onMore} aria-label="Ще: допомога, журнал, налаштування" className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted">
          <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
        </button>
      )}
    </header>
  );
}
