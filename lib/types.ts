export type Day = {
  date: string; // YYYY-MM-DD
  salary: number;
  tips: number;
  cash: number;
  debt: number;
  expenses: number;
  note: string;
  /** Хто вніс зарплату і борг. Необовʼязкове: старі файли імпорту його не мають. */
  by?: "kolya" | "admin";
  /** Номер запиту, за яким суму виправлено. */
  fixedRequest?: number | null;
};

/** Запис адміністратора (дата, зарплата, борг). */
export type AdminEntry = { id: number; createdAt: string; date: string; salary: number; debt: number; state: "applied" | "pending" | "dismissed" };

/** Запит адміністратора на виправлення. */
export type FixRequest = { id: number; createdAt: string; date: string; text: string; state: "new" | "fixed" | "rejected"; resolvedAt: string | null };

export type Report = {
  id: number;
  createdAt: string; // ISO
  text: string;
  screen: string;
  device: string;
  image: string; // data URL або порожньо
  done: boolean;
};

type Money = Partial<Record<"salary" | "tips" | "cash" | "debt" | "expenses", number>>;

/** Одна зміна запису: що було до і що стало після. */
export type HistoryItem = {
  id: number;
  createdAt: string;
  date: string;
  action: "create" | "update" | "delete" | "import";
  before: (Money & { note?: string }) | null;
  after: (Money & { note?: string }) | null;
  source: "manual" | "voice" | "import";
  voiceId: number | null;
  transcript: string | null;
  heard: Money | null;
};

/** Голосовий ввід, після якого запис не зберегли (або розпізнавання не вдалося). */
export type VoiceItem = { id: number; createdAt: string; mode: string; transcript: string; heard: Money | null; error: string };

/** Списання з картки. status: expense — рахуємо, excluded — не рахуємо (перекази собі), question — чекає відповіді. */
export type Op = {
  id: string;
  ts: string;
  date: string;
  category: string;
  myCategory: string | null;
  description: string;
  amount: number;
  status: "expense" | "excluded" | "question";
  asked: boolean; // операція була в питаннях по виписці
  answerNote: string | null; // пояснення: що це за операція
  decidedAt: string | null; // коли відповіли
};

export type StatementLog = { id: number; createdAt: string; filename: string; source: string; from: string | null; to: string | null; total: number; added: number; questions: number };
