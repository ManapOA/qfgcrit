import {
  startNotice,
  freeSlots,
  prizeSlots,
  category,
  joinLabel,
  prizeSummary,
  resultsAt,
  confirmationEndsAt,
} from "./drawRules";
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
const oldResultsAt = Date.parse("2027-01-01T00:00:00+05:00");

// Production already has a scheduled round in D1. Move only its old closing
// time, before that closing time can be reached. Never reset tickets or start.
export async function round(db: D1Database, code: string) {
  const read = () =>
    db.prepare(
      "SELECT * FROM giveaways WHERE code=? AND (expires IS NULL OR expires>?)",
    ).bind(code, Date.now()).first<Round>();
  const r = await read();
  if (code === "main" && r?.ends === oldResultsAt && Date.now() < oldResultsAt) {
    await db.prepare(
      "UPDATE giveaways SET ends=?,revision=revision+1 WHERE code='main' AND ends=? AND ?<?",
    ).bind(resultsAt, oldResultsAt, Date.now(), oldResultsAt).run();
    return read();
  }
  return r;
}
const fixedSchedule = (r: Round) => r.code === "main" && r.ends === resultsAt;
const cutoffFor = (r: Round) =>
  fixedSchedule(r) ? confirmationEndsAt : r.expires ?? raceStart;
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
    : t.active <= freeSlots
      ? "Бесплатно"
      : t.active <= prizeSlots
        ? "−50%"
        : "Резерв";
