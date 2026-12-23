"use client";

import { useEffect, useState, useTransition } from "react";
import { adminAccess, disableAdmin, newAdminPassword } from "@/app/actions";
import { Card } from "./ui";

const LINK = "kolya-oblik.vercel.app/admin";

/** «Ще → Вхід адміністратора»: одна кнопка — новий пароль, який треба передати адміністратору. */
export default function AdminAccess() {
  const [login, setLogin] = useState<string | null | undefined>(undefined);
  const [fresh, setFresh] = useState<{ login: string; password: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    adminAccess().then((r) => (r.ok ? setLogin(r.data.login) : setMsg(r.error)));
  }, []);

  const create = () => {
    if (login && !confirm("Створити новий пароль? Старий одразу перестане працювати.")) return;
    start(async () => {
      const r = await newAdminPassword("admin");
      if (!r.ok) return setMsg(r.error);
      setFresh(r.data);
      setLogin(r.data.login);
      setMsg("");
    });
  };

  const off = () => {
    if (!confirm("Вимкнути вхід адміністратора? Вона не зможе вносити записи, доки не створиш новий пароль.")) return;
    start(async () => {
      const r = await disableAdmin();
      if (!r.ok) return setMsg(r.error);
      setLogin(null);
      setFresh(null);
    });
  };

  const text = fresh ? `Вхід в облік: ${LINK}\nЛогін: ${fresh.login}\nПароль: ${fresh.password}` : "";
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMsg("Скопійовано");
      }
    } catch {
      /* закрили вікно «Поділитися» */
    }
  };

  const btn = "flex h-12 w-full items-center justify-center rounded-lg font-medium disabled:opacity-60";

  return (
    <Card title="Вхід адміністратора">
      {login === undefined ? (
        <p className="text-sm text-muted">Завантажую…</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            {login ? `Увімкнено. Логін: ${login}.` : "Вимкнено: адміністратор ще не може увійти."} Посилання для неї: {LINK}
          </p>
          {fresh && (
            <div className="rounded-lg border border-accent bg-accent/10 p-3">
              <p className="text-sm">Передай адміністратору (пароль показується один раз):</p>
              <p className="mt-2 font-mono text-base leading-relaxed">
                Логін: <b>{fresh.login}</b>
                <br />
                Пароль: <b>{fresh.password}</b>
              </p>
              <button type="button" onClick={share} className={`${btn} mt-3 bg-accent text-on-accent`}>Надіслати адміністратору</button>
            </div>
          )}
          <button type="button" onClick={create} disabled={pending} className={`${btn} border border-line`}>
            {pending ? "Хвилинку…" : login ? "Новий пароль" : "Увімкнути і створити пароль"}
          </button>
          {login && (
            <button type="button" onClick={off} disabled={pending} className={`${btn} text-expense`}>Вимкнути вхід адміністратора</button>
          )}
          {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
        </div>
      )}
    </Card>
  );
}
