import type { Day } from "./types";

export const income = (d: Day) => d.salary + d.tips;

export function total(list: Day[]) {
  const t = { salary: 0, tips: 0, cash: 0, debt: 0, expenses: 0, income: 0, worked: 0 };
  for (const d of list) {
    t.salary += d.salary;
    t.tips += d.tips;
    t.cash += d.cash;
    t.debt += d.debt;
    t.expenses += d.expenses;
    t.income += income(d);
    if (income(d) > 0) t.worked++;
  }
  return {
    ...t,
    net: t.income - t.expenses,
    avg: t.worked ? Math.round(t.income / t.worked) : 0,
    avgTips: t.worked ? Math.round(t.tips / t.worked) : 0,
  };
}

export const between = (days: Day[], from: string, to: string) => days.filter((d) => d.date >= from && d.date <= to);
export const ofMonth = (days: Day[], ym: string) => days.filter((d) => d.date.startsWith(ym));
