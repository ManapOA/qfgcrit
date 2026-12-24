import {
  ensureOrganizers,
  passwordHash,
  equalSecret,
  sessionKey,
} from "./auth";
import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { total, races } from "./races";
type Bindings = {
  LIMIT: RateLimit;
  DB: D1Database;
  FILES: R2Bucket;
  ADMIN_TOKEN?: string;
  PHONE?: string;
  RECEIVER?: string;
};
const app = new Hono<{
  Bindings: Bindings;
  Variables: { admin: string; session: string };
}>().basePath("/api");
const ready = (e: Bindings) =>
  !!(e.PHONE && e.RECEIVER && e.PHONE !== "TEST" && e.RECEIVER !== "TEST");
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (
    c.req.method !== "GET" &&
    c.req.header("origin") !== new URL(c.req.url).origin
  )
    return c.text("Недопустимый запрос", 403);
  if (
    ["/api/login", "/api/entry", "/api/draw/join"].includes(c.req.path) &&
    !(
      await c.env.LIMIT.limit({
        key: c.req.path + ":" + (c.req.header("CF-Connecting-IP") || "local"),
      })
    ).success
  )
    return c.text("Повторите через минуту", 429);
  await next();
});
app.get("/event", async (c) => {
  const s = await c.env.DB.prepare("SELECT * FROM settings").first();
  const open = !!s?.opened && ready(c.env);
  return c.json({
    open,
    venue: s?.venue,
  });
});
app.post("/entry", async (c) => {
  const db = c.env.DB;
  if (Number(c.req.header("content-length") || Infinity) > 5300000)
    return c.text("Максимум 5 МБ", 413);
  const f = await c.req.formData();
  const field = (k: string) => String(f.get(k) || "").trim();
  const token = field("token");
  const phone = field("phone").replace(/\D/g, "").replace(/^8/, "7");
  const ids = f.getAll("race").map(Number);
  let old: string | null = null;
  if (!token) {
    if (f.has("receipt"))
      return c.text("Обновите страницу перед созданием заявки.", 409);
    if (
      !ready(c.env) ||
      !(await db.prepare("SELECT id FROM settings WHERE opened=1").first())
    )
      return c.text("Регистрация закрыта", 409);
    if (
      !/^7\d{10}$/.test(phone) ||
      field("name").length < 2 ||
      field("name").length > 90 ||
      field("city").length > 80 ||
      !ids.length ||
      ids.some((i) => !races[i]) ||
      new Set(ids).size !== ids.length ||
      (ids.includes(0) && ids.includes(1)) ||
      !field("agree")
    )
      return c.text("Проверьте телефон, имя и дисциплины", 400);

    const secret = crypto.randomUUID();
    const result = await db
      .prepare(
        `INSERT OR IGNORE INTO entries(token,name,phone,city,races,amount,status)
 SELECT ?,?,?,?,?,?,'pay' WHERE EXISTS (SELECT 1 FROM settings WHERE opened=1)`,
      )
      .bind(
        secret,
        field("name"),
        phone,
        field("city"),
        ids.map((i) => races[i]).join(", "),
        total(ids),
      )
      .run();
    if (!result.meta.changes)
      return c.text(
        "Регистрация закрыта или номер уже зарегистрирован. Для восстановления ссылки свяжитесь с организатором.",
        409,
      );
    return c.json({ token: secret });
  }
  const current = await db
    .prepare(
      "SELECT receipt FROM entries WHERE token=? AND status IN ('pay','retry')",
    )
    .bind(token)
    .first<{ receipt: string | null }>();
  if (!current) return c.text("Отправка недоступна", 409);
  old = current.receipt;
  const file = f.get("receipt");
  if (!file || typeof file === "string" || file.size > 5242880)
    return c.text("Нужен чек до 5 МБ", 400);
  const bytes = await file.arrayBuffer();
  const sig = new Uint8Array(bytes);
  const ext = [
    [37, 80, 68, 70, 45],
    [255, 216, 255],
    [137, 80, 78, 71, 13, 10, 26, 10],
  ].findIndex((a) => a.every((n, i) => sig[i] === n));
  if (ext < 0) return c.text("Прикрепите PDF, JPG или PNG", 400);
  const key = crypto.randomUUID() + "." + ["pdf", "jpg", "png"][ext];

  await c.env.FILES.put(key, bytes);
  try {
    const result = await db
      .prepare(
        "UPDATE entries SET receipt=?,reason='',status='waiting' WHERE token=? AND status IN ('pay','retry') AND receipt IS ?",
      )
      .bind(key, token, old)
      .run();
    if (!result.meta.changes) {
      await c.env.FILES.delete(key);
      return c.text("Заявка уже отправлена", 409);
    }
  } catch (error) {
    // Do not delete a receipt if the write succeeded but its response was lost.
    if (
      !(await db
        .prepare("SELECT id FROM entries WHERE receipt=?")
        .bind(key)
        .first())
    )
      await c.env.FILES.delete(key);
    throw error;
  }
  if (old) c.executionCtx.waitUntil(c.env.FILES.delete(old));
  return c.json({ token });
});
app.get("/status", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id,races,amount,status,reason FROM entries WHERE token=?",
  )
    .bind(c.req.header("X-Token") || "")
    .first();
  return row
    ? c.json({
        ...row,
        ...((row.status === "pay" || row.status === "retry") && ready(c.env)
          ? { phone: c.env.PHONE, receiver: c.env.RECEIVER }
          : {}),
      })
    : c.text("Заявка не найдена", 404);
});

