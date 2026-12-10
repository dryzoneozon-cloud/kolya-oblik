"use client";

import { useEffect, useRef } from "react";
import { monthGen } from "@/lib/due";

const STEPS = [
  "Відкрийте Приват24 → картку → «Історія операцій».",
  "Виберіть період з 1-го числа по сьогодні.",
  "Натисніть «Надіслати на e-mail».",
  "Лист прийде на пошту, сайт забере виписку сам протягом години. Тоді це вікно зникне.",
];

/** Повноекранне нагадування про виписку. Ховається лише до наступного відкриття сайту. */
export function StatementNag({ ym, onLater, onUpload }: { ym: string; onLater: () => void; onUpload: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onLater} aria-labelledby="nag-title" className="sheet fixed inset-0 m-0 mx-auto h-dvh max-h-none w-full max-w-[480px] bg-bg text-text backdrop:bg-black/60">
      <div className="flex h-full flex-col px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))]">
        <div aria-hidden className="grid size-16 place-items-center rounded-2xl bg-expense text-3xl text-white">!</div>
        <h2 id="nag-title" className="mt-5 text-3xl font-semibold leading-tight tracking-tight">Час вивантажити виписку за {monthGen(ym)}</h2>
        <p className="mt-2 text-muted">Без неї не порахуються витрати з картки за місяць.</p>
        <ol className="mt-6 flex flex-col gap-2">
          {STEPS.map((s, i) => (
            <li key={s} className="flex gap-3 rounded-xl border border-line bg-surface p-4">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="mt-auto flex flex-col gap-2 pt-6">
          <button type="button" onClick={() => { ref.current?.close(); onUpload(); }} className="h-12 rounded-lg border border-line font-medium">
            Є файл? Завантажити вручну
          </button>
          <button type="button" autoFocus onClick={() => ref.current?.close()} className="h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent">
            Нагадати пізніше
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Плашка, поки вікно сховане, а виписки ще немає. */
export function StatementBanner({ ym, onOpen }: { ym: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="mb-3 flex w-full items-center justify-between rounded-xl bg-expense px-4 py-3 text-left text-white">
      <span className="font-medium">Чекаємо виписку за {monthGen(ym)}</span>
      <span aria-hidden>›</span>
    </button>
  );
}
