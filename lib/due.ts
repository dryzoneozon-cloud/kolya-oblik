// Коли просити виписку: з 29-го числа і доти, доки не прийде виписка за цей місяць.
import { MONTHS, shiftMonth } from "./format";

export type LastStatement = { to: string | null; received: string | null }; // YYYY-MM-DD

/** Місяць (YYYY-MM), за який чекаємо виписку, або null, якщо все гаразд. */
export function statementDue(today: string, last: LastStatement): string | null {
  const ym = Number(today.slice(8, 10)) >= 29 ? today.slice(0, 7) : shiftMonth(today.slice(0, 7), -1);
  const since = `${ym}-28`; // виписка, замовлена з 28-го, вважається виписка за місяць
  const got = (last.to && last.to >= since) || (last.received && last.received >= since);
  return got ? null : ym;
}

/** «за грудень», «за січень»: у знахідному відмінку назва місяця не змінюється. */
export const monthGen = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1].toLowerCase();
