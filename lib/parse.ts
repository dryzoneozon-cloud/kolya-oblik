// Розбір продиктованої фрази: «зарплата 10 000, чай пʼятсот, на руки шість тисяч».
// Розуміє українську й російську, цифри та числа словами.

export type Parsed = Partial<Record<"salary" | "tips" | "cash" | "debt" | "expenses", number>>;

const KEYS: [keyof Parsed, RegExp][] = [
  ["debt", /^(борг|борж|долг)/],
  ["tips", /^(чай|чаю|чаев|чайов)/],
  ["expenses", /^(витрат|расход|потрат|трат)/],
  ["cash", /^(рук|готівк|налич|нал$|видал|выдал|дали$|отрима|получил)/],
  ["salary", /^(зарплат|зароб|заработ|зп$|оклад)/],
];

const WORDS: [RegExp, number][] = [
  [/^(девятсот)/, 900], [/^(вісімсот|восемсот)/, 800], [/^(сімсот|семсот)/, 700], [/^(шістсот|шестсот)/, 600],
  [/^(пятсот)/, 500], [/^(чотириста|четыреста)/, 400], [/^(триста)/, 300], [/^(двісті|двісти|двести)/, 200], [/^(сто)$/, 100],
  [/^(девяност)/, 90], [/^(вісімдесят|восемдесят)/, 80], [/^(сімдесят|семдесят)/, 70], [/^(шістдесят|шестдесят)/, 60],
  [/^(пятдесят)/, 50], [/^(сорок)/, 40], [/^(тридц)/, 30], [/^(двадц)/, 20],
  [/^(девятнадц)/, 19], [/^(вісімнадц|восемнадц)/, 18], [/^(сімнадц|семнадц)/, 17], [/^(шістнадц|шестнадц)/, 16],
  [/^(пятнадц)/, 15], [/^(чотирнадц|четырнадц)/, 14], [/^(тринадц)/, 13], [/^(дванадц|двенадц)/, 12], [/^(одинадц|одиннадц)/, 11],
  [/^(десят)$/, 10], [/^(девят)$/, 9], [/^(вісім|восем)$/, 8], [/^(сім|сем)$/, 7], [/^(шіст|шест)$/, 6], [/^(пят)$/, 5],
  [/^(чотири|четыре)$/, 4], [/^(три)$/, 3], [/^(два|дві|две)$/, 2], [/^(один|одна|одну)$/, 1],
];
const THOUSAND = /^(тисяч|тис$|тыс|тищ|тыщ|к$|k$)/;

const wordNum = (t: string) => WORDS.find(([re]) => re.test(t))?.[1];

export function parseSpeech(text: string): Parsed {
  const tokens = text
    .toLowerCase()
    .replace(/[’'ʼ`]/g, "")
    .replace(/ь/g, "")
    .replace(/(\d)[.,  ](?=\d{3}(\D|$))/g, "$1")
    .replace(/(\d)(к|k|тис|тыс)/g, "$1 $2")
    .split(/[^0-9a-zа-яіїєґ]+/)
    .filter(Boolean);

  const nums: { at: number; end: number; value: number; used?: boolean }[] = [];
  const keys: { at: number; key: keyof Parsed }[] = [];
  let start = -1, total = 0, group = 0;
  const flush = (i: number) => {
    if (start >= 0) nums.push({ at: start, end: i - 1, value: total + group });
    start = -1; total = 0; group = 0;
  };
  tokens.forEach((t, i) => {
    const w = /^\d+$/.test(t) ? null : wordNum(t);
    if (/^\d+$/.test(t)) {
      flush(i);
      start = i; group = Number(t);
    } else if (w !== undefined && w !== null) {
      if (start < 0) start = i;
      group += w;
    } else if (THOUSAND.test(t)) {
      if (start < 0) start = i;
      total += (group || 1) * 1000; group = 0;
    } else {
      flush(i);
      const k = KEYS.find(([, re]) => re.test(t));
      if (k) keys.push({ at: i, key: k[0] });
    }
  });
  flush(tokens.length);

  const out: Parsed = {};
  const free = (from: number, to: number) => !keys.some((k) => k.at > from && k.at < to);
  const after = () => {
    for (const k of keys) {
      if (out[k.key] !== undefined) continue;
      const n = nums.find((n) => !n.used && n.at > k.at && n.at - k.at <= 4 && free(k.at, n.at));
      if (n) { n.used = true; out[k.key] = n.value; }
    }
  };
  const before = () => {
    for (const k of keys) {
      if (out[k.key] !== undefined) continue;
      const n = [...nums].reverse().find((n) => !n.used && n.end < k.at && k.at - n.end <= 3 && free(n.end, k.at));
      if (n) { n.used = true; out[k.key] = n.value; }
    }
  };
  // Якщо фраза починається з числа («8 тисяч зарплата»), число стоїть перед словом.
  if (nums.length && keys.length && nums[0].at < keys[0].at) { before(); after(); } else { after(); before(); }
  const rest = nums.filter((n) => !n.used);
  if (out.salary === undefined && rest.length === 1 && Object.keys(out).length === 0) out.salary = rest[0].value;
  return out;
}