const usernamePattern = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
app.post("/login", async (c) => {
  const secret = c.env.ADMIN_TOKEN;
  if (!secret || secret.trim().length < 6)
    return c.text("Вход организаторов не настроен", 503);
  const body = await c.req
    .json<{ user: string; password: string }>()
    .catch(() => null);
  const user =
    typeof body?.user === "string" ? body.user.trim().toLowerCase() : "";
  const password = body?.password;
  if (
    !usernamePattern.test(user) ||
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 1024
  )
    return c.text("Ошибка входа", 401);
  const db = c.env.DB;
  const id = crypto.randomUUID();
  const key = await sessionKey(secret, id);
  const expires = Date.now() + 28800000;
  let insert: D1PreparedStatement;
  if (user === "admin") {
    if (!(await equalSecret(secret, password)))
      return c.text("Ошибка входа", 401);
    insert = db
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .bind(key, user, expires);
  } else {
    await ensureOrganizers(db);
    const account = await db
      .prepare("SELECT salt,password_hash FROM organizers WHERE username=?")
      .bind(user)
      .first<{ salt: string; password_hash: string }>();
    const hash = await passwordHash(
      password,
      account?.salt ?? crypto.randomUUID(),
    );
    if (!account || !(await equalSecret(account.password_hash, hash)))
      return c.text("Ошибка входа", 401);
    insert = db
      .prepare(
        "INSERT INTO sessions SELECT ?,username,? FROM organizers WHERE username=? AND salt=?",
      )
      .bind(key, expires, user, account.salt);
  }
  const [, created] = await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()),
    insert,
  ]);
  if (!created.meta.changes) return c.text("Повторите вход", 401);
  setCookie(c, "session", id, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Strict",
    path: "/api",
    maxAge: 28800,
  });
  return c.json(true);
});
app.use("/admin/*", async (c, next) => {
  const secret = c.env.ADMIN_TOKEN;
  if (!secret || secret.trim().length < 6)
    return c.text("Вход организаторов не настроен", 503);
  const cookie = getCookie(c, "session");
  if (!cookie) return c.text("Войдите снова", 401);
  const key = await sessionKey(secret, cookie);
  const user = await c.env.DB.prepare(
    "SELECT admin FROM sessions WHERE id=? AND expires>?",
  )
    .bind(key, Date.now())
    .first<string>("admin");
  if (!user) return c.text("Войдите снова", 401);
  c.set("session", key);
  c.set("admin", user);
  await next();
});

