import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { timingSafeEqual } from "node:crypto";
webcrypto.subtle.timingSafeEqual = timingSafeEqual;
registerHooks({
  resolve(s, c, next) {
    return next(
      ["./auth", "./raceInfo", "./drawRules"].includes(s) ? s + ".ts" : s,
      c,
    );
  },
});
const { report, round, refresh, telegram, tick } =
  await import("./giveaway.ts");
const db = new DatabaseSync(":memory:");
for (const file of [
  "0007_draw_settings",
  "0009_queue",
  "0010_draw_alerts",
  "0011_draw_organizers",
  "0012_winner_report",
])
  db.exec(readFileSync("migrations/" + file + ".sql", "utf8"));
const DB = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    return {
      bind(...args) {
        this.args = args;
        return this;
      },
      run() {
        return stmt.run(...(this.args ?? []));
      },
      first(k) {
        const v = stmt.get(...(this.args ?? []));
        return k ? v?.[k] : v;
      },
      all() {
        return { results: stmt.all(...(this.args ?? [])) };
      },
    };
  },
  batch(items) {
    items.forEach((i) => i.run());
  },
};
let now = Date.parse("2026-12-30T12:00:00+05:00");
Date.now = () => now;
const env = { DB, TELEGRAM_WEBHOOK_SECRET: "local" };
const send = async (id, text, timestamp = now, username = "rider" + id) =>
  (
    await telegram(
      new Request("https://test", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": "local" },
        body: JSON.stringify({
          message: {
            from: { id, username },
            chat: { type: "private", id },
            text,
            date: Math.floor(timestamp / 1000),
          },
        }),
      }),
      env,
    )
  ).json();
const list = async () => report(DB, await round(DB, "main"));
await send(1, "/join");
assert.equal(db.prepare("select count(*) n from tickets").get().n, 0);
const live = { ...env, TELEGRAM_BOT_TOKEN: "mock" };
const sent = [];
global.fetch = async (_, opts) => {
  sent.push(JSON.parse(opts.body));
  return { ok: true };
};
assert.match((await send(55, "/start")).text, /включены/);
await send(55, "/start");
await send(56, "/start notify");
await send(56, "/stop");
await tick(live);
assert.equal(sent.length, 0);
// Simulate a deployed, already published round with the old closing date.
db.exec("update giveaways set published=1, ends=" + Date.parse("2027-01-01T00:00:00+05:00"));
const oldRound = db.prepare("SELECT * FROM giveaways WHERE code='main'").get();
const start = (await round(DB, "main")).starts;
assert.equal(start, oldRound.starts);
assert.equal((await round(DB, "main")).revision, oldRound.revision + 1);
const openNow = now;
now = start - 1000;
await tick(live);
await tick(live);
assert.equal(sent.length, 0);
assert.equal((await list()).starts, undefined);
assert.equal((await report(DB, await round(DB, "main"), true)).starts, start);
const notice = await send(55, "Мой статус");
assert.match(notice.text, /Время старта будет объявлено в боте/);
assert.match(notice.text, /анонс всем.*\/start/);
assert.doesNotMatch(notice.text, /30 декабря/);
assert.match(notice.text, /Участвовать/);
const women = "Участвовать · Женская категория";
assert.equal(start, Date.parse("2026-12-30T00:00:00+05:00"));
assert.equal(
  (await round(DB, "main")).ends,
  Date.parse("2027-01-01T12:00:00+05:00"),
);
db.exec("INSERT INTO draw_organizers(username) VALUES ('staff_a'),('staff_b')");
assert.match((await send(97, "/start", now, "STAFF_A")).text, /включены/);
await send(97, "/stop", now, "STAFF_A");
await send(21, women);
now = start;
await tick(live);
await tick(live);
assert.equal(sent.length, 1);
assert.equal(sent[0].chat_id, 55);
assert.match(sent[0].text, /Розыгрыш начался!$/);
assert.doesNotMatch(sent[0].text, /Уведомления|лот|Подписка/);
assert.equal((await list()).starts, start);
assert.match((await send(97, women, now, "STAFF_A")).text, /организаторов/);
assert.match((await send(97, women, now, "renamed")).text, /организаторов/);
assert.match((await send(98, women, now, "Staff_B")).text, /организаторов/);
assert.match((await send(98, women, now, "")).text, /организаторов/);
now = openNow;
await send(21, women, start - 1000);
assert.equal(sent[0].reply_markup.keyboard[0][0], women);
for (const cmd of [
  "Участвую",
  "Участвовать",
  "/join",
  "Участвовать · Мужская категория",
])
  assert.match((await send(21, cmd)).text, /Женская категория/);
await send(21, "/start join");
await send(1, "/start");
assert.equal(db.prepare("select count(*) n from tickets").get().n, 0);
assert.match((await send(1, women)).text, /Заявка принята/);
for (let i = 1; i <= 13; i++) await send(i, women);
await send(3, women);
assert.equal((await list()).rows, undefined);
const noon = Date.parse("2027-01-01T12:00:00+05:00");
db.exec(
  "INSERT INTO draw_organizers(username) VALUES('owner'); INSERT INTO winner_report(code,recipient,due,candidate) VALUES('main','owner'," +
    noon +
    ",91)",
);
global.fetch = async (url, opts) => {
  if (url.endsWith("/getChat"))
    return {
      ok: true,
      json: async () => ({
        result: { id: 91, username: "Owner", type: "private" },
      }),
    };
  sent.push(JSON.parse(opts.body));
  return { ok: true };
};
assert.match((await send(77, "/winners")).text, /только получателю/);
now = Date.parse("2027-01-01T00:00:00+05:00");
sent.length = 0;
await tick(live);
assert.equal(sent.length, 0);
assert.equal(db.prepare("SELECT due FROM winner_report").get().due,
  Date.parse("2027-01-01T14:00:00+05:00"));
