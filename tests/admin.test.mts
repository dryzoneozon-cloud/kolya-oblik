import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), "oblik-test-"));
delete process.env.DATABASE_URL;

const { query } = await import("../lib/db");
const days = await import("../lib/days");
const admin = await import("../lib/admin");
const limit = await import("../lib/limit");
const token = await import("../lib/token");
const { originLabel } = await import("../lib/origin");
const auth = await import("../lib/adminauth");

const TODAY = "2026-12-23";
const day = (date: string) => days.getDay(date);
const kolyaSave = async (d: Partial<import("../lib/types").Day> & { date: string }) => {
  const full = days.clean(d);
  const b = await days.getDay(full.date);
  await days.upsertDays([full]);
  await admin.afterKolyaSave(full.date, b && { salary: b.salary, debt: b.debt, money_by: b.by ?? "kolya" }, full);
};

before(async () => {
  // Старий день, внесений до оновлення, — має лишитись «вніс Коля».
  await days.upsertDays([days.clean({ date: "2026-12-01", salary: 3000, tips: 200, cash: 2000, debt: 1000 })]);
});

test("міграція: копія даних перед змінами і стара позначка «вніс Коля»", async () => {
  const backup = await query(`SELECT count(*)::int AS n FROM backup_v6_days`);
  assert.equal(typeof (backup[0] as { n: number }).n, "number");
  const d = await day("2026-12-01");
  assert.equal(d?.by, "kolya");
  assert.equal(originLabel(d!), "вніс Коля");
});

test("токени: сесія адміністратора не відкриває кабінет Колі і навпаки", () => {
  const env = { AUTH_SECRET: "s".repeat(32), APP_PIN: "1234" };
  const kKey = token.roleKey("kolya", env)!, aKey = token.roleKey("admin", env, "hash1")!;
  const a = token.makeToken(aKey, "admin", 3600);
  const k = token.makeToken(kKey, "kolya", 3600);
  assert.ok(token.checkToken(a, aKey, "admin"));
  assert.ok(token.checkToken(k, kKey, "kolya"));
  assert.equal(token.checkToken(a, kKey, "kolya"), false);
  assert.equal(token.checkToken(k, aKey, "admin"), false);
  // Новий пароль (інший хеш) скидає її вхід.
  assert.equal(token.checkToken(a, token.roleKey("admin", env, "hash2"), "admin"), false);
  assert.equal(token.checkToken(token.makeToken(aKey, "admin", 10, Date.now() - 60_000), aKey, "admin"), false);
  // Пароль ще не створено — вхід адміністратора вимкнено.
  assert.equal(token.roleKey("admin", env, null), null);
});

test("токен Колі сумісний зі старим форматом: оновлення не викидає його з застосунку", async () => {
  const { createHmac } = await import("node:crypto");
  const env = { AUTH_SECRET: "secret", APP_PIN: "1234" };
  const exp = String(Date.now() + 100_000);
  const old = `${exp}.${createHmac("sha256", "secret:1234").update(exp).digest("hex")}`;
  assert.ok(token.checkToken(old, token.roleKey("kolya", env), "kolya"));
});

