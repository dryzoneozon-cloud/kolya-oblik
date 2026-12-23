import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** Кожна серверна дія Колі проходить через guarded (сесія Колі), дії адміністратора — через asAdmin. */
test("кожна дія Колі перевіряє сесію Колі", () => {
  const src = read("app/actions.ts");
  const fns = [...src.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)/g)];
  assert.ok(fns.length > 10);
  for (const [, name, first] of fns) {
    if (name === "login" || name === "logout") continue;
    assert.match(first, /return guarded\(/, `${name} має починатися з guarded()`);
  }
});

test("дії адміністратора: лише вхід, вихід, запис дня і запит", () => {
  const src = read("app/admin/actions.ts");
  const names = [...src.matchAll(/export async function (\w+)/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ["adminAskFix", "adminLogin", "adminLogout", "adminSaveDay"]);
  for (const n of ["adminAskFix", "adminSaveDay"]) assert.match(src, new RegExp(`function ${n}\\([^\\n]*\\n\\s*return asAdmin\\(`));
  assert.match(src, /if \(!\(await isAdmin\(\)\)\)/);
  // Чай адміністратор не вносить: форма передає лише дату, зарплату і борг.
  assert.doesNotMatch(read("app/admin/AdminForm.tsx"), /tips|чай/i);
});

test("сторінка адміністратора не отримує даних з бази", () => {
  const page = read("app/admin/page.tsx");
  assert.doesNotMatch(page, /listDays|listOps|query\(|lib\/days|lib\/cardops|lib\/admin/);
  assert.match(page, /isAdmin\(\)/);
});

test("головна сторінка пускає лише Колю (PIN)", () => {
  assert.match(read("app/page.tsx"), /if \(!\(await isAuthed\(\)\)\) redirect\("\/login"\)/);
});

test("інтерфейс адміністратора українською", () => {
  for (const f of readdirSync(join(root, "app/admin"), { recursive: true }) as string[]) {
    if (!f.endsWith(".tsx")) continue;
    const s = read(join("app/admin", f));
    assert.doesNotMatch(s, /[ыэъё]/i, `${f}: російські літери`);
  }
});

/** Звернення №1: на iPhone поле дати впиралось у правий край і було не скруглене. */
test("кожне поле дати має виправлення для iPhone", () => {
  const files = ["components/DaySheet.tsx", "app/admin/AdminForm.tsx"];
  let count = 0;
  for (const f of files) {
    const src = read(f);
    for (const m of [...src.matchAll(/<input[\s\S]*?\/>/g)].filter((x) => x[0].includes(`type="date"`))) {
      count++;
      const resolved = m[0].includes("className={dateInput}") ? src.match(/const dateInput = `([^`]*)`/)?.[1] ?? "" : m[0];
      assert.match(resolved, /appearance-none/, `${f}: поле дати без appearance-none`);
      assert.match(resolved, /webkit-date-and-time-value/, `${f}: поле дати без вирівнювання`);
    }
  }
  assert.equal(count, 3);
});