assert.equal((await list()).phase, "open");
assert.equal((await list()).rows, undefined);
assert.equal(db.prepare("select count(*) n from tickets").get().n, 13);
now = Date.parse("2027-01-01T12:00:00+05:00");
await tick(live);
assert.equal(sent.length, 15);
assert.equal(sent.filter(m => m.chat_id === 91).length, 0);
assert.equal(
  sent.filter((m) => m.text.includes("Ты выиграла бесплатный лот")).length,
  3,
);
assert.equal(
  sent.filter((m) => m.text.includes("Ты получила скидку 50%")).length,
  3,
);
assert.ok(
  sent.every(
    (m) => !m.text.includes("№") && JSON.stringify(m).includes("/draw/results"),
  ),
);
assert.equal(sent.filter((m) => m.text.includes("Ты в резерве")).length, 7);
await tick(live);
assert.equal(sent.length, 15);
let rows = (await list()).rows;
assert.equal(rows.length, 13);
assert.deepEqual(
  [2, 3, 5, 6].map((i) => rows[i].prize),
  ["Бесплатно", "−50%", "−50%", "Резерв"],
);
assert.equal(rows[0].uid, undefined);
assert.equal(rows[0].username, "rider1");
assert.equal(rows.filter((t) => t.deadline).length, 6);
await send(4, "/confirm");
const refusal = await send(3, "Отказаться");
assert.match(refusal.text, /Ты отказалась от участия/);
assert.equal(
  refusal.reply_markup.inline_keyboard[0][0].url,
  "https://fixiecrit.fawk3sss.workers.dev/draw/results",
);
assert.deepEqual(await send(3, "Мой статус"), refusal);
await refresh(env, "main");
rows = (await list()).rows;
assert.equal(rows[3].state, "yes");
assert.equal(rows[3].prize, "Бесплатно");
assert.equal(rows[6].prize, "−50%");
now += 900001;
await tick(env);
rows = (await list()).rows;
assert.equal(rows[0].state, "expired");
assert.equal(rows[7].deadline, now + 900000);
const key = "a".repeat(32);
db.prepare(
  "INSERT INTO giveaways(code,starts,ends,published,expires) VALUES(?,?,?,1,?)",
).run(key, now - 1000, now + 10000, now + 20000);
await send(24, "/start t" + key);
await send(25, "/start t" + key);
assert.equal(
  db.prepare("select count(*) n from tickets where code=?").get(key).n,
  1,
);
assert.match((await send(24, "Завершить тест")).text, /бесплатный лот/);
assert.match((await send(24, "Я приду")).text, /подтверждено/);
await send(24, "/delete");
assert.equal(
  db.prepare("select count(*) n from tickets where code=?").get(key).n,
  0,
);
assert.equal((await list()).rows.length, 13);
assert.equal(sent.filter((x) => x.chat_id === 1).length, 1);
assert.ok(
  sent.some((x) => x.chat_id === 55 && x.text.includes("Результаты уже")),
);

assert.match((await send(91, "/winners")).text, /Скидка 50%/);
db.exec(
  "UPDATE tickets SET state='waiting',deadline=NULL,notified='Резерв' WHERE code='main'; UPDATE tickets SET state='no' WHERE uid=1; UPDATE tickets SET state='yes' WHERE uid BETWEEN 2 AND 6",
);
await refresh(env, "main");
await tick(live);
const finalized = () =>
  sent.filter((m) => m.text.includes("Все победительницы"));
assert.equal(finalized().length, 0);
env.TELEGRAM_BOT_TOKEN = "mock";
await send(7, "Я приду");
assert.equal(finalized().length, 6);
assert.ok(
  finalized().every(
    (m) =>
      m.chat_id >= 8 &&
      m.reply_markup.inline_keyboard[0][0].url.endsWith("/results"),
  ),
);
await send(7, "Я приду");
await tick(live);
assert.equal(finalized().length, 6);
assert.match((await send(8, "Мой статус")).text, /Все победительницы/);
// At 13:45 a complete last 15-minute window is still possible.
const finalAt = Date.parse("2027-01-01T14:00:00+05:00");
now = finalAt - 900000;
db.exec("UPDATE tickets SET state='waiting', deadline=NULL, notified=NULL WHERE uid=7 AND code='main'");
await refresh(env, "main");
assert.equal(db.prepare("SELECT deadline FROM tickets WHERE uid=7 AND code='main'").get().deadline, finalAt);
now++;
// After 13:45 no replacement gets a shorter confirmation window.
await send(7, "/decline");
await tick(live);
assert.equal(db.prepare("SELECT deadline FROM tickets WHERE uid=8 AND code='main'").get().deadline, null);
assert.equal(sent.filter((m) => m.chat_id === 91).length, 0);
now = finalAt - 1;
await tick(live);
assert.equal(sent.filter((m) => m.chat_id === 91).length, 0);
now = finalAt;
await tick(live);
await tick(live);
const reports = sent.filter((m) => m.chat_id === 91);
assert.equal(reports.length, 1);
assert.match(reports[0].text, /@rider4/);
assert.doesNotMatch(reports[0].text, /@rider7\b|Ещё не подтвердили/);
assert.match(reports[0].text, /14:00/);
assert.equal((await list()).rows.find(t => t.username === "rider8").state, "reserve_closed");
await send(8, "/confirm");
assert.equal(db.prepare("SELECT state FROM tickets WHERE uid=8 AND code='main'").get().state, "waiting");
console.log("Queue OK");
