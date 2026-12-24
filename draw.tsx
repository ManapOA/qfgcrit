import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect, type FormEvent } from "react";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/oswald/cyrillic-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/cyrillic-600.css";
import "./draw.css";

type Row = { username: string; place: number | null };
type Stats = { total: number; drawn: number };
async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status >= 500
          ? "Сервис недоступен. Обновите страницу."
          : await res.text(),
      ),
      { status: res.status },
    );
  return res.json();
}
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Ошибка соединения";
function Wheel() {
  return (
    <svg viewBox="-250 -250 500 500" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle r="216" strokeWidth="45" />
        <circle r="245" strokeWidth="3" />
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 11.25 + ")"}
            d="M-18 10L0 -195M18 10L0 -195"
            strokeWidth="1.4"
          />
        ))}
        <circle r="33" strokeWidth="13" strokeDasharray="7 4" />
        <circle r="19" strokeWidth="7" />
      </g>
      <g fill="#101110">
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 15 + ")"}
            d="M0 -239h6l-19 46h-6z"
          />
        ))}
      </g>
    </svg>
  );
}

function Join() {
  const [stats, setStats] = useState<Stats>();
  const [joined, setJoined] = useState("");
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () =>
      api<Stats>("draw")
        .then(setStats)
        .catch(() => fail("Не удалось загрузить данные. Обновите страницу."));
    void refresh();
    const id = setInterval(refresh, 10000);
    return () => clearInterval(id);
  }, []);
  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    fail("");
    try {
      const result = await api<Row>(
        "draw/join",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      setJoined(result.username);
      setStats(await api<Stats>("draw"));
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="hero">
      <div className="poster">
        <Wheel />
        <small>FIXIECRIT / 2027</small>
        <h1>
          РОЗЫГРЫШ
          <br />
          <em>СЛОТОВ</em>
        </h1>
        <p>5 слотов на участие в критериуме FIXIECRIT 2027</p>
      </div>
      <section className="card">
        <small className="live">
          {stats?.drawn ? "ПРИЁМ ЗАКРЫТ" : stats ? "ПРИЁМ ОТКРЫТ" : "ЗАГРУЗКА…"}{" "}
          · {stats?.total ?? "—"} В СПИСКЕ
        </small>
        {stats?.drawn ? (
          <>
            <h2>
              {stats.drawn === 5 ? "Розыгрыш завершён" : "Барабан уже крутится"}
            </h2>
            <p>Победителей выбрано {stats.drawn} из 5.</p>
          </>
        ) : joined ? (
          <div role="status">
            <h2>Ты в списке!</h2>
            <strong>@{joined}</strong>
            <p>
              Если выиграешь слот на критериум, организаторы напишут тебе в
              Telegram.
            </p>
          </div>
        ) : (
          <form onSubmit={join}>
            <h2>Выиграй слот на критериум</h2>
            <label>
              Логин в Telegram
              <input
                name="username"
                required
                placeholder="@username"
                maxLength={33}
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <button disabled={busy || !stats}>
              {busy ? "Отправляем…" : "Участвую"}
            </button>
            <p>
              Укажи свой @логин, без номера телефона. Он появится на барабане во
              время розыгрыша.
            </p>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
function Drum({ pool, target }: { pool: Row[]; target?: Row }) {
  const n = pool.length || 1,
    step = 360 / n;
  const index = pool.findIndex((r) => r.username === target?.username);
  const angle = index < 0 ? 0 : 1800 - index * step;
  return (
    <div className="drum">
      <svg
        viewBox="-200 -200 400 400"
        style={{
          transform: "rotate(" + angle + "deg)",
          transition: target
            ? "transform 4s cubic-bezier(.12,.62,.12,1)"
            : "none",
        }}
        aria-hidden="true"
      >
        <circle r="196" fill="#30332b" />
        {pool.map((r, i) => {
          const a = (step * Math.PI) / 360,
            x = 191 * Math.sin(a),
            y = -191 * Math.cos(a);
          return (
            <g key={r.username} transform={"rotate(" + i * step + ")"}>
              {n > 1 && (
                <path
                  d={`M0 0 L${-x} ${y} A191 191 0 0 1 ${x} ${y} Z`}
                  fill={i % 2 ? "#33392b" : "#21241f"}
                  stroke="#707565"
                  strokeWidth=".7"
                />
              )}
              {(n <= 60 || i % Math.ceil(n / 40) === 0) && (
                <text
                  transform="rotate(-90)"
                  x="181"
                  y="0"
                  dominantBaseline="middle"
                  textAnchor="end"
                  fontSize={Math.min(
                    15,
                    720 / Math.min(n, 60),
                    223 / (r.username.length + 1),
                  )}
                  fill={i % 2 ? "white" : "#c3ff20"}
                >
                  @{r.username}
                </text>
              )}
            </g>
          );
        })}
        <circle r="192" fill="none" stroke="#c3ff20" strokeWidth="4" />
      </svg>
      <b>{pool.length}</b>
    </div>
  );
}
function Admin() {
  const [rows, set] = useState<Row[] | null>();
  const [error, fail] = useState("");
  const [target, spin] = useState<Row>();
  const [busy, lock] = useState(false);
  const version = useRef(0);
  async function load() {
    const v = ++version.current;
    try {
      const data = await api<Row[]>("admin/draw");
      if (v === version.current) set(data);
    } catch (e) {
      if (v !== version.current) return;
      if (e instanceof Error && "status" in e && e.status === 401) set(null);
      else fail(message(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const active = !!rows && !busy && rows.filter((r) => r.place).length < 5;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [active]);
  const winners = (rows || []).filter((r) => r.place);
  const pool = (rows || []).filter((r) => !r.place);
  async function action(path: string, data: unknown) {
    if (busy) return;
    ++version.current;
    lock(true);
    fail("");
    try {
      const result = await api<Row>(
        path === "logout" ? "admin/action" : "admin/draw/spin",
        data,
      );
      if (path === "spin") {
        spin(result);
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            matchMedia("(prefers-reduced-motion: reduce)").matches ? 100 : 4100,
          ),
        );
        set([
          ...pool.filter((r) => r.username !== result.username),
          ...winners,
          result,
        ]);
        spin(undefined);
      } else set(null);
    } catch (e) {
      fail(message(e));
      await load();
    } finally {
      lock(false);
    }
  }
  const last = winners.at(-1);
  return (
    <main>
      {error && <p role="alert">{error}</p>}
      {rows === undefined ? (
        <p>Загрузка…</p>
      ) : rows === null ? (
        <form
          className="card login"
          onSubmit={async (e) => {
            e.preventDefault();
            fail("");
            lock(true);
            try {
              await api(
                "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              await load();
            } catch (e) {
              fail(message(e));
            } finally {
              lock(false);
            }
          }}
        >
          <h2>Вход организатора</h2>
          <label>
            Логин
            <input name="user" required autoComplete="username" />
          </label>
          <label>
            Пароль
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button disabled={busy}>Войти</button>
        </form>
      ) : (
        <>
          <div className="bar">
            <small>
              {last ? "ПРИЁМ ЗАКРЫТ" : "ПРИЁМ ОТКРЫТ"} · ВСЕГО {rows.length}
            </small>
            <button
              className="link"
              disabled={busy}
              onClick={() => action("logout", { action: "logout" })}
            >
              Выйти
            </button>
          </div>
          <div className="stage">
            <article>
              <Drum pool={pool} target={target} />
              <h2 aria-live="polite">
                {busy
                  ? "Выбираем…"
                  : last
                    ? "@" + last.username
                    : "Кому достанется слот?"}
              </h2>
              <button
                disabled={busy || rows.length < 5 || winners.length === 5}
                onClick={() => {
                  if (
                    last ||
                    confirm(
                      "Закрыть приём заявок и выбрать первого победителя?",
                    )
                  )
                    void action("spin", {
                      place: winners.length + 1,
                      total: rows.length,
                    });
                }}
              >
                {winners.length === 5
                  ? "Розыгрыш завершён"
                  : busy
                    ? "Барабан крутится…"
                    : "Крутить барабан"}
              </button>
              {!last && (
                <p>
                  {rows.length < 5 ? "Нужно минимум 5 участников. " : ""}Первое
                  вращение закроет приём заявок.
                </p>
              )}
            </article>
            <section className="card">
              <small>РЕЗУЛЬТАТЫ / {winners.length} ИЗ 5</small>
              <h2>Победители</h2>
              <p>5 слотов на участие в критериуме</p>
              {Array.from({ length: 5 }, (_, i) => (
                <div className="slot" key={i}>
                  <small>0{i + 1}</small>
                  {winners[i] ? "@" + winners[i].username : "—"}
                </div>
              ))}
              <details>
                <summary>На барабане · {pool.length}</summary>
                <div className="list">
                  {pool.map((r) => (
                    <div key={r.username}>@{r.username}</div>
                  ))}
                </div>
              </details>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
document.title = "FIXIECRIT 2027 — Розыгрыш 5 слотов на критериум";
createRoot(document.getElementById("root")!).render(
  <>
    <header>
      <a href="/">
        FIXIE<span>CRIT</span>
      </a>
      <small>
        2027 / {location.pathname.startsWith("/admin") ? "БАРАБАН" : "РОЗЫГРЫШ"}
      </small>
    </header>
    {/^\/admin\/draw\/?$/.test(location.pathname) ? <Admin /> : <Join />}
  </>,
);
