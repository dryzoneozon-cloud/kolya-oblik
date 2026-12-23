import type { AdminEntry, Day } from "./types";

/** Позначка, хто вніс зарплату і борг за день. */
export function originLabel(d: Pick<Day, "by" | "fixedRequest">): string {
  const who = d.by === "admin" ? "внесла адміністратор" : "вніс Коля";
  return d.fixedRequest ? `${who} · виправлено за запитом` : who;
}

/** Дати з розбіжністю: запис адміністратора не збігається з днем. */
export const conflictDates = (conflicts: AdminEntry[]) => new Set(conflicts.map((c) => c.date));