app.post("/admin/users", async (c) => {
  if (c.get("admin") !== "admin") return c.text("Нет доступа", 403);
  const body = await c.req
    .json<{ action: string; user: string; password?: string }>()
    .catch(() => null);
  const user =
    typeof body?.user === "string" ? body.user.trim().toLowerCase() : "";
  if (!body || !usernamePattern.test(user) || user === "admin")
    return c.text("Недопустимый логин", 400);
  const { action, password } = body;
  const db = c.env.DB;
  await ensureOrganizers(db);
  let stmt: D1PreparedStatement;
  if (action === "remove")
    stmt = db.prepare("DELETE FROM organizers WHERE username=?").bind(user);
  else if (action === "create" || action === "reset") {
    if (
      typeof password !== "string" ||
      password.trim().length < 6 ||
      password.length > 128
    )
      return c.text("Пароль должен содержать от 6 до 128 символов", 400);
    const salt = crypto.randomUUID(),
      hash = await passwordHash(password, salt);
    stmt =
      action === "create"
        ? db
            .prepare("INSERT OR IGNORE INTO organizers VALUES(?,?,?)")
            .bind(user, salt, hash)
        : db
            .prepare(
              "UPDATE organizers SET salt=?,password_hash=? WHERE username=?",
            )
            .bind(salt, hash, user);
  } else return c.text("Неизвестное действие", 400);
  const statements = [
    stmt,
    db
      .prepare(
        "INSERT INTO audit(admin,action) SELECT 'admin',? WHERE changes()=1",
      )
      .bind(action + " " + user),
  ];
  if (action !== "create")
    statements.push(
      db.prepare("DELETE FROM sessions WHERE admin=?").bind(user),
    );
  const [result] = await db.batch(statements);
  return result.meta.changes
    ? c.json(true)
    : c.text(
        action === "create" ? "Логин уже занят" : "Пользователь не найден",
        409,
      );
});
// Independent public roster for registrations collected in person or by DM.
let rosterReady = false;
async function ensureRoster(db: D1Database) {
  if (!rosterReady) {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS start_list (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 bib INTEGER UNIQUE NOT NULL CHECK (bib > 0),
 nickname TEXT NOT NULL,
 races TEXT NOT NULL
);`,
      )
      .run();
    rosterReady = true;
  }
}
app.get("/participants", async (c) => {
  const db = c.env.DB;
  await ensureRoster(db);
  return c.json(
    (
      await db
        .prepare("SELECT bib,nickname,races FROM start_list ORDER BY bib")
        .all()
    ).results,
  );
});
app.post("/admin/participants", async (c) => {
  const body = await c.req
    .json<{
      action: string;
      id: number;
      bib: number;
      nickname: string;
      ids: number[];
    }>()
    .catch(() => null);
  if (!body) return c.text("Не удалось прочитать данные", 400);
  const { action, id, bib, nickname, ids } = body;
  const db = c.env.DB;
  await ensureRoster(db);
  let stmt: D1PreparedStatement;
  if (action === "remove" && Number.isInteger(id))
    stmt = db.prepare("DELETE FROM start_list WHERE id=?").bind(id);
  else {
    if (
      !Number.isInteger(bib) ||
      bib < 1 ||
      bib > 9999 ||
      typeof nickname !== "string" ||
      !nickname.trim() ||
      nickname.length > 60 ||
      !Array.isArray(ids) ||
      !ids.length ||
      ids.some((i) => !Number.isInteger(i) || !races[i]) ||
      new Set(ids).size !== ids.length ||
      (ids.includes(0) && ids.includes(1))
    )
      return c.text("Проверьте номер, имя и дисциплины.", 400);
    const selected = ids.map((i) => races[i]).join(", ");
    if (action === "add")
      stmt = db
        .prepare(
          "INSERT OR IGNORE INTO start_list(bib,nickname,races) VALUES(?,?,?)",
        )
        .bind(bib, nickname.trim(), selected);
    else if (action === "edit" && Number.isInteger(id))
      stmt = db
        .prepare(
          "UPDATE OR IGNORE start_list SET bib=?,nickname=?,races=? WHERE id=?",
        )
        .bind(bib, nickname.trim(), selected, id);
    else return c.text("Неизвестное действие", 400);
  }
  const [result] = await db.batch([
    stmt,
    db
      .prepare("INSERT INTO audit(admin,action) SELECT ?,? WHERE changes()=1")
      .bind(
        c.get("admin"),
        "roster " +
          { add: "добавление", edit: "изменение", remove: "удаление" }[action],
      ),
  ]);
  return result.meta.changes
    ? c.json(true)
    : c.text("Номер занят или запись уже удалена.", 409);
});
app.get("/admin/list", async (c) => {
  const root = c.get("admin") === "admin";
  if (root) await ensureOrganizers(c.env.DB);

  await ensureRoster(c.env.DB);
  const [data, settings, log, roster] = await c.env.DB.batch(
    [
      "SELECT id,name,phone,city,races,amount,status,reason,present FROM entries ORDER BY id DESC",
      "SELECT * FROM settings",
      "SELECT * FROM audit ORDER BY rowid DESC LIMIT 30",
      "SELECT id,bib,nickname,races FROM start_list ORDER BY bib",
    ].map((q) => c.env.DB.prepare(q)),
  );
  return c.json({
    users: root
      ? (
          await c.env.DB.prepare(
            "SELECT username FROM organizers ORDER BY username",
          ).all()
        ).results
      : undefined,
    roster: roster.results,
    rows: data.results,
    settings: settings.results[0],
    log: log.results,
    ready: ready(c.env),
  });
});
app.get("/admin/file/:id", async (c) => {
  const key = await c.env.DB.prepare("SELECT receipt FROM entries WHERE id=?")
    .bind(c.req.param("id"))
    .first<string>("receipt");
  const file = key && (await c.env.FILES.get(key));
  if (!file) return c.notFound();
  return new Response(file.body, {
    headers: {
      "Content-Disposition": 'attachment; filename="' + key + '"',
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
app.post("/admin/action", async (c) => {
  const { id, action, reason, venue, opened, present } = await c.req.json<{
    id: number;
    action: string;
    reason: string;
    venue: string;
    opened: boolean;
    present: number;
  }>();
  const db = c.env.DB;
  if (action === "logout") {
    await db
      .prepare("DELETE FROM sessions WHERE id=?")
      .bind(c.get("session"))
      .run();
    deleteCookie(c, "session", { path: "/api" });
    return c.json(true);
  }
  let stmt: D1PreparedStatement;
  if (action === "link") {
    const row = await db
      .prepare("SELECT token FROM entries WHERE id=?")
      .bind(id)
      .first();
    return row ? c.json(row) : c.notFound();
  }
  if (action === "settings") {
    if (opened && !ready(c.env))
      return c.text("Сначала укажите реквизиты.", 400);
    stmt = db
      .prepare("UPDATE settings SET opened=?,venue=?")
      .bind(+!!opened, String(venue).slice(0, 180));
  } else if (action === "present" && (present === 0 || present === 1))
    stmt = db
      .prepare(
        "UPDATE entries SET present=? WHERE id=? AND status='ok' AND present!=?",
      )
      .bind(present, id, present);
  else if (action === "undo" && reason?.trim()) {
    stmt = db
      .prepare(
        "UPDATE entries SET status='waiting',reason='',present=0 WHERE id=? AND status='ok'",
      )
      .bind(id);
  } else if (action === "ok" || action === "retry") {
    if (action === "retry" && !reason?.trim())
      return c.text("Укажите причину", 400);
    stmt = db
      .prepare(
        "UPDATE entries SET status=?,reason=? WHERE id=? AND status='waiting'",
      )
      .bind(action, action === "retry" ? String(reason).slice(0, 300) : "", id);
  } else return c.text("Ошибка", 400);
  const [r] = await db.batch([
    stmt,
    db
      .prepare(
        "INSERT INTO audit(admin,action,entry) SELECT ?,?,? WHERE changes()=1",
      )
      .bind(
        c.get("admin"),
        action === "undo" ? "undo " + reason.trim().slice(0, 300) : action,
        id ?? null,
      ),
  ]);
  return r.meta.changes ? c.json(true) : c.text("Обновите список", 409);
});
// Workers Builds may deploy without running D1 migrations. Only initialize the draw.
let drawReady = false;
for (const route of [
  "/draw",
  "/draw/join",
  "/admin/draw",
  "/admin/draw/spin",
  "/admin/draw/settings",
])
  app.use(route, async (c, next) => {
    if (!drawReady) {
      await c.env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS draw_entries (
  username TEXT PRIMARY KEY COLLATE NOCASE NOT NULL,
  place INTEGER UNIQUE CHECK (place BETWEEN 1 AND 5)
);`,
      ).run();
      await c.env.DB.batch([
        c.env.DB.prepare(`CREATE TABLE IF NOT EXISTS draw_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  announced INTEGER NOT NULL DEFAULT 0,
  starts TEXT NOT NULL DEFAULT '2027-01-06',
  ends TEXT NOT NULL DEFAULT '2027-01-09',
  stream TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0
);`),
        c.env.DB.prepare(
          "INSERT OR IGNORE INTO draw_settings (id) VALUES (1);",
        ),
      ]);
      drawReady = true;
    }
    await next();
  });

