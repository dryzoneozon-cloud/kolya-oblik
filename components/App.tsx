"use client";

import { useEffect, useMemo, useState } from "react";
import type { Day, Op } from "@/lib/types";
import { localToday } from "@/lib/format";
import Home from "./Home";
import Calendar from "./Calendar";
import Stats from "./Stats";
import More from "./More";
import Expenses from "./Expenses";
import { StatementBanner, StatementNag } from "./StatementNag";
import { statementDue, type LastStatement } from "@/lib/due";
import DaySheet from "./DaySheet";
import Guide from "./Guide";
import Requests from "./Requests";
import { adminInbox, syncState, type AdminInbox } from "@/app/actions";

type Tab = "home" | "cal" | "stats" | "exp" | "more" | "requests";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Головна", icon: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { id: "cal", label: "Календар", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { id: "stats", label: "Статистика", icon: "M5 20V11M12 20V4M19 20v-6" },
  { id: "exp", label: "Витрати", icon: "M3 7h18v12H3zM3 11h18M7 15h4" },
];

export default function App({ initialDays, initialOps, initialLast, serverToday, initialInbox }: { initialDays: Day[]; initialOps: Op[]; initialLast: LastStatement; serverToday: string; initialInbox: AdminInbox }) {
  const [inbox, setInbox] = useState(initialInbox);
  const [last, setLast] = useState(initialLast);
  const [nagHidden, setNagHidden] = useState(false);
  const [uploadReq, setUploadReq] = useState(0);
  const [days, setDays] = useState(initialDays);
  const [ops, setOps] = useState(initialOps);
  const [today, setToday] = useState(serverToday);
  const [tab, setTab] = useState<Tab>("home");
  const [editing, setEditing] = useState<string | null>(null);
  const [guide, setGuide] = useState<"first" | "help" | null>(null);

  useEffect(() => {
    // Для перевірки на компʼютері: ?today=2026-12-29 (лише не в production).
    const fake = process.env.NODE_ENV !== "production" ? new URLSearchParams(location.search).get("today") : null;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      setToday(fake ?? localToday());
      // Адміністратор могла внести день або запит, поки застосунок був згорнутий.
      syncState().then((r) => {
        if (!r.ok) return;
        setDays(r.data.days);
        setInbox({ conflicts: r.data.conflicts, requests: r.data.requests });
      });
    };
    sync();
    if (!localStorage.getItem("oblik_guide_seen")) setGuide("first");
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const due = statementDue(today, last);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const conflicts = useMemo(() => new Set(inbox.conflicts.map((c) => c.date)), [inbox]);
  const pendingCount = inbox.requests.filter((r) => r.state === "new").length + conflicts.size;
  const setDay = (date: string, day: Day | null) => (day ? merge([day]) : setDays((prev) => prev.filter((d) => d.date !== date)));
  const merge = (list: Day[]) =>
    setDays((prev) => {
      const map = new Map(prev.map((d) => [d.date, d]));
      for (const d of list) map.set(d.date, d);
      return [...map.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
    });

  const tabBtn = (t: (typeof TABS)[number]) => (
    <button
      key={t.id}
      type="button"
      onClick={() => setTab(t.id)}
      aria-current={tab === t.id ? "page" : undefined}
      className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${tab === t.id ? "font-semibold text-accent" : "text-muted"}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={tab === t.id ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d={t.icon} />
      </svg>
      {t.label}
    </button>
  );

  return (
    <div className="mx-auto min-h-dvh max-w-[480px]">
      <main className="px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
        {due && nagHidden && <StatementBanner ym={due} onOpen={() => setNagHidden(false)} />}
        {tab === "home" && <Home days={days} ops={ops} today={today} byDate={byDate} conflicts={conflicts} pending={pendingCount} onRequests={() => setTab("requests")} onEdit={setEditing} onExpenses={() => setTab("exp")} onMore={() => setTab("more")} />}
        {tab === "requests" && <Requests requests={inbox.requests} conflicts={inbox.conflicts} byDate={byDate} onInbox={setInbox} onDay={setDay} onBack={() => setTab("home")} />}
        {tab === "cal" && <Calendar days={days} ops={ops} today={today} byDate={byDate} onEdit={setEditing} onMore={() => setTab("more")} />}
        {tab === "stats" && <Stats days={days} ops={ops} today={today} onMore={() => setTab("more")} />}
        {tab === "exp" && <Expenses days={days} ops={ops} today={today} onOps={setOps} onMore={() => setTab("more")} uploadReq={uploadReq} onStatement={(to) => setLast((l) => ({ to: to && (!l.to || to > l.to) ? to : l.to, received: today }))} />}
        {tab === "more" && <More onRequests={() => setTab("requests")} days={days} onImported={merge} onGuide={() => setGuide("help")} onBack={() => setTab("home")} />}
      </main>

      <nav aria-label="Розділи" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-[480px] items-center px-2">
          {TABS.slice(0, 2).map(tabBtn)}
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              onClick={() => setEditing(today)}
              aria-label="Додати запис"
              className="-mt-6 grid size-14 place-items-center rounded-full bg-accent text-on-accent shadow-md"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          {TABS.slice(2).map(tabBtn)}
        </div>
      </nav>

      {due && !nagHidden && !guide && (
        <StatementNag
          ym={due}
          onLater={() => setNagHidden(true)}
          onUpload={() => { setNagHidden(true); setTab("exp"); setUploadReq((n) => n + 1); }}
        />
      )}

      {guide && (
        <Guide
          first={guide === "first"}
          onClose={() => {
            localStorage.setItem("oblik_guide_seen", "1");
            setGuide(null);
          }}
        />
      )}

      {editing && (
        <DaySheet
          key={editing}
          initialDate={editing}
          today={today}
          byDate={byDate}
          onClose={() => setEditing(null)}
          conflict={editing ? inbox.conflicts.some((c) => c.date === editing) : false}
          onOpenRequests={() => { setEditing(null); setTab("requests"); }}
          onSaved={(d) => { merge([d]); adminInbox().then((r) => r.ok && setInbox(r.data)); }}
          onDeleted={(date) => { setDays((prev) => prev.filter((d) => d.date !== date)); adminInbox().then((r) => r.ok && setInbox(r.data)); }}
        />
      )}
    </div>
  );
}
