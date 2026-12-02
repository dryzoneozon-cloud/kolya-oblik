"use client";

import { useEffect, useRef, useState } from "react";
import { voice } from "@/app/actions";
import type { VoiceResult } from "@/lib/voice";

const MAX_SECONDS = 60;

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

/** Одна кнопка: натиснув, сказав, натиснув ще раз. Запис іде на сервер, там його розпізнає ШІ. */
export default function Voice({ mode, label, onResult }: { mode: "day" | "text"; label: string; onResult: (r: VoiceResult) => void }) {
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanup = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    rec.current?.stream.getTracks().forEach((t) => t.stop());
  };
  useEffect(() => () => { if (rec.current?.state === "recording") rec.current.stop(); cleanup(); }, []);

  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError("Цей браузер не вміє записувати звук. Оновіть iOS або відкрийте в Safari.");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError("Немає доступу до мікрофона. Дозвольте його для цього сайту в налаштуваннях телефона.");
    }
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = async () => {
      cleanup();
      setState("busy");
      try {
        const blob = new Blob(chunks, { type: r.mimeType });
        const res = await voice({ audio: await toBase64(blob), mime: r.mimeType, mode });
        if (!res.ok) setError(res.error);
        else if (!res.data.transcript.trim()) setError("Нічого не почув. Скажіть ще раз, ближче до телефона.");
        else onResult(res.data);
      } catch {
        setError("Не вдалося розпізнати. Перевірте інтернет і спробуйте ще раз.");
      }
      setState("idle");
    };
    rec.current = r;
    r.start();
    setSeconds(0);
    setState("rec");
    timer.current = setInterval(() => setSeconds((s) => { if (s + 1 >= MAX_SECONDS) r.stop(); return s + 1; }), 1000);
  };

  const onClick = () => (state === "rec" ? rec.current?.stop() : start());

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={state === "busy"}
        aria-pressed={state === "rec"}
        className={`flex h-14 w-full items-center justify-center gap-3 rounded-lg text-base font-semibold disabled:opacity-70 ${state === "rec" ? "bg-expense text-white" : "border border-accent text-accent"}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className={`size-6 ${state === "rec" ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {state === "rec" ? <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" /> : <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />}
        </svg>
        {state === "rec" ? `Зупинити · 0:${String(seconds).padStart(2, "0")}` : state === "busy" ? "Розпізнаю…" : label}
      </button>
      <p className="mt-1 min-h-4 text-xs text-muted" aria-live="polite">
        {state === "rec" ? "Слухаю. Договорите — натисніть кнопку ще раз." : ""}
      </p>
      {error && <p role="alert" className="text-sm text-expense">{error}</p>}
    </div>
  );
}
