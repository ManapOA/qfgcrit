import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { total, races } from "./races";
type Bindings = {
  LIMIT: RateLimit;
  DB: D1Database;
  FILES: R2Bucket;
  ADMINS?: string;
  PHONE?: string;
  RECEIVER?: string;
};
const app = new Hono<{
  Bindings: Bindings;
  Variables: { admin: string };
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
function organizers(raw: unknown): Record<string, string> | null {
  try {
    const entries = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!entries || typeof entries !== "object" || Array.isArray(entries))
      return null;
    const valid = Object.entries(entries).filter(
      (item): item is [string, string] =>
        item[0].trim().length > 0 &&
        typeof item[1] === "string" &&
        item[1].length >= 6,
    );
    return valid.length ? Object.fromEntries(valid) : null;
  } catch {
    return null;
  }
}
app.post("/login", async (c) => {
  const { user, password } = await c.req.json<{
    user: string;
    password: string;
  }>();
  const admins = organizers(c.env.ADMINS);
  if (!admins) return c.text("Вход организаторов не настроен", 503);
  if (
    typeof user !== "string" ||
    !Object.hasOwn(admins, user) ||
    typeof password !== "string" ||
    password.length < 6 ||
    admins[user] !== password
  )
    return c.text("Ошибка входа", 401);
  const id = crypto.randomUUID();
  await c.env.DB.prepare("DELETE FROM sessions WHERE expires<=?")
    .bind(Date.now())
    .run();
  await c.env.DB.prepare("INSERT INTO sessions VALUES(?,?,?)")
    .bind(id, user, Date.now() + 28800000)
    .run();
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
  const admins = organizers(c.env.ADMINS);
  if (!admins) return c.text("Вход организаторов не настроен", 503);
  const user = await c.env.DB.prepare(
    "SELECT admin FROM sessions WHERE id=? AND expires>?",
  )
    .bind(getCookie(c, "session") || "", Date.now())
    .first<string>("admin");
  if (!user || !Object.hasOwn(admins, user))
    return c.text("Войдите снова", 401);
  c.set("admin", user);
  await next();
});
app.get("/admin/list", async (c) => {
  const [data, settings, log] = await c.env.DB.batch(
    [
      "SELECT id,name,phone,city,races,amount,status,reason,present FROM entries ORDER BY id DESC",
      "SELECT * FROM settings",
      "SELECT * FROM audit ORDER BY rowid DESC LIMIT 30",
    ].map((q) => c.env.DB.prepare(q)),
  );
  return c.json({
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
      .bind(getCookie(c, "session"))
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
for (const route of ["/draw", "/draw/join", "/admin/draw", "/admin/draw/spin"])
  app.use(route, async (c, next) => {
    if (!drawReady) {
      await c.env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS draw_entries (
  username TEXT PRIMARY KEY COLLATE NOCASE NOT NULL,
  place INTEGER UNIQUE CHECK (place BETWEEN 1 AND 5)
);`,
      ).run();
      drawReady = true;
    }
    await next();
  });
app.get("/draw", async (c) =>
  c.json(
    await c.env.DB.prepare(
      "SELECT count(*) AS total, count(place) AS drawn FROM draw_entries",
    ).first(),
  ),
);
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
 SELECT ? WHERE NOT EXISTS (SELECT 1 FROM draw_entries WHERE place IS NOT NULL)`,
  )
    .bind(name)
    .run();
  if (!r.meta.changes)
    return c.text("Этот логин уже участвует или приём заявок завершён.", 409);
  return c.json({ username: name });
});
app.get("/admin/draw", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT username,place FROM draw_entries ORDER BY place,username",
      ).all()
    ).results,
  ),
);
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
 AND (SELECT count(place) FROM draw_entries)=?
 AND (SELECT count(*) FROM draw_entries)=?
 RETURNING username,place`,
  )
    .bind(place, place - 1, total)
    .first();
  return winner
    ? c.json(winner)
    : c.text("Список изменился. Проверьте его и крутите снова.", 409);
});
export default app;
