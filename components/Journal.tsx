"use client";

import { useEffect, useState } from "react";
import type { HistoryItem, VoiceItem } from "@/lib/types";
import { listJournal } from "@/app/actions";
import { humanDate, num } from "@/lib/format";
import { Card } from "./ui";

const KEYS = [["salary", "зарплата"], ["tips", "чай"], ["cash", "на руки"], ["debt", "борг"], ["expenses", "витрати"]] as const;
const ACTION = { create: "Новий запис", update: "Зміна", delete: "Видалено", import: "Імпорт" } as const;
type Vals = HistoryItem["after"];

const line = (v: Vals) => (v ? KEYS.filter(([k]) => v[k]).map(([k, n]) => `${n} ${num(v[k]!)}`).join(" · ") || "усе по нулях" : "—");
const when = (s: string) => `${humanDate(s.slice(0, 10))}, ${s.slice(11)}`;
/** Поля, де збережене відрізняється від того, що розклав голос. */
const fixed = (h: HistoryItem) => (h.heard && h.after ? KEYS.filter(([k]) => h.heard![k] !== undefined && h.heard![k] !== h.after![k]).map(([, n]) => n) : []);

export default function Journal({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<{ history: HistoryItem[]; unsaved: VoiceItem[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listJournal().then((r) => (r.ok ? setData(r.data) : setError(r.error)));
  }, []);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `oblik-zhurnal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shown = data?.history.filter((h) => h.action !== "import").slice(0, 150) ?? [];
  const imported = data?.history.filter((h) => h.action === "import").length ?? 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Журнал записів</h1>
      </div>
      <p className="text-sm text-muted">Тут усе, що вводили і змінювали: що було, що стало, і що почув мікрофон. Звідси можна відновити будь-який запис.</p>

      {error && <Card><p role="alert" className="text-expense">{error}</p></Card>}
      {!data && !error && <div role="status" aria-busy="true" aria-label="Завантаження" className="h-24 animate-pulse rounded-xl bg-surface-2" />}

      {data && (
        <>
          <button type="button" onClick={download} className="flex h-12 items-center justify-between rounded-lg border border-line bg-surface px-4 font-medium">
            Зберегти весь журнал (JSON) <span aria-hidden>↓</span>
          </button>

          {data.unsaved.length > 0 && (
            <Card title={`Сказано голосом, але не збережено · ${data.unsaved.length}`}>
              <ul className="divide-y divide-line">
                {data.unsaved.slice(0, 50).map((v) => (
                  <li key={v.id} className="py-2.5 text-sm">
                    <p className="text-xs text-muted">{when(v.createdAt)} · голос №{v.id}</p>
                    {v.error ? <p className="text-expense">Не розпізнано: {v.error}</p> : <p>«{v.transcript}»</p>}
                    {v.heard && <p className="text-muted">Розклав: {line(v.heard)}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title={`Зміни записів · ${shown.length}${imported ? ` (ще ${imported} з імпорту)` : ""}`}>
            {shown.length === 0 ? (
              <p className="text-sm text-muted">Змін ще не було. Журнал ведеться з моменту його ввімкнення.</p>
            ) : (
              <ul className="divide-y divide-line">
                {shown.map((h) => {
                  const diff = fixed(h);
                  return (
                    <li key={h.id} className="py-3 text-sm">
                      <p className="text-xs text-muted">
                        {when(h.createdAt)} · {h.source === "voice" ? "голосом" : "вручну"}
                      </p>
                      <p className="font-medium">
                        {ACTION[h.action]}: день {humanDate(h.date)}
                      </p>
                      {h.before && <p className="text-muted">Було: {line(h.before)}</p>}
                      {h.after && <p>Стало: {line(h.after)}</p>}
                      {h.transcript && <p className="mt-1 text-muted">Почув: «{h.transcript}»</p>}
                      {diff.length > 0 && <p className="mt-1 font-medium text-tips">⚠ Після голосу виправлено вручну: {diff.join(", ")}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