export async function report(db: D1Database, r: Round, admin = false) {
  const status = phase(r);
  const info = {
    phase: status,
    starts:
      admin || status === "open" || status === "closed" ? r.starts : undefined,
    ends: r.ends,
    confirmUntil: fixedSchedule(r) ? confirmationEndsAt : undefined,
    stream: admin || r.published ? r.stream : "",
    test: !!r.expires,
  };
  if (!admin && status !== "closed") return info;
  const { results } = await db
    .prepare("SELECT * FROM queue_order WHERE code=? ORDER BY id")
    .bind(r.code)
    .all<Ticket>();
  const finalized = fixedSchedule(r) && Date.now() >= confirmationEndsAt;
  return {
    ...info,
    revision: admin ? r.revision : undefined,
    rows: results.map((t) => ({
      place: t.place,
      joined: t.joined,
      username: t.username,
      state: finalized && t.state === "waiting"
        ? t.deadline === null ? "reserve_closed" : "expired"
        : t.state,
      prize: status !== "closed" ? "—"
        : finalized && t.state === "waiting"
          ? t.deadline === null ? "Резерв" : "—"
          : prize(t),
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
const headingText = "<b>FIXIECRIT 2027 · " + category + "</b>";
const joinHelp = (open: boolean) =>
  (open ? "Нажми" : "Когда приём откроется, нажми") +
  " <b>«" +
  joinLabel +
  "»</b> в чате с ботом.\nДождись сообщения «✅ Заявка принята» со временем регистрации.";
const keyboard = (test: boolean, canConfirm: boolean, open: boolean) => ({
  keyboard: [
    ...(canConfirm ? [["Я приду", "Отказаться"]] : []),
    ...(open && !test ? [[joinLabel]] : []),
    ["Мой статус"],
    ...(test ? [...(open ? [["Завершить тест"]] : []), ["Удалить тест"]] : []),
  ],
  resize_keyboard: true,
});
const resultsButton = (url: string) => ({
  inline_keyboard: [[{ text: "Полный список результатов", url }]],
});
const format = {
  parse_mode: "HTML",
  link_preview_options: { is_disabled: true },
};
const finalNotice =
  "Розыгрыш завершён! Все победительницы подтвердили участие. Свободных лотов больше нет.\n\nСпасибо за участие! Будем рады видеть тебя на гонке.";
const finished = (db: D1Database, code: string) =>
  db
    .prepare(
      "SELECT count(*) AS done FROM tickets WHERE code=? AND state='yes' HAVING count(*)=?",
    )
    .bind(code, prizeSlots)
    .first();
function finalMessage() {
  return {
    ...format,
    text: headingText + "\n\n" + finalNotice,
    reply_markup: resultsButton(site + "/results"),
  };
}
async function notifyReserve(env: Env, limit: number) {
  if (!env.TELEGRAM_BOT_TOKEN) return;
  const now = Date.now();
  const lease = "sending:" + now;
  const { results } = await env.DB.prepare(
    `UPDATE tickets SET notified=? WHERE id IN (
 SELECT id FROM tickets WHERE code='main' AND state='waiting' AND deadline IS NULL
 AND (notified IS NULL OR notified='Резерв' OR (notified LIKE 'sending:%' AND CAST(substr(notified,9) AS INTEGER)<?))
 ORDER BY id LIMIT ?) RETURNING uid,id`,
  )
    .bind(lease, now - 120000, limit)
    .all<{ uid: number; id: number }>();
  for (let i = 0; i < results.length; i += 5) {
    const batch = results.slice(i, i + 5);
    const sent = await Promise.all(
      batch.map((t) => deliver(env, t.uid, finalMessage())),
    );
    const changes = batch.map((t, j) =>
      env.DB.prepare(
        "UPDATE tickets SET notified=? WHERE id=? AND notified=?",
      ).bind(sent[j] ? "closed" : "Резерв", t.id, lease),
    );
    await env.DB.batch(changes);
  }
}

function result(t: Ticket, test: boolean) {
  const pending = t.state === "waiting" && t.active <= prizeSlots;
  const url = site + "/results" + (test ? "#" + t.code : "");
  const heading = headingText + (test ? " · Тест" : "") + "\n\n";
  if (t.state === "no")
    return {
      ...format,
      text:
        heading +
        "❌ Ты отказалась от участия.\n\n" +
        (test
          ? "Тестовое место освобождено. Удалить тест — /delete."
          : "Если в очереди есть участницы, место перейдёт следующей."),
      reply_markup: resultsButton(url),
    };
  const win =
    t.active <= freeSlots
      ? "Поздравляем! Ты выиграла бесплатный лот!"
      : "Поздравляем! Ты получила скидку 50% на лот!";
  const answer =
    t.state === "expired"
      ? "Время подтверждения истекло."
      : t.active > prizeSlots
        ? "Приём заявок завершён. Ты в резерве. Если освободится лот, бот сразу напишет тебе."
        : "<b>" +
          win +
          "</b>\n\n" +
          (t.state === "yes"
            ? "✅ Участие подтверждено. Ждём тебя на гонке!"
            : t.deadline
              ? "На подтверждение — 15 минут. Нажми «Я приду» до " +
                new Date(t.deadline + 18000000).toISOString().slice(11, 19) +
                " по Астане. Если не успеешь, лот перейдёт следующей участнице."
              : "Ожидай приглашения в течение минуты.");
  const controls = test || pending;
  return {
    ...format,
    text:
      heading +
      answer +
      (controls
        ? '\n\n<a href="' + url + '">Полный список результатов</a>'
        : ""),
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
    cutoff = cutoffFor(r);
  await db.batch([
    db
      .prepare(
        "UPDATE tickets SET state='expired',answered=deadline WHERE code=? AND state='waiting' AND deadline<=?",
      )
      .bind(code, now),
    db
      .prepare(
        `UPDATE tickets SET deadline=? WHERE code=? AND deadline IS NULL AND state='waiting' AND ? < ? AND id IN (SELECT id FROM queue_order WHERE code=? AND active<=?)`,
      )
      .bind(
        Math.min(now + minutes, cutoff),
        code,
        fixedSchedule(r) ? now + minutes - 1 : now,
        cutoff,
        code,
        prizeSlots,
      ),
  ]);
  if (!notify || !env.TELEGRAM_BOT_TOKEN || now >= cutoff) return;
  const complete = code === "main" && !!(await finished(db, code));
  if (complete) await notifyReserve(env, 12);
  const { results } = await db
    .prepare(
      "SELECT * FROM queue_order WHERE code=? AND state IN ('waiting','yes') AND (deadline IS NOT NULL OR (active>? AND ?=0)) AND (notified IS NULL OR (active<=? AND notified<>'Бесплатно') OR (active<=? AND notified='Резерв')) ORDER BY id LIMIT 18",
    )
    .bind(code, prizeSlots, Number(complete), freeSlots, prizeSlots)
    .all<Ticket>();
  for (let i = 0; i < results.length; i += 5) {
    const batch = results.slice(i, i + 5);
    const sent = await Promise.all(
      batch.map((t) => deliver(env, t.uid, result(t, !!r.expires))),
    );
    const changes = batch
      .filter((_, j) => sent[j])
      .map((t) =>
        db
          .prepare("UPDATE tickets SET notified=? WHERE id=? AND notified IS ?")
          .bind(prize(t), t.id, t.notified),
      );
    if (changes.length) await db.batch(changes);
  }
}
const alertOn = "Напомнить о старте";
const alertOff = "Отключить уведомления";
const scheduleText = (r: Round) => {
  const date = (ms: number) =>
    new Date(ms).toLocaleString("ru-RU", {
      timeZone: "Asia/Almaty",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  return (
    "Время старта будет объявлено в боте.\nИтоги — " +
    date(r.ends) +
    " по Астане."
  );
};
const alertKeyboard = (enabled: boolean) => ({
  keyboard: [[enabled ? alertOff : alertOn], ["Мой статус"]],
  resize_keyboard: true,
});
async function deliver(
  env: Env,
  uid: number,
  body: object,
  skipBlocked = true,
) {
  const response = await fetch(
    "https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, chat_id: uid }),
      signal: AbortSignal.timeout(6000),
    },
  ).catch(() => null);
  await response?.body?.cancel();
  return response?.ok || (skipBlocked && response?.status === 403);
}
export async function broadcast(env: Env) {
  if (!env.TELEGRAM_BOT_TOKEN) return;
  const db = env.DB,
    r = await round(db, "main");
  if (!r?.published) return;
  const state = phase(r),
    now = Date.now();
  if (now >= raceStart) return;
  if (state !== "open" && state !== "closed") return;
  const event = state;
  const closing = state === "closed";
  const payload = {
    ...format,
    text:
      headingText +
      "\n\n" +
      (closing
        ? "Розыгрыш завершён! Результаты уже на сайте. Спасибо за интерес к гонке!"
        : "🏁 Розыгрыш начался!"),
    reply_markup: closing
      ? resultsButton(site + "/results")
      : keyboard(false, false, true),
  };
  // Claim recipients before delivery so publication and cron cannot send the same alert concurrently.
  const { results } = await db
    .prepare(
      `UPDATE draw_alerts SET retry_at=? WHERE uid IN (
 SELECT uid FROM draw_alerts WHERE last_event<>? AND retry_at<=?
 AND NOT EXISTS(SELECT 1 FROM tickets WHERE code='main' AND tickets.uid=draw_alerts.uid)
 ORDER BY retry_at,uid LIMIT ?) RETURNING uid`,
    )
    .bind(now + 90000, event, now, closing ? 12 : 35)
    .all<{ uid: number }>();
  const done: number[] = [];
  for (let i = 0; i < results.length; i += 4) {
    await Promise.all(
      results.slice(i, i + 4).map(async ({ uid }) => {
        if (await deliver(env, uid, payload)) done.push(uid);
      }),
    );
  }
  if (done.length)
    await db
      .prepare(
        "UPDATE draw_alerts SET last_event=?,retry_at=0 WHERE uid IN (" +
          done.map(() => "?").join(",") +
          ")",
      )
      .bind(event, ...done)
      .run();
}

const reportTime = "1 января 2027 в 14:00 по Астане";
async function winnerText(db: D1Database) {
  const { results } = await db
    .prepare(
      "SELECT * FROM queue_order WHERE code='main' AND state IN ('waiting','yes') AND active<=? ORDER BY id",
    )
    .bind(prizeSlots)
    .all<Ticket>();
  const group = (name: string, rows: Ticket[]) =>
    "<b>" +
    name +
    "</b>\n" +
    (rows
      .map(
        (t) =>
          "№" +
          t.place +
          " · " +
          (/^[a-z0-9_]+$/i.test(t.username)
            ? "@" + t.username
            : "Без логина · ID " + t.uid),
      )
      .join("\n") || "Пока нет");
  const confirmed = results.filter((t) => t.state === "yes");
  const pending = results.filter((t) => t.state === "waiting" && t.deadline !== null && t.deadline > Date.now());
  return [
    headingText,
    "Итоги на " +
      new Date(Date.now() + 18000000).toISOString().slice(11, 16) +
      " по Астане. Номера по порядку регистрации.",
    group(
      "Бесплатные лоты",
      confirmed.filter((t) => t.active <= freeSlots),
    ),
    group(
      "Скидка 50%",
      confirmed.filter((t) => t.active > freeSlots),
    ),
    "Подтверждено: " + confirmed.length + " из " + prizeSlots +
      ". Не подтверждено: " + (prizeSlots - confirmed.length) + ".",
    ...(pending.length
      ? [
          group("Ещё не подтвердили", pending),
          "Очередь может измениться. Обновить список — /winners.",
        ]
      : []),
  ].join("\n\n");
}
async function reportTick(env: Env) {
  const token = env.TELEGRAM_BOT_TOKEN,
    db = env.DB,
    now = Date.now();
  if (!token || now >= raceStart) return;
  const job = await db
    .prepare(
      `SELECT w.*,o.uid,g.ends AS round_ends FROM winner_report w JOIN draw_organizers o ON o.username=w.recipient JOIN giveaways g ON g.code=w.code
 WHERE w.code='main' AND w.sent_at IS NULL AND w.retry_at<=? AND g.published=1 AND g.ends<=w.due`,
    )
    .bind(now)
    .first<{
      recipient: string;
      uid: number | null;
      candidate: number | null;
      due: number;
      round_ends: number;
    }>();
  if (!job) return;
  // Keep the existing recipient and delivery state; only postpone the old job.
  if (job.due === resultsAt && job.round_ends === resultsAt) {
    await db.prepare(
      "UPDATE winner_report SET due=? WHERE code='main' AND due=? AND sent_at IS NULL",
    ).bind(confirmationEndsAt, resultsAt).run();
    job.due = confirmationEndsAt;
  }
  if (!job.uid && job.candidate) {
    const response = await fetch(
      "https://api.telegram.org/bot" + token + "/getChat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: job.candidate }),
        signal: AbortSignal.timeout(5000),
      },
    ).catch(() => null);
    const chat = response?.ok
      ? (
          await response.json<{
            result?: { id: number; type: string; username?: string };
          }>()
        ).result
      : null;
    if (
      chat?.type === "private" &&
      chat.id === job.candidate &&
      chat.username?.toLowerCase() === job.recipient.toLowerCase()
    ) {
      await db
        .prepare(
          "UPDATE OR IGNORE draw_organizers SET uid=? WHERE username=? AND uid IS NULL",
        )
        .bind(chat.id, job.recipient)
        .run();
    }
    await db
      .prepare("UPDATE winner_report SET candidate=NULL WHERE code='main'")
      .run();
    return;
  }
  if (!job.uid || now < job.due) return;
  const claim = await db
    .prepare(
      "UPDATE winner_report SET retry_at=? WHERE code='main' AND sent_at IS NULL AND retry_at<=? RETURNING code",
    )
    .bind(now + 120000, now)
    .first();
  if (!claim) return;
  const sent = await deliver(
    env,
    job.uid,
    {
      ...format,
      text: await winnerText(db),
      reply_markup: resultsButton(site + "/results"),
    },
    false,
  );
  if (sent)
    await db
      .prepare("UPDATE winner_report SET sent_at=? WHERE code='main'")
      .bind(now)
      .run();
}

export async function tick(env: Env) {
  await env.DB.prepare("DELETE FROM giveaways WHERE expires<=?")
    .bind(Date.now())
    .run();
  await Promise.all([
    refresh(env, "main").then(() => reportTick(env)),
    broadcast(env),
  ]);
}
type Update = {
  message?: {
    chat: { type: string; id: number };
    from: { id: number; username?: string };
    text?: string;
    date: number;
  };
};
export async function telegram(
  request: Request,
  env: Env,
  ctx?: Pick<ExecutionContext, "waitUntil">,
) {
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
  if (cmd === "/winners" || cmd === "/start winners") {
    const owner = await db
      .prepare(
        "SELECT o.username,o.uid FROM draw_organizers o JOIN winner_report w ON o.username=w.recipient WHERE w.code='main'",
      )
      .first<{ username: string; uid: number | null }>();
    if (
      owner &&
      !owner.uid &&
      owner.username.toLowerCase() === m.from.username?.toLowerCase()
    ) {
      const bound = await db
        .prepare(
          "UPDATE OR IGNORE draw_organizers SET uid=? WHERE username=? AND uid IS NULL RETURNING uid",
        )
        .bind(uid, owner.username)
        .first();
      if (bound) owner.uid = uid;
    }
    if (owner?.uid !== uid)
      return reply("Команда доступна только получателю отчёта.");
    const main = await round(db, "main");
    if (main && phase(main) === "closed")
      return reply(await winnerText(db), resultsButton(site + "/results"));
    return reply(
      "Личный отчёт подключён. Пришлю список победительниц " + reportTime + ".",
    );
  }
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
  if (!test && (cmd === alertOff || cmd === "/stop")) {
    await db.prepare("DELETE FROM draw_alerts WHERE uid=?").bind(uid).run();
    return reply(
      "Уведомления отключены. Если ты подал заявку, бот всё равно сообщит твой результат.",
      status === "open" ? keyboard(false, false, true) : alertKeyboard(false),
    );
  }
  if (status === "draft" || status === "scheduled") {
    if (/^\/start(?: |$)/.test(cmd) || cmd === alertOn) {
      await db
        .prepare("INSERT OR IGNORE INTO draw_alerts(uid) VALUES(?)")
        .bind(uid)
        .run();
    }
    const enabled = !!(await db
      .prepare("SELECT uid FROM draw_alerts WHERE uid=?")
      .bind(uid)
      .first());
    return reply(
      headingText +
        "\n\n" +
        prizeSummary +
        "\n\n" +
        (status === "scheduled"
          ? scheduleText(r)
          : "Даты приёма ещё не объявлены.") +
        "\n\n" +
        startNotice +
        "\n\n" +
        (enabled
          ? "🔔 Уведомления включены."
          : "Нажми «Напомнить о старте», чтобы получать уведомления.") +
        "\n\nПодписка не даёт места в очереди.\n" +
        joinHelp(false),
      alertKeyboard(enabled),
    );
  }
  if (
    !test &&
    status === "open" &&
    (/^\/start(?: |$)/.test(cmd) || cmd === alertOn)
  ) {
    await db
      .prepare(
        "INSERT INTO draw_alerts(uid,last_event) VALUES(?,'open') ON CONFLICT(uid) DO UPDATE SET last_event='open'",
      )
      .bind(uid)
      .run();
  }
  const join = !!key || cmd === joinLabel;
  if (join && status === "open" && m.date * 1000 >= r.starts) {
    if (!test) {
      const username = m.from.username || "";
      // Match Telegram's sender metadata, never a handle typed in the chat.
      const organizer = await db
        .prepare(
          "SELECT username,uid FROM draw_organizers WHERE uid=? OR username=? ORDER BY uid IS NULL LIMIT 1",
        )
        .bind(uid, username)
        .first<{ username: string; uid: number | null }>();
      if (organizer && organizer.uid === null) {
        await db
          .prepare(
            "UPDATE OR IGNORE draw_organizers SET uid=? WHERE username=? AND uid IS NULL",
          )
          .bind(uid, organizer.username)
          .run();
      }

      if (organizer)
        return reply(
          headingText +
            "\n\nЗаявка не добавлена. Участники команды организаторов не занимают места в очереди.",
        );
    }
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
    if (test || (fixedSchedule(r) && now >= confirmationEndsAt))
      await refresh(env, code, false);
    if (now < cutoffFor(r) &&
        ["Я приду", "Отказаться", "/confirm", "/decline"].includes(cmd)) {
      const changed = await db
        .prepare(
          "UPDATE tickets SET state=?,answered=? WHERE uid=? AND code=? AND state='waiting' AND deadline>? RETURNING state",
        )
        .bind(
          ["Я приду", "/confirm"].includes(cmd) ? "yes" : "no",
          now,
          uid,
          code,
          now,
        )
        .first<{ state: string }>();
      if (test) await refresh(env, code, false);
      else if (changed?.state === "yes" && (await finished(db, code))) {
        const work = notifyReserve(env, 25);
        if (ctx) ctx.waitUntil(work);
        else await work;
      }
    }
  }
  const t = await db
    .prepare("SELECT * FROM queue_order WHERE code=? AND uid=?")
    .bind(code, uid)
    .first<Ticket>();
  if (!t && test) return reply("Тестовая ссылка недоступна.");
  if (status === "open")
    return reply(
      headingText +
        (test ? " · Тест" : "") +
        "\n\n" +
        (t
          ? "✅ Заявка принята.\n\nВремя по Астане — " +
            new Date(t.joined + 18000000).toISOString().slice(11, 23) +
            (test
              ? "\nНажми «Завершить тест», чтобы увидеть результат."
              : "\nПосле закрытия приёма пришлём результат. Если получишь место, нажми «Я приду» в течение 15 минут.")
          : "Приём открыт!\n\n" + prizeSummary + "\n\n" + joinHelp(true)),
      keyboard(test, false, !t || test),
    );
  if (!t)
    return reply(
      headingText + "\n\nПриём завершён.",
      resultsButton(site + "/results"),
    );
  if (
    !test &&
    t.state === "waiting" &&
    t.active > prizeSlots &&
    (await finished(db, code))
  ) {
    const msg = finalMessage();
    return reply(msg.text, msg.reply_markup);
  }
  if (fixedSchedule(r) && now + minutes > confirmationEndsAt && t.state === "waiting" && t.deadline === null)
    return reply(
      headingText + "\n\nНовые приглашения из резерва больше не выдаются. Спасибо за участие!",
      resultsButton(site + "/results"),
    );
  const out = result(t, test);
  return reply(out.text, out.reply_markup);
}
