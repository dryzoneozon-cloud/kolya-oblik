"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Report as R } from "@/lib/types";
import { listReports, sendReport, setReportDone } from "@/app/actions";
import { humanDate } from "@/lib/format";
import Dictate from "./Dictate";
import { Card } from "./ui";

const SCREENS = ["Головна", "Календар", "Статистика", "Запис дня", "Вхід", "Інше"];

/** Зменшує фото до ~1000px, щоб воно влізло в базу. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.6);
}

export default function Report({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState("");
  const [screen, setScreen] = useState("");
  const [image, setImage] = useState("");
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState<R | null>(null);
  const [list, setList] = useState<R[] | null>(null);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listReports().then((r) => setList(r.ok ? r.data : []));
  }, []);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      setImage(await shrink(f));
    } catch {
      setMsg("Не вдалося прочитати фото.");
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    start(async () => {
      const device = `${navigator.userAgent} · ${window.innerWidth}×${window.innerHeight} · ${matchMedia("(prefers-color-scheme: dark)").matches ? "темна" : "світла"}`;
      const res = await sendReport({ text, screen, device, image });
      if (!res.ok) return setMsg(res.error);
      setSent(res.data);
      setList((prev) => [res.data, ...(prev ?? [])]);
      setText("");
      setImage("");
      setScreen("");
    });
  };

  const share = (r: R) => {
    const body = `Облік, звернення №${r.id}${r.screen ? ` (${r.screen})` : ""}:\n${r.text}`;
    if (navigator.share) navigator.share({ text: body }).catch(() => {});
    else navigator.clipboard?.writeText(body).then(() => setMsg("Текст скопійовано."));
  };

  const toggle = (r: R) =>
    start(async () => {
      const res = await setReportDone(r.id, !r.done);
      if (res.ok) setList((prev) => prev!.map((x) => (x.id === r.id ? { ...x, done: !r.done } : x)));
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Назад" className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-xl">‹</button>
        <h1 className="text-2xl font-semibold tracking-tight">Щось не так?</h1>
      </div>

      <Card>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Dictate
            id="r-text"
            label="Розкажіть, що не подобається або що зламалось"
            value={text}
            onChange={setText}
            placeholder="Наприклад: у календарі цифри налазять одна на одну"
            rows={4}
          />
          <fieldset>
            <legend className="mb-2 text-sm text-muted">Де це? (не обовʼязково)</legend>
            <div className="flex flex-wrap gap-2">
              {SCREENS.map((sc) => (
                <button key={sc} type="button" onClick={() => setScreen(screen === sc ? "" : sc)} aria-pressed={screen === sc} className={`h-10 rounded-full border px-3 text-sm ${screen === sc ? "border-accent bg-accent text-on-accent" : "border-line"}`}>
                  {sc}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => file.current?.click()} className="h-11 rounded-lg border border-line px-3 text-sm font-medium">
              {image ? "Замінити фото" : "Додати знімок екрана"}
            </button>
            {image && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Доданий знімок" className="h-11 w-auto rounded border border-line" />
                <button type="button" onClick={() => setImage("")} className="text-sm text-expense">Прибрати</button>
              </>
            )}
            <input ref={file} type="file" accept="image/*" onChange={onFile} className="sr-only" tabIndex={-1} aria-label="Знімок екрана" />
          </div>
          {msg && <p role="alert" className="text-sm text-expense">{msg}</p>}
          <button type="submit" disabled={pending || text.trim().length < 3} className="h-14 rounded-lg bg-accent text-lg font-semibold text-on-accent disabled:opacity-60">
            {pending ? "Надсилаю…" : "Надіслати"}
          </button>
        </form>
      </Card>

      {sent && (
        <Card>
          <p role="status" className="font-medium">Записано, звернення №{sent.id}. Дякую!</p>
          <p className="mt-1 text-sm text-muted">Щоб його побачили швидше, перешліть одним дотиком:</p>
          <button type="button" onClick={() => share(sent)} className="mt-3 h-11 w-full rounded-lg border border-accent font-medium text-accent">
            Переслати в месенджер
          </button>
        </Card>
      )}

      <Card title="Попередні звернення">
        {list === null ? (
          <div role="status" aria-busy="true" aria-label="Завантаження" className="h-12 animate-pulse rounded bg-surface-2" />
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">Поки що звернень немає.</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="py-3">
                <p className="text-xs text-muted">
                  №{r.id} · {humanDate(r.createdAt.slice(0, 10))}, {r.createdAt.slice(11)}
                  {r.screen && ` · ${r.screen}`}
                </p>
                <p className={`mt-1 whitespace-pre-wrap ${r.done ? "text-muted line-through" : ""}`}>{r.text}</p>
                {r.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.image} alt={`Знімок до звернення №${r.id}`} className="mt-2 max-h-64 rounded border border-line" />
                )}
                <div className="mt-2 flex gap-4 text-sm">
                  <button type="button" onClick={() => toggle(r)} disabled={pending} className="font-medium text-accent">
                    {r.done ? "↺ Повернути в роботу" : "✓ Позначити виправленим"}
                  </button>
                  <button type="button" onClick={() => share(r)} className="text-muted">Переслати</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