test("пароль адміністратора створює Коля: у базі лише хеш, новий пароль скасовує старий", async () => {
  assert.equal(await auth.getAdminAuth(), null);
  assert.equal(auth.checkAdminPassword(null, "admin", "x"), false);
  const first = await auth.setAdminAuth("Admin");
  assert.equal(first.login, "admin");
  assert.match(first.password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  const row = (await query(`SELECT * FROM admin_auth`))[0] as Record<string, string>;
  assert.ok(!JSON.stringify(row).includes(first.password), "пароль не зберігається відкрито");
  let a = await auth.getAdminAuth();
  assert.ok(auth.checkAdminPassword(a, "ADMIN ", first.password + " "));
  assert.equal(auth.checkAdminPassword(a, "admin", "wrong"), false);
  assert.equal(auth.checkAdminPassword(a, "other", first.password), false);
  const second = await auth.setAdminAuth("admin");
  a = await auth.getAdminAuth();
  assert.equal(auth.checkAdminPassword(a, "admin", first.password), false);
  assert.ok(auth.checkAdminPassword(a, "admin", second.password));
  await assert.rejects(auth.setAdminAuth("я"), /логін/);
  await auth.removeAdminAuth();
  assert.equal(await auth.getAdminAuth(), null);
});

test("обмеження підбору: 5 невдалих з однієї адреси — блок, інша адреса ще може", async () => {
  for (let i = 0; i < 4; i++) await limit.recordFail("admin", "1.1.1.1");
  assert.equal(await limit.isLocked("admin", "1.1.1.1"), false);
  await limit.recordFail("admin", "1.1.1.1");
  assert.equal(await limit.isLocked("admin", "1.1.1.1"), true);
  assert.equal(await limit.isLocked("admin", "2.2.2.2"), false);
  assert.equal(await limit.isLocked("pin", "1.1.1.1"), false, "PIN рахується окремо");
  // Загальний ліміт: 20 з різних адрес закривають вхід усім.
  for (let i = 0; i < 15; i++) await limit.recordFail("admin", `9.9.9.${i}`);
  assert.equal(await limit.isLocked("admin", "3.3.3.3"), true);
  // Старі спроби не рахуються.
  await query(`UPDATE login_fails SET at = now() - interval '11 minutes'`);
  assert.equal(await limit.isLocked("admin", "1.1.1.1"), false);
});

test("форма адміністратора: перевірка введеного", () => {
  assert.throws(() => admin.cleanAdminInput({ date: "2026-12-24", salary: 100, debt: 0 }, TODAY), /ще не настала/);
  assert.throws(() => admin.cleanAdminInput({ date: "2026-09-01", salary: 100, debt: 0 }, TODAY), /двох місяців/);
  assert.throws(() => admin.cleanAdminInput({ date: TODAY, salary: 0, debt: 0 }, TODAY), /зарплату/);
  assert.throws(() => admin.cleanAdminInput({ date: TODAY, salary: 100, debt: 200 }, TODAY), /більший/);
  assert.throws(() => admin.cleanAdminInput({ date: "2026-02-30", salary: 100, debt: 0 }, TODAY), /дата/);
  assert.deepEqual(admin.cleanAdminInput({ date: TODAY, salary: 2000, debt: 500, tips: 999 }, TODAY), { date: TODAY, salary: 2000, debt: 500 });
});

test("запис адміністратора в порожній день: йде в день, позначка «внесла адміністратор», чай не чіпає", async () => {
  const r = await admin.addAdminEntry({ date: "2026-12-20", salary: 2000, debt: 500 }, TODAY);
  assert.equal(r.state, "applied");
  const d = await day("2026-12-20");
  assert.deepEqual([d?.salary, d?.debt, d?.cash, d?.tips, d?.by], [2000, 500, 1500, 0, "admin"]);
  assert.equal(originLabel(d!), "внесла адміністратор");
  assert.equal((await admin.listConflicts()).length, 0);
  // Коля дописує чай, суми не міняє — позначка лишається адміністратора, розбіжності немає.
  await kolyaSave({ ...d!, tips: 300 });
  assert.equal((await day("2026-12-20"))?.by, "admin");
  assert.equal((await day("2026-12-20"))?.tips, 300);
  assert.equal((await admin.listConflicts()).length, 0);
});

test("дві записи за одну дату: розбіжність, Коля лишає правильний", async () => {
  await kolyaSave({ date: "2026-12-21", salary: 1800, cash: 1800 });
  const r = await admin.addAdminEntry({ date: "2026-12-21", salary: 18000, debt: 0 }, TODAY);
  assert.equal(r.state, "pending");
  assert.equal((await day("2026-12-21"))?.salary, 1800, "день Колі не змінився");
  let c = await admin.listConflicts();
  assert.deepEqual(c.map((x) => x.date), ["2026-12-21"]);
  // Лишає свій.
  await admin.resolveConflict("2026-12-21", null);
  assert.equal((await admin.listConflicts()).length, 0);
  assert.equal((await day("2026-12-21"))?.by, "kolya");

  // Ще раз — тепер лишає запис адміністратора.
  await admin.addAdminEntry({ date: "2026-12-21", salary: 1900, debt: 400 }, TODAY);
  c = await admin.listConflicts();
  await admin.resolveConflict("2026-12-21", c[0].id);
  const d = await day("2026-12-21");
  assert.deepEqual([d?.salary, d?.debt, d?.cash, d?.by], [1900, 400, 1500, "admin"]);
  assert.equal((await admin.listConflicts()).length, 0);
  await assert.rejects(admin.resolveConflict("2026-12-21", c[0].id + 999), /вирішено/);
});

test("та сама сума двічі — не розбіжність", async () => {
  await kolyaSave({ date: "2026-12-19", salary: 1000, cash: 800, debt: 200 });
  await admin.addAdminEntry({ date: "2026-12-19", salary: 1000, debt: 200 }, TODAY);
  assert.equal((await admin.listConflicts()).filter((x) => x.date === "2026-12-19").length, 0);
});

test("Коля сам правив суму в записі адміністратора: його правка головна, розбіжності немає", async () => {
  await admin.addAdminEntry({ date: "2026-12-18", salary: 2500, debt: 0 }, TODAY);
  await kolyaSave({ ...(await day("2026-12-18"))!, salary: 2600, cash: 2600 });
  const d = await day("2026-12-18");
  assert.equal(d?.by, "kolya");
  assert.equal((await admin.listConflicts()).filter((x) => x.date === "2026-12-18").length, 0);
});

test("видалення дня закриває записи адміністратора за дату", async () => {
  await admin.addAdminEntry({ date: "2026-12-17", salary: 700, debt: 0 }, TODAY);
  await days.removeDay("2026-12-17");
  await admin.afterKolyaDelete("2026-12-17");
  assert.equal((await admin.listConflicts()).filter((x) => x.date === "2026-12-17").length, 0);
});

test("запит на виправлення: виправити", async () => {
  await admin.addAdminEntry({ date: "2026-12-16", salary: 18000, debt: 0 }, TODAY);
  await admin.addFixRequest({ date: "2026-12-16", text: "зарплата 1 800, а не 18 000" }, TODAY);
  let list = await admin.listFixRequests();
  const r = list.find((x) => x.state === "new")!;
  assert.equal(r.date, "2026-12-16");
  await admin.fixByRequest(r.id, 1800, 300);
  const d = await day("2026-12-16");
  assert.deepEqual([d?.salary, d?.debt, d?.cash, d?.by, d?.fixedRequest], [1800, 300, 1500, "admin", r.id]);
  assert.equal(originLabel(d!), "внесла адміністратор · виправлено за запитом");
  list = await admin.listFixRequests();
  assert.equal(list.find((x) => x.id === r.id)?.state, "fixed");
  await assert.rejects(admin.fixByRequest(r.id, 1, 0), /розглянуто/);
  // Журнал зберігає, що було до виправлення.
  const h = await query(`SELECT before->>'salary' AS b, after->>'salary' AS a FROM day_history WHERE date = '2026-12-16' AND source = 'request'`);
  assert.deepEqual(h[0], { b: "18000", a: "1800" });
});

test("запит на виправлення: відхилити і перевірки", async () => {
  await admin.addFixRequest({ date: "2026-12-20", text: "перевірте борг" }, TODAY);
  const r = (await admin.listFixRequests()).find((x) => x.state === "new")!;
  await admin.rejectRequest(r.id);
  assert.equal((await admin.listFixRequests()).find((x) => x.id === r.id)?.state, "rejected");
  assert.equal((await day("2026-12-20"))?.salary, 2000, "відхилення нічого не змінює");
  await assert.rejects(admin.rejectRequest(r.id), /розглянуто/);
  await assert.rejects(admin.addFixRequest({ date: "2026-12-20", text: "" }, TODAY), /текст/);
  await assert.rejects(admin.addFixRequest({ date: "2027-01-05", text: "майбутнє" }, TODAY), /ще не настала/);
  await assert.rejects(admin.fixByRequest(99999, 1, 0), /розглянуто/);
});

test("нові запити першими", async () => {
  await admin.addFixRequest({ date: "2026-12-19", text: "перший" }, TODAY);
  const list = await admin.listFixRequests();
  assert.equal(list[0].state, "new");
  assert.equal(list[0].text, "перший");
});
