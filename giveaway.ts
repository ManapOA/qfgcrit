import { equalSecret } from "./auth";
import { raceStart } from "./raceInfo";
type Env = {
  DB: D1Database;
  TELEGRAM_WEBHOOK_SECRET?: string;
  TELEGRAM_BOT_TOKEN?: string;
};
type Round = {
  code: string;
  starts: number;
  ends: number;
  published: number;
  revision: number;
  stream: string;
  expires: number | null;
};
type Ticket = {
  code: string;
  id: number;
  uid: number;
  username: string;
  joined: number;
  state: string;
  place: number;
  active: number;
  deadline: number | null;
  answered: number | null;
  notified: string | null;
};
const minutes = 15 * 60000;
const site = "https://fixiecrit.fawk3sss.workers.dev/draw";
export const round = (db: D1Database, code: string) =>
  db
    .prepare(
      "SELECT * FROM giveaways WHERE code=? AND (expires IS NULL OR expires>?)",
    )
    .bind(code, Date.now())
    .first<Round>();
function phase(r: Round) {
  return !r.published
    ? "draft"
    : Date.now() < r.starts
      ? "scheduled"
      : Date.now() < r.ends
        ? "open"
        : "closed";
}
const prize = (t: Ticket) =>
  t.state === "no" || t.state === "expired"
    ? "—"
    : t.active <= 5
      ? "Бесплатно"
      : t.active <= 10
        ? "−50%"
        : "Резерв";
