"use client";

import { useEffect, useMemo, useState } from "react";
import type { Day, Op } from "@/lib/types";
import { localToday } from "@/lib/format";
import Home from "./Home";
import Calendar from "./Calendar";
import Stats from "./Stats";
import More from "./More";
import Expenses from "./Expenses";
import DaySheet from "./DaySheet";
import Guide from "./Guide";

type Tab = "home" | "cal" | "stats" | "exp" | "more";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Головна", icon: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { id: "cal", label: "Календар", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { id: "stats", label: "Статистика", icon: "M5 20V11M12 20V4M19 20v-6" },
  { id: "exp", label: "Витрати", icon: "M3 7h18v12H3zM3 11h18M7 15h4" },
  { id: "more", label: "Ще", icon: "M5 12h.01M12 12h.01M19 12h.01" },
];

export default function App({ initialDays, initialOps, serverToday }: { initialDays: Day[]; initialOps: Op[]; serverToday: string }) {
  const [days, setDays] = useState(initialDays);
  const [ops, setOps] = useState(initialOps);
  const [today, setToday] = useState(serverToday);
  const [tab, setTab] = useState<Tab>("home");
  const [editing, setEditing] = useState<string | null>(null);
  const [guide, setGuide] = useState<"first" | "help" | null>(null);

  useEffect(() => {
    const sync = () => document.visibilityState === "visible" && setToday(localToday());
    sync();
    if (!localStorage.getItem("oblik_guide_seen")) setGuide("first");
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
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
      className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] ${tab === t.id ? "font-semibold text-accent" : "text-muted"}`}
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
        {tab === "home" && <Home days={days} ops={ops} today={today} byDate={byDate} onEdit={setEditing} onExpenses={() => setTab("exp")} />}
        {tab === "cal" && <Calendar days={days} ops={ops} today={today} byDate={byDate} onEdit={setEditing} />}
        {tab === "stats" && <Stats days={days} ops={ops} today={today} />}
        {tab === "exp" && <Expenses days={days} ops={ops} today={today} onOps={setOps} />}
        {tab === "more" && <More days={days} onImported={merge} onGuide={() => setGuide("help")} />}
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
          onSaved={(d) => merge([d])}
          onDeleted={(date) => setDays((prev) => prev.filter((d) => d.date !== date))}
        />
      )}
    </div>
  );
}
