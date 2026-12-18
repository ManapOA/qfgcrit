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
const ready = (e: Bindings) => !!(e.PHONE && e.RECEIVER && e.ADMINS);
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (
    c.req.method !== "GET" &&
    c.req.header("origin") !== new URL(c.req.url).origin
  )
    return c.text("Недопустимый запрос", 403);
  if (
    ["/api/login", "/api/entry"].includes(c.req.path) &&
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
    ...(open ? { phone: c.env.PHONE, receiver: c.env.RECEIVER } : {}),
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
    if (
      !ready(c.env) ||
      !(await db.prepare("SELECT id FROM settings WHERE opened=1").first())
    )
      return c.text("Регистрация закрыта", 409);
    if (
      !/^7\d{10}$/.test(phone) ||
      field("name").length < 2 ||
      field("name").length > 90 ||
      field("team").length > 80 ||
      !ids.length ||
      ids.some((i) => !races[i]) ||
      new Set(ids).size !== ids.length ||
      (ids.includes(0) && ids.includes(1)) ||
      !field("agree")
    )
      return c.text("Проверьте телефон, имя и дисциплины", 400);
  } else if (
    !(old = await db
      .prepare("SELECT receipt FROM entries WHERE token=? AND status='retry'")
      .bind(token)
      .first<string>("receipt"))
  )
    return c.text("Повторная отправка недоступна", 409);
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
  const secret = token || crypto.randomUUID();
  await c.env.FILES.put(key, bytes);
  const result = await (
    token
      ? db
          .prepare(
            "UPDATE entries SET receipt=?,reason='',status='waiting' WHERE token=? AND status='retry'",
          )
          .bind(key, token)
      : db
          .prepare(
            "INSERT OR IGNORE INTO entries(token,name,phone,team,races,amount,receipt) VALUES(?,?,?,?,?,?,?)",
          )
          .bind(
            secret,
            field("name"),
            phone,
            field("team"),
            ids.map((i) => races[i]).join(", "),
            total(ids),
            key,
          )
  ).run();
  if (!result.meta.changes) {
    await c.env.FILES.delete(key);
    return c.text("Заявка уже отправлена", 409);
  }
  if (old) c.executionCtx.waitUntil(c.env.FILES.delete(old));
  return c.json({ token: secret });
});
app.get("/status", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT id,races,amount,status,reason FROM entries WHERE token=?",
  )
    .bind(c.req.header("X-Token") || "")
    .first();
  return row ? c.json(row) : c.text("Заявка не найдена", 404);
});
app.post("/login", async (c) => {
  const { user, password } = await c.req.json<{
    user: string;
    password: string;
  }>();
  const admins = JSON.parse(c.env.ADMINS || "{}");
  if (
    typeof user !== "string" ||
    !Object.hasOwn(admins, user) ||
    typeof password !== "string" ||
    password.length < 16 ||
    admins[user] !== password
  )
    return c.text("Ошибка входа", 401);
  const id = crypto.randomUUID();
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
  const user = await c.env.DB.prepare(
    "SELECT admin FROM sessions WHERE id=? AND expires>?",
  )
    .bind(getCookie(c, "session") || "", Date.now())
    .first<string>("admin");
  if (!user || !Object.hasOwn(JSON.parse(c.env.ADMINS || "{}"), user))
    return c.text("Войдите снова", 401);
  c.set("admin", user);
  await next();
});
app.get("/admin/list", async (c) => {
  const [data, settings, log] = await c.env.DB.batch(
    [
      "SELECT id,name,team,phone,races,amount,status,reason,present FROM entries ORDER BY id DESC",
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
  const { id, action, reason, venue, opened } = await c.req.json<{
    id: number;
    action: string;
    reason: string;
    venue: string;
    opened: boolean;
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
  if (action === "settings") {
    if (opened && !ready(c.env)) return c.text("Нет реквизитов", 400);
    stmt = db
      .prepare("UPDATE settings SET opened=?,venue=?")
      .bind(+!!opened, String(venue).slice(0, 180));
  } else if (action === "present")
    stmt = db
      .prepare(
        "UPDATE entries SET present=1-present WHERE id=? AND status='ok'",
      )
      .bind(id);
  else if (action === "ok" || action === "retry") {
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
      .bind(c.get("admin"), action, id ?? null),
  ]);
  return r.meta.changes ? c.json(true) : c.text("Обновите список", 409);
});
export default app;
