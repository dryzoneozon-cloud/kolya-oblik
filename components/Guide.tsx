"use client";

import { useEffect, useRef } from "react";

const STEPS = [
  { t: "Натисніть зелений «+» внизу", d: "Так записується день. Відкриється форма на сьогодні." },
  { t: "Впишіть суми або скажіть голосом", d: "Зарплата, чай, скільки видали на руки. Борг порахується сам: зарплата мінус видане. Можна сказати одним реченням: «зарплата 10000, чай 500, на руки 6000»." },
  { t: "Натисніть «Зберегти»", d: "Готово. Запис одразу видно на всіх екранах і на будь-якому телефоні чи компʼютері." },
];

const SCREENS = [
  { t: "Головна", d: "Дохід за місяць і тиждень, останні 14 днів, скільки пішло на руки і в борг." },
  { t: "Календар", d: "Усі дні місяця. Чим темніший день, тим більший дохід. Торкніться дня, щоб виправити або дописати запис заднім числом." },
  { t: "Статистика", d: "За місяць, рік або весь час: середній день, середній чай, найкращий день, дохід за днями тижня." },
  { t: "Витрати", d: "Що витрачено з картки за місяць, по категоріях. Береться з виписки Приватбанку раз на місяць. Незрозумілі операції сайт питає окремо." },
  { t: "Ще", d: "Ця інструкція, відео, копія даних для Excel і кнопка «Щось не так?», якщо щось зламалось чи виглядає криво." },
];

const MATH = [
  ["Дохід", "зарплата + чай"],
  ["Робочий день", "день, де є зарплата або чай"],
  ["Середній день", "дохід ÷ робочі дні"],
  ["Середній чай", "увесь чай ÷ робочі дні"],
  ["В борг", "зарплата − видане на руки (можна виправити вручну)"],
];

const HOME = [
  "Відкрийте сайт у Safari (саме Safari, не Chrome).",
  "Натисніть кнопку «Поділитися» внизу екрана: квадрат зі стрілкою вгору.",
  "Прогорніть список і виберіть «На екран „Додому“».",
  "Натисніть «Додати». На екрані зʼявиться іконка «Облік».",
  "Далі відкривайте з іконки. PIN спитає один раз і запамʼятає на пів року.",
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </section>
  );
}

export default function Guide({ first, onClose }: { first: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="guide-title" className="sheet fixed inset-0 m-0 mx-auto h-dvh max-h-none w-full max-w-[480px] overflow-y-auto bg-bg text-text backdrop:bg-black/50">
      <div className="px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <h2 id="guide-title" className="text-2xl font-semibold tracking-tight">{first ? "Вітаю! Ось як це працює" : "Як користуватись"}</h2>
        <p className="mt-1 text-muted">Щодня один запис: скільки заробив і скільки видали. Решту порахує застосунок.</p>

        <Section title="Як записати день">
          <ol className="flex flex-col gap-2">
            {STEPS.map((s, i) => (
              <li key={s.t} className="flex gap-3 rounded-xl border border-line bg-surface p-4">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-on-accent">{i + 1}</span>
                <span>
                  <span className="block font-medium">{s.t}</span>
                  <span className="text-sm text-muted">{s.d}</span>
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section title="Що де дивитись">
          <dl className="divide-y divide-line rounded-xl border border-line bg-surface px-4">
            {SCREENS.map((s) => (
              <div key={s.t} className="py-3">
                <dt className="font-medium">{s.t}</dt>
                <dd className="text-sm text-muted">{s.d}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Як рахується">
          <dl className="divide-y divide-line rounded-xl border border-line bg-surface px-4">
            {MATH.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="shrink-0 font-medium">{k}</dt>
                <dd className="text-right text-sm text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Іконка на екрані iPhone">
          <ol className="list-decimal space-y-1.5 rounded-xl border border-line bg-surface py-4 pl-9 pr-4 text-sm">
            {HOME.map((h) => <li key={h}>{h}</li>)}
          </ol>
        </Section>
      </div>

      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-[480px] border-t border-line bg-surface/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
        <button type="button" autoFocus onClick={() => ref.current?.close()} className="h-14 w-full rounded-lg bg-accent text-lg font-semibold text-on-accent">
          {first ? "Зрозуміло, почати" : "Закрити"}
        </button>
      </div>
    </dialog>
  );
}