// Compare calendar days in Astana (UTC+5), including the entire last day.
function astanaDay() {
  return new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
}
function validDay(day: unknown): day is string {
  return (
    typeof day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  );
}
type Schedule = {
  starts: string;
  ends: string;
  announced: number;
  stream: string;
  revision: number;
};
async function drawInfo(db: D1Database) {
  const row = await db
    .prepare(
      `SELECT starts, ends, announced, stream, revision,
 (SELECT count(*) FROM draw_entries) AS total,
 (SELECT count(place) FROM draw_entries) AS drawn FROM draw_settings WHERE id=1`,
    )
    .first<Schedule & { total: number; drawn: number }>();
  if (!row) throw Error("Missing draw settings");
  const day = astanaDay();
  const phase = row.drawn
    ? "drawing"
    : !row.announced
      ? "draft"
      : day < row.starts
        ? "scheduled"
        : day > row.ends
          ? "closed"
          : "open";
  return { ...row, phase };
}
app.get("/draw", async (c) => {
  const { total, drawn, phase, starts, ends, stream, announced } =
    await drawInfo(c.env.DB);
  return c.json({
    total,
    drawn,
    phase,
    starts,
    ends,
    stream: announced ? stream : "",
  });
});
app.post("/admin/draw/settings", async (c) => {
  const input = await c.req.json<Schedule>().catch(() => null);
  if (
    !input ||
    !validDay(input.starts) ||
    !validDay(input.ends) ||
    input.starts > input.ends ||
    ![0, 1].includes(input.announced) ||
    !Number.isInteger(input.revision)
  )
    return c.text("Проверьте даты и статус анонса.", 400);
  if (typeof input.stream !== "string" || input.stream.length > 1500)
    return c.text("Проверьте ссылку.", 400);
  const stream = input.stream.trim();
  if (stream) {
    try {
      const url = new URL(stream);
      if (url.protocol !== "https:" || url.username || url.password)
        throw Error();
    } catch {
      return c.text("Укажите полную ссылку на эфир с https://", 400);
    }
  }
  const result = await c.env.DB.prepare(
    `UPDATE draw_settings SET announced=?,starts=?,ends=?,stream=?,revision=revision+1
 WHERE id=1 AND revision=? AND
 ((announced=0 AND NOT EXISTS(SELECT 1 FROM draw_entries WHERE place IS NOT NULL))
 OR (starts=? AND ends=? AND (announced=? OR NOT EXISTS(SELECT 1 FROM draw_entries WHERE place IS NOT NULL))))`,
  )
    .bind(
      input.announced,
      input.starts,
      input.ends,
      stream,
      input.revision,
      input.starts,
      input.ends,
      input.announced,
    )
    .run();
  if (!result.meta.changes)
    return c.text("Настройки изменились. Обновите страницу.", 409);
  return c.json(true);
});
app.post("/draw/join", async (c) => {
  const body = await c.req.json<{ username: string }>().catch(() => null);
  const name =
    typeof body?.username === "string"
      ? body.username.trim().replace(/^@/, "")
      : "";
  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,30}[a-zA-Z0-9]$/.test(name))
    return c.text("Введите логин из 5–32 символов без ссылки на профиль.", 400);
  const r = await c.env.DB.prepare(
    `INSERT OR IGNORE INTO draw_entries(username)
 SELECT ? FROM draw_settings WHERE id=1 AND announced=1 AND ? BETWEEN starts AND ends AND NOT EXISTS (SELECT 1 FROM draw_entries WHERE place IS NOT NULL)`,
  )
    .bind(name, astanaDay())
    .run();
  if (!r.meta.changes) {
    const current = await drawInfo(c.env.DB);
    return c.text(
      current.phase === "open"
        ? "Этот логин уже участвует."
        : "Приём заявок закрыт.",
      409,
    );
  }
  return c.json({ username: name });
});
app.get("/admin/draw", async (c) => {
  const info = await drawInfo(c.env.DB);
  const rows = (
    await c.env.DB.prepare(
      "SELECT username,place FROM draw_entries ORDER BY place,username",
    ).all()
  ).results;
  return c.json({ info, rows });
});
app.post("/admin/draw/spin", async (c) => {
  const body = await c.req
    .json<{ place: number; total: number }>()
    .catch(() => ({ place: 0, total: 0 }));
  const place = body?.place,
    total = body?.total;
  if (
    !Number.isInteger(place) ||
    place < 1 ||
    place > 5 ||
    !Number.isInteger(total) ||
    total < 5
  )
    return c.text(
      "Для розыгрыша нужны минимум 5 участников и свободное место.",
      400,
    );
  // Check the displayed round and pool size in the same statement as the draw.
  const winner = await c.env.DB.prepare(
    `UPDATE draw_entries SET place=?
 WHERE username=(SELECT username FROM draw_entries WHERE place IS NULL ORDER BY random() LIMIT 1)
 AND EXISTS(SELECT 1 FROM draw_settings WHERE id=1 AND announced=1 AND starts<=?)
 AND (SELECT count(place) FROM draw_entries)=?
 AND (SELECT count(*) FROM draw_entries)=?
 RETURNING username,place`,
  )
    .bind(place, astanaDay(), place - 1, total)
    .first();
  return winner
    ? c.json(winner)
    : c.text("Список изменился. Проверьте его и крутите снова.", 409);
});
export default app;
