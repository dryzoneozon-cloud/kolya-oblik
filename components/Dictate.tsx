"use client";

import { useEffect, useRef, useState } from "react";

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

const LANGS = [
  { id: "uk-UA", label: "УКР" },
  { id: "ru-RU", label: "РУС" },
];

type Props = { id: string; label: string; value: string; onChange: (v: string) => void; onDone?: (v: string) => void; placeholder: string; rows?: number };

/** Поле з диктовкою: кнопка мікрофона (де браузер уміє) або мікрофон на клавіатурі телефона. */
export default function Dictate({ id, label, value, onChange, onDone, placeholder, rows = 2 }: Props) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [lang, setLang] = useState("uk-UA");
  const [failed, setFailed] = useState(false);
  const rec = useRef<Rec | null>(null);
  const last = useRef("");

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    setLang(localStorage.getItem("oblik_lang") ?? "uk-UA");
    return () => rec.current?.stop();
  }, []);

  const toggle = () => {
    if (on) return rec.current?.stop();
    const w = window as unknown as Record<string, new () => Rec>;
    const r = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    const base = value.trim();
    r.onresult = (e) => {
      const said = Array.from(e.results, (x) => x[0].transcript).join(" ").trim();
      last.current = [base, said].filter(Boolean).join(" ");
      onChange(last.current);
    };
    r.onerror = () => setFailed(true);
    r.onend = () => {
      setOn(false);
      if (last.current) onDone?.(last.current);
    };
    rec.current = r;
    last.current = "";
    setFailed(false);
    try {
      r.start();
      setOn(true);
    } catch {
      setFailed(true);
    }
  };

  const pickLang = (l: string) => {
    setLang(l);
    localStorage.setItem("oblik_lang", l);
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-sm text-muted">{label}</label>
        {supported && (
          <div role="group" aria-label="Мова диктовки" className="flex gap-1">
            {LANGS.map((l) => (
              <button key={l.id} type="button" onClick={() => pickLang(l.id)} aria-pressed={lang === l.id} className={`h-7 rounded-md px-2 text-xs font-medium ${lang === l.id ? "bg-surface-2 text-text" : "text-muted"}`}>
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-stretch gap-2">
        <textarea
          id={id}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-12 w-full flex-1 resize-none rounded-lg border border-line bg-bg px-3 py-2.5 text-base"
        />
        {supported && (
          <button
            type="button"
            onClick={toggle}
            aria-label={on ? "Зупинити запис" : "Диктувати голосом"}
            aria-pressed={on}
            className={`grid w-14 shrink-0 place-items-center rounded-lg ${on ? "animate-pulse bg-expense text-white" : "bg-accent text-on-accent"}`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {on ? <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" /> : <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />}
            </svg>
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted" aria-live="polite">
        {on
          ? "Слухаю… говоріть."
          : failed || !supported
            ? "Щоб диктувати: торкніться поля і натисніть мікрофон на клавіатурі телефона."
            : "Натисніть мікрофон і говоріть або напишіть текстом."}
      </p>
    </div>
  );
}