export async function report(db: D1Database, r: Round, admin = false) {
  const status = phase(r);
  const info = {
    phase: status,
    starts: r.starts,
    ends: r.ends,
    stream: admin || r.published ? r.stream : "",
    test: !!r.expires,
  };
  if (!admin && status !== "closed") return info;
  const { results } = await db
    .prepare("SELECT * FROM queue_order WHERE code=? ORDER BY id")
    .bind(r.code)
    .all<Ticket>();
  return {
    ...info,
    revision: admin ? r.revision : undefined,
    rows: results.map((t) => ({
      place: t.place,
      joined: t.joined,
      username: t.username,
      state: t.state,
      prize: status === "closed" ? prize(t) : "—",
      deadline: t.deadline,
      answered: t.answered,
      uid: admin ? t.uid : undefined,
    })),
  };
}
export async function save(db: D1Database, b: Round | null) {
  if (
    !b ||
    ![0, 1].includes(b.published) ||
    ![b.starts, b.ends, b.revision].every(Number.isSafeInteger) ||
    b.starts <= 0 ||
    b.starts >= b.ends ||
    b.ends > raceStart - minutes ||
    typeof b.stream !== "string" ||
    b.stream.length > 1500 ||
    (b.stream &&
      (!URL.canParse(b.stream) || new URL(b.stream).protocol !== "https:"))
  )
    return false;
  const res = await db
    .prepare(
      `UPDATE giveaways SET starts=?, ends=?, published=?, stream=?, revision=revision+1
 WHERE code='main' AND revision=? AND ((published=0 OR starts>?) OR (starts=? AND ends=? AND published=?))`,
    )
    .bind(
      b.starts,
      b.ends,
      b.published,
      b.stream,
      b.revision,
      Date.now(),
      b.starts,
      b.ends,
      b.published,
    )
    .run();
  return !!res.meta.changes;
}
const keyboard = (test: boolean, canConfirm: boolean, open: boolean) => ({
  keyboard: [
    ...(canConfirm ? [["Я приду", "Отказаться"]] : []),
    ...(open && !test ? [["Участвовать"]] : []),
    ["Мой статус"],
    ...(test ? [...(open ? [["Завершить тест"]] : []), ["Удалить тест"]] : []),
  ],
  resize_keyboard: true,
});
const resultsButton = (url: string) => ({
  inline_keyboard: [[{ text: "Посмотреть результаты", url }]],
});
const format = {
  parse_mode: "HTML",
  link_preview_options: { is_disabled: true },
};
function result(t: Ticket, test: boolean) {
  const pending = t.state === "waiting" && t.active <= 10;
  const url = site + "/results" + (test ? "#" + t.code : "");
  const heading = "<b>FIXIECRIT 2027</b>" + (test ? " · Тест" : "") + "\n\n";
  if (t.state === "no")
    return {
      ...format,
      text:
        heading +
        "❌ Ты отказался от участия.\n\n" +
        (test
          ? "Тестовое место освобождено. Удалить тест — /delete."
          : "Если в очереди есть участники, место перейдёт следующему."),
      reply_markup: resultsButton(url),
    };
  const answer =
    t.state === "yes"
      ? "✅ Участие подтверждено."
      : t.state === "expired"
        ? "Время подтверждения истекло."
        : pending
          ? t.deadline
            ? "Подтверди участие до " +
              new Date(t.deadline + 18000000).toISOString().slice(11, 19) +
              " по Астане."
            : "Ожидай приглашения в течение минуты."
          : "Если место освободится, бот напишет тебе.";
  const controls = test || pending;
  return {
    ...format,
    text:
      heading +
      "Заявка №" +
      t.place +
      (t.state === "expired" ? "" : " · <b>" + prize(t) + "</b>") +
      "\n\n" +
      answer +
      (controls ? '\n\n<a href="' + url + '">Посмотреть результаты</a>' : ""),
    reply_markup: controls
      ? keyboard(test, pending && !!t.deadline, false)
      : resultsButton(url),
  };
}
export async function refresh(env: Env, code: string, notify = true) {
  const db = env.DB,
    r = await round(db, code);
  if (!r || phase(r) !== "closed") return;
  const now = Date.now(),
    cutoff = r.expires ?? raceStart;
  await db.batch([
    db
      .prepare(
        "UPDATE tickets SET state='expired',answered=deadline WHERE code=? AND state='waiting' AND deadline<=?",
      )
      .bind(code, now),
    db
      .prepare(
        `UPDATE tickets SET deadline=? WHERE code=? AND deadline IS NULL AND state='waiting' AND ? < ? AND id IN (SELECT id FROM queue_order WHERE code=? AND active<=10)`,
      )
      .bind(Math.min(now + minutes, cutoff), code, now, cutoff, code),
  ]);
  if (!notify || !env.TELEGRAM_BOT_TOKEN || now >= cutoff) return;
  const { results } = await db
    .prepare(
      "SELECT * FROM queue_order WHERE code=? AND state IN ('waiting','yes') AND deadline IS NOT NULL ORDER BY id LIMIT 10",
    )
    .bind(code)
    .all<Ticket>();
  for (const t of results) {
    const label = prize(t);
    if (t.notified === label) continue;
    const body = result(t, !!r.expires);
    const sent = await fetch(
      "https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, chat_id: t.uid }),
      },
    ).catch(() => null);
    if (sent?.ok || sent?.status === 403)
      await db
        .prepare("UPDATE tickets SET notified=? WHERE id=?")
        .bind(label, t.id)
        .run();
  }
}
export async function tick(env: Env) {
  await env.DB.prepare("DELETE FROM giveaways WHERE expires<=?")
    .bind(Date.now())
    .run();
  await refresh(env, "main");
}
type Update = {
  message?: {
    chat: { type: string; id: number };
    from: { id: number; username?: string };
    text?: string;
    date: number;
  };
};
export async function telegram(request: Request, env: Env) {
  const header = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (
    !header ||
    !env.TELEGRAM_WEBHOOK_SECRET ||
    !(await equalSecret(header, env.TELEGRAM_WEBHOOK_SECRET))
  )
    return new Response(null, { status: 403 });
  const m = (await request.json<Update>())?.message;
  if (!m?.text || m.chat.type !== "private" || m.from?.id !== m.chat.id)
    return new Response(null, { status: 204 });
  const db = env.DB,
    uid = m.from.id,
    cmd = m.text.trim(),
    now = Date.now();
  const reply = (
    text: string,
    reply_markup:
      ReturnType<typeof keyboard> | ReturnType<typeof resultsButton> = keyboard(
      false,
      false,
      false,
    ),
  ) =>
    Response.json({
      method: "sendMessage",
      chat_id: uid,
      text,
      reply_markup,
      ...format,
    });
  const key = cmd.match(/^\/start t([a-f0-9]{32})$/)?.[1];
  const existing = await db
    .prepare(
      "SELECT code FROM tickets JOIN giveaways USING(code) WHERE uid=? AND expires>?",
    )
    .bind(uid, now)
    .first<string>("code");
  const code = key || existing || "main",
    test = code !== "main";
  const r = await round(db, code);
  if (!r || (test && existing && key && key !== existing))
    return reply("Тест недоступен.");
  if (
    test &&
    existing === code &&
    (cmd === "Удалить тест" || cmd === "/delete")
  ) {
    await db
      .prepare(
        "DELETE FROM giveaways WHERE code=? AND expires IS NOT NULL AND EXISTS(SELECT 1 FROM tickets WHERE code=? AND uid=?)",
      )
      .bind(code, code, uid)
      .run();
    return reply("Тестовая заявка удалена. Тест закрыт.");
  }
  if (test && existing === code && cmd === "Завершить тест") {
    await db
      .prepare(
        "UPDATE giveaways SET ends=? WHERE code=? AND ends>? AND expires IS NOT NULL",
      )
      .bind(now, code, now)
      .run();
    r.ends = now;
  }
  const status = phase(r);
  if (status === "draft" || status === "scheduled")
    return reply(
      '<b>FIXIECRIT 2027</b>\n\nПриём заявок ещё не открыт.\n\n<a href="' +
        site +
        '">Страница розыгрыша</a>',
    );
  const join = !!key || cmd === "Участвовать" || cmd === "/join";
  if (join && status === "open" && m.date * 1000 >= r.starts) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO tickets(code,uid,username,joined)
 SELECT code,?,?,? FROM giveaways WHERE code=? AND published=1 AND starts<=? AND ends>?
 AND (expires IS NULL OR (expires>? AND NOT EXISTS(SELECT 1 FROM tickets WHERE code=?)))`,
      )
      .bind(
        uid,
        m.from.username || "Без логина",
        now,
        code,
        now,
        now,
        now,
        code,
      )
      .run();
  }
  if (status === "closed") {
    if (test) await refresh(env, code, false);
    if (["Я приду", "Отказаться", "/confirm", "/decline"].includes(cmd)) {
      await db
        .prepare(
          "UPDATE tickets SET state=?,answered=? WHERE uid=? AND code=? AND state='waiting' AND deadline>?",
        )
        .bind(
          ["Я приду", "/confirm"].includes(cmd) ? "yes" : "no",
          now,
          uid,
          code,
          now,
        )
        .run();
      if (test) await refresh(env, code, false);
    }
  }
  const t = await db
    .prepare("SELECT * FROM queue_order WHERE code=? AND uid=?")
    .bind(code, uid)
    .first<Ticket>();
  if (!t && test) return reply("Тестовая ссылка недоступна.");
  if (status === "open")
    return reply(
      "<b>FIXIECRIT 2027</b>" +
        (test ? " · Тест" : "") +
        "\n\n" +
        (t
          ? "✅ Заявка принята.\n\nВремя по Астане — " +
            new Date(t.joined + 18000000).toISOString().slice(11, 23) +
            (test
              ? "\nНажми «Завершить тест», чтобы увидеть результат."
              : "\nРезультаты придут после закрытия приёма.")
          : "Приём открыт. Нажми «Участвовать»."),
      keyboard(test, false, !t || test),
    );
  if (!t)
    return reply(
      "<b>FIXIECRIT 2027</b>\n\nПриём завершён.",
      resultsButton(site + "/results"),
    );
  const out = result(t, test);
  return reply(out.text, out.reply_markup);
}
