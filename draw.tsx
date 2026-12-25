import { Login, setupError } from "./Login";
import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect, type FormEvent } from "react";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/oswald/cyrillic-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/cyrillic-600.css";
import "./draw.css";
import { raceMap, raceRules } from "./raceInfo";

type Row = { username: string; place: number | null };
const phases = {
  draft: "ДО АНОНСА",
  scheduled: "СКОРО СТАРТ",
  open: "ПРИЁМ ОТКРЫТ",
  closed: "ПРИЁМ ЗАКРЫТ",
  drawing: "ПРИЁМ ЗАКРЫТ",
};
type Stats = {
  total: number;
  drawn: number;
  starts: string;
  ends: string;
  stream: string;
  phase: keyof typeof phases;
};
type Info = Stats & { revision: number; announced: number };
type Dashboard = { info: Info; rows: Row[] };
const day = (s: string) =>
  new Date(s).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
function period(s: Stats) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .formatRange(new Date(s.starts), new Date(s.ends))
    .replace(/\sг\.$/, "");
}
async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status === 503 && path.startsWith("admin/")
          ? setupError
          : res.status >= 500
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
  const [joined, setJoined] = useState(() => {
    try {
      return localStorage.getItem("fixiecrit-2027-draw") || "";
    } catch {
      return "";
    }
  });
  const [offline, network] = useState(false);
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () =>
      api<Stats>("draw")
        .then((s) => {
          setStats(s);
          network(false);
        })
        .catch(() => network(true));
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
      try {
        localStorage.setItem("fixiecrit-2027-draw", result.username);
      } catch {}
      void api<Stats>("draw")
        .then(setStats)
        .catch(() => network(true));
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="giveaway">
      <div className="intro">
        <Wheel />
        <h1>
          Розыгрыш <em>5 слотов</em>
        </h1>
        <p>Выиграй бесплатный старт на критериуме.</p>
      </div>
      <section className="entry" aria-label="Участие в розыгрыше">
        {!stats && !offline && <p>Загрузка…</p>}
        {stats && (
          <>
            {stats.phase === "draft" || stats.phase === "scheduled" ? (
              <>
                <h2>
                  {stats.phase === "draft"
                    ? "Заявки пока не принимаем"
                    : "Приём заявок с " + day(stats.starts)}
                </h2>
                <p>
                  {stats.phase === "draft"
                    ? "Планируем принимать заявки " +
                      period(stats) +
                      ". Форма появится здесь после анонса."
                    : "Форма откроется в 00:00 по времени Астаны."}
                </p>
              </>
            ) : stats.drawn ? (
              <>
                <h2>
                  {stats.drawn === 5 ? "Розыгрыш завершён" : "Розыгрыш идёт"}
                </h2>
                <p>Выбрано победителей: {stats.drawn} из 5.</p>
              </>
            ) : stats.phase === "closed" ? (
              <h2>Приём заявок завершён</h2>
            ) : joined ? (
              <div role="status">
                <h2>Ты в списке, @{joined}!</h2>
                <p>Проверь, что тебе можно написать в Telegram.</p>
              </div>
            ) : (
              <form onSubmit={join}>
                <label htmlFor="username">Логин в Telegram</label>
                <div className="entryRow">
                  <input
                    id="username"
                    name="username"
                    required
                    placeholder="@username"
                    maxLength={33}
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                  <button disabled={busy || offline}>
                    {busy ? "Отправляем…" : "Участвовать"}
                  </button>
                </div>
                <p>Один логин — один шанс. Аккаунт должен быть открытым.</p>
              </form>
            )}
            {stats.phase === "open" && (
              <p className="deadline">
                До 23:59 {day(stats.ends)} по Астане или до первого вращения
                барабана. В списке: {stats.total}.
              </p>
            )}
            {stats.stream ? (
              <a
                className="broadcast"
                href={stats.stream}
                rel="noopener noreferrer"
                target="_blank"
              >
                Смотреть трансляцию
              </a>
            ) : (
              stats.phase !== "draft" &&
              stats.drawn !== 5 && <p>Ссылка на эфир появится здесь.</p>
            )}
          </>
        )}
        {offline && (
          <p role="alert">Проверь соединение. Не удалось обновить данные.</p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      <div className="guide">
        <details>
          <summary>Как проходит розыгрыш?</summary>
          <p>
            Введи свой @username в Telegram и нажми «Участвовать». Оставь
            аккаунт открытым для сообщений.
          </p>
          {stats && (
            <p>
              {stats.phase === "draft"
                ? "Планируемый период приёма заявок"
                : "Период приёма заявок"}{" "}
              — {period(stats)}. Первое вращение барабана закрывает приём.
            </p>
          )}
          <p>
            В прямом эфире выберем пять победителей. Твой логин будет виден на
            барабане. Выиграть можно только один раз.{" "}
            {stats?.stream ? "" : "Ссылку на эфир опубликуем на этой странице."}
          </p>
          <p>
            Если выиграешь, организатор свяжется с тобой в Telegram по
            указанному логину.
          </p>
        </details>
        <details id="race">
          <summary>О гонке и локации</summary>
          <p>
            10 января 2027 года в 12:00 по Астане. Крытый паркинг на территории
            Назарбаев Университета.
          </p>
          <p>
            Кольцевая гонка на велосипедах с фиксированной передачей. Мужской и
            женский зачёты.
          </p>
          <a href={raceMap} target="_blank" rel="noopener noreferrer">
            Открыть в 2ГИС
          </a>
        </details>
        <details>
          <summary>Регламент гонки</summary>
          <ol>
            {raceRules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </details>
      </div>
    </main>
  );
}
function Announcement({
  info,
  refresh,
}: {
  info: Info;
  refresh: () => Promise<void>;
}) {
  const [notice, notify] = useState("");
  const [saving, save] = useState(false);
  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const announced = Number(form.get("announced"));
    if (
      announced !== info.announced &&
      !confirm(
        announced
          ? "Опубликовать анонс? В выбранные даты приём откроется автоматически."
          : "Приостановить приём и скрыть ссылку? Заявки сохранятся.",
      )
    )
      return;
    save(true);
    notify("");
    try {
      await api("admin/draw/settings", {
        starts: form.get("starts") || info.starts,
        ends: form.get("ends") || info.ends,
        stream: form.get("stream"),
        announced,
        revision: info.revision,
      });
      await refresh();
      notify("Настройки сохранены");
    } catch (e) {
      notify(message(e));
    } finally {
      save(false);
    }
  }
  return (
    <details className="announcement">
      <summary>Анонс, даты и трансляция</summary>
      <form onSubmit={publish} key={info.revision}>
        <div className="dates">
          <label>
            Начало · 00:00
            <input
              name="starts"
              type="date"
              required
              disabled={!!info.announced}
              defaultValue={info.starts}
            />
          </label>
          <label>
            Окончание · 23:59
            <input
              name="ends"
              type="date"
              required
              disabled={!!info.announced}
              defaultValue={info.ends}
            />
          </label>
        </div>
        <p>
          Время Астаны.{" "}
          {info.announced
            ? "Чтобы изменить даты, сначала снимите анонс."
            : "До публикации анонса участие заблокировано."}
        </p>
        <label>
          Ссылка на трансляцию (можно добавить позже)
          <input
            type="url"
            name="stream"
            placeholder="https://"
            defaultValue={info.stream}
            maxLength={1500}
          />
        </label>
        {!info.drawn && (
          <label className="publish">
            <input
              type="checkbox"
              name="announced"
              value="1"
              defaultChecked={!!info.announced}
            />{" "}
            Опубликовать анонс и принимать заявки в указанные даты
          </label>
        )}
        {info.drawn > 0 && <input type="hidden" name="announced" value="1" />}
        <button disabled={saving}>
          {saving ? "Сохраняем…" : "Сохранить настройки"}
        </button>
      </form>
      {notice && <p role="status">{notice}</p>}
    </details>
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
  const [info, configure] = useState<Info>();
  function accept(data: Dashboard) {
    set(data.rows);
    configure(data.info);
  }
  const [target, spin] = useState<Row>();
  const [busy, lock] = useState(false);
  const version = useRef(0);
  async function load() {
    const v = ++version.current;
    try {
      const data = await api<Dashboard>("admin/draw");
      if (v === version.current) accept(data);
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
        error ? (
          <button onClick={() => location.reload()}>Повторить</button>
        ) : (
          <p>Загрузка…</p>
        )
      ) : rows === null ? (
        <Login<Dashboard>
          path="draw"
          onSuccess={(rows) => {
            fail("");
            accept(rows);
          }}
        />
      ) : (
        <>
          <div className="bar">
            <a className="back" href="/admin">
              ← Панель
            </a>
            <small>
              {last ? "ПРИЁМ ЗАКРЫТ" : info && phases[info.phase]} · ВСЕГО{" "}
              {rows.length}
            </small>
            <button
              className="link"
              disabled={busy}
              onClick={() => action("logout", { action: "logout" })}
            >
              Выйти
            </button>
          </div>
          {info && (
            <Announcement
              info={{ ...info, drawn: winners.length }}
              refresh={load}
            />
          )}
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
                disabled={
                  busy ||
                  rows.length < 5 ||
                  winners.length === 5 ||
                  !info?.announced ||
                  info.phase === "scheduled"
                }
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
const isAdmin = /^\/admin\/draw\/?$/.test(location.pathname);
createRoot(document.getElementById("root")!).render(
  isAdmin ? (
    <>
      <header>
        <a href="/draw">
          FIXIE<span>CRIT</span>
        </a>
        <small>2027 / БАРАБАН</small>
      </header>
      <Admin />
    </>
  ) : (
    <div className="publicDraw">
      <header>
        <a href="/draw">FIXIECRIT 2027</a>
        <div>Астана, 10 января</div>
      </header>
      <Join />
    </div>
  ),
);
