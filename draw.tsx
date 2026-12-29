import {
  startNotice,
  freeSlots,
  prizeSlots,
  category,
  joinLabel,
} from "./drawRules";
import { DrawGuide } from "./DrawGuide";
import { api } from "./shared";
import { Login } from "./Login";
import { createRoot } from "react-dom/client";
import { useState, useEffect, type FormEvent } from "react";
import { raceMap, raceRules } from "./raceInfo";
import "./draw.css";
const admin = location.pathname.startsWith("/admin/");
const results = location.pathname.includes("/results");
const test = /^#[a-f0-9]{32}$/.test(location.hash)
  ? location.hash.slice(1)
  : "";
const suffix = test ? "#" + test : "";
const status = {
  draft: "Ждём анонса",
  scheduled: "Скоро старт",
  open: "Приём открыт",
  closed: "Приём завершён",
};
const answers = {
  waiting: "Ждём ответа",
  yes: "Участие подтверждено",
  no: "Отказ",
  expired: "Время истекло",
  reserve_closed: "Резерв · завершён",
};
type Info = {
  phase: keyof typeof status;
  starts?: number;
  ends: number;
  confirmUntil?: number;
  revision: number;
  stream: string;
  rows?: {
    place: number;
    username: string;
    joined: number;
    uid?: number;
    prize: string;
    state: keyof typeof answers;
    deadline: number | null;
    answered: number | null;
  }[];
};
const local = (n: number) => new Date(n + 18000000).toISOString().slice(0, 16);
const date = (n: number) =>
  new Date(n).toLocaleString("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "numeric",
    month: "long",
    year: "numeric",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });
const clock = (n: number) => new Date(n + 18000000).toISOString().slice(11, 23);
function Log({ info }: { info: Info }) {
  const [query, filter] = useState("");
  if (!info.rows)
    return (
      <section>
        <h2>Результаты ещё не опубликованы</h2>
        <p>Очередь появится после закрытия приёма заявок.</p>
      </section>
    );
  return (
    <section>
      <div className="line">
        <h2>Очередь · {info.rows.length}</h2>
        <input
          aria-label="Поиск по номеру"
          placeholder="Номер заявки"
          inputMode="numeric"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <p>Время Астаны · Порядок регистрации сохраняется при отказах.</p>
      {info.rows
        .filter((t) => !query || String(t.place) === query)
        .map((t) => (
          <div className="ticket" key={t.place}>
            <b>#{t.place}</b>
            <div>
              {t.username === "Без логина" ? "Без логина" : "@" + t.username}
              {admin && <small>ID {t.uid}</small>}
            </div>
            <time>
              {local(t.joined).slice(5, 10).split("-").reverse().join(".")} ·{" "}
              {clock(t.joined)}
            </time>
            <strong>
              {t.prize}
              {(t.prize === "Бесплатно" && t.place > freeSlots) ||
              (t.prize === "−50%" && t.place > prizeSlots)
                ? " ↑"
                : ""}
            </strong>
            <div>
              {t.state === "waiting" && !t.deadline
                ? info.phase === "closed"
                  ? "В очереди"
                  : "Принято"
                : answers[t.state]}
              {t.state === "waiting" && t.deadline && (
                <small>до {clock(t.deadline).slice(0, 8)}</small>
              )}
              {admin && t.answered && <small>{date(t.answered)}</small>}
            </div>
          </div>
        ))}
      {!info.rows.length && <p>Заявок пока нет.</p>}
    </section>
  );
}
function Settings({ info, reload }: { info: Info; reload: () => void }) {
  const [note, set] = useState(""),
    [link, show] = useState("");
  const locked = ["open", "closed"].includes(info.phase);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const stamp = (k: string) => Date.parse(f.get(k) + ":00+05:00");
    const published = Number(f.has("visible"));
    if (
      published &&
      info.phase === "draft" &&
      !confirm(
        "Опубликовать розыгрыш? Бот сообщит о старте при открытии приёма.",
      )
    )
      return;
    try {
      await api("admin/draw/settings", {
        starts: stamp("starts"),
        ends: stamp("ends"),
        published,
        revision: info.revision,
        stream: f.get("stream"),
      });
      set("Сохранено");
      reload();
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <section>
      <h2>Период приёма</h2>
      <form onSubmit={submit} key={info.revision}>
        <div className="pair">
          <label>
            Начало · Астана
            <input
              name="starts"
              type="datetime-local"
              required
              readOnly={locked}
              defaultValue={local(info.starts!)}
            />
          </label>
          <label>
            Закрытие и публикация
            <input
              name="ends"
              required
              type="datetime-local"
              readOnly={locked}
              defaultValue={local(info.ends)}
            />
          </label>
        </div>
        <label>
          Ссылка на эфир
          <input
            type="url"
            name="stream"
            defaultValue={info.stream}
            placeholder="https://"
          />
        </label>
        <label>
          <input
            type="checkbox"
            disabled={locked}
            name="visible"
            defaultChecked={info.phase !== "draft"}
          />
          {locked && <input type="hidden" name="visible" />}Опубликовать
          розыгрыш
        </label>
        <button>Сохранить</button> {note}
      </form>
      <button
        className="link"
        onClick={async () => {
          try {
            show(await api<string>("admin/draw/test", {}));
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        Создать закрытый тест
      </button>
      {link && (
        <p>
          <a href={"/draw#" + link}>Открыть тестовую страницу ↗</a> · 1 заявка,
          вход в течение 30 минут. Данные удалятся через час.
        </p>
      )}
    </section>
  );
}
function Page() {
  const [info, update] = useState<Info>(),
    [error, fail] = useState(""),
    [login, auth] = useState(false);
  async function load() {
    try {
      update(
        await api<Info>(
          admin ? "admin/draw" : "draw" + (test ? "?test=" + test : ""),
        ),
      );
      fail("");
    } catch (e) {
      if (admin && (e as { status?: number }).status === 401) {
        auth(true);
        update(undefined);
      } else fail((e as Error).message);
    }
  }
  useEffect(() => {
    if (login) return;
    void load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [login]);
  useEffect(() => {
    const at =
      info?.phase === "scheduled"
        ? info.starts
        : info?.phase === "open"
          ? info.ends
          : null;
    if (!at) return;
    const delay = at - Date.now();
    if (delay < 0 || delay > 2147483000) return;
    const timer = setTimeout(load, delay + 50);
    return () => clearTimeout(timer);
  }, [info?.phase, info?.starts, info?.ends]);
  if (login)
    return (
      <main>
        <Login<Info>
          path="draw"
          onSuccess={(data) => {
            update(data);
            auth(false);
          }}
        />
      </main>
    );
  const closed = info?.phase === "closed";
  return (
    <main>
      <header>
        <a className="brand" href="/">
          FIXIECRIT <i>2027</i>
        </a>
        <a
          href={
            admin
              ? "/admin"
              : results
                ? "/draw" + suffix
                : "/draw/results" + suffix
          }
        >
          {admin ? "← В админку" : results ? "← Розыгрыш" : "Результаты ↗"}
        </a>
      </header>
      {test && <aside>Закрытый тест · данные удалятся автоматически</aside>}
      {error && <p role="alert">{error}</p>}
      {!info && !error && <p>Загрузка…</p>}
      {info && !(test && error) && (
        <>
          <article className="drawCover">
            <small>АСТАНА　 /　 10 ЯНВАРЯ 2027</small>
            <h1>
              {admin ? (
                "Управление"
              ) : results ? (
                "Результаты"
              ) : (
                <>
                  Розыгрыш
                  <br />
                  <em>слотов</em>
                </>
              )}
            </h1>
          </article>
          <h2 className="drawCategory">{category} · Только для девушек</h2>
          <div className="pair awards">
            <div>
              <b>01–{String(freeSlots).padStart(2, "0")}</b>Бесплатный лот
            </div>
            <div>
              <b>
                {String(freeSlots + 1).padStart(2, "0")}–
                {String(prizeSlots).padStart(2, "0")}
              </b>
              Лот со скидкой 50%
            </div>
          </div>
          <section className="action" aria-live="polite">
            <div>
              <h2>{status[info.phase]}</h2>
              <p>
                {info.phase === "draft"
                  ? "Даты приёма объявим здесь."
                  : !info.starts
                    ? "Время старта будет объявлено в боте. Итоги — " +
                      date(info.ends) +
                      " по Астане."
                    : date(info.starts) + " — " + date(info.ends) + " · Астана"}
              </p>
            </div>
            {!admin &&
              !test &&
              !error &&
              (info.phase === "draft" || info.phase === "scheduled") && (
                <a className="btn" href="https://t.me/qfgcritbot?start=notify">
                  Напомнить о старте
                </a>
              )}
            {!admin && !error && info.phase === "open" && (
              <a
                className="btn"
                href={
                  "https://t.me/qfgcritbot?start=" +
                  (test ? "t" + test : "join")
                }
              >
                Участвовать в Telegram
              </a>
            )}
            {!admin && closed && (
              <a className="btn" href="https://t.me/qfgcritbot?start=status">
                Проверить результат
              </a>
            )}
            {!admin && closed && !results && (
              <a href={"/draw/results" + suffix}>Смотреть результаты →</a>
            )}
            {info.stream && (
              <a href={info.stream} rel="noreferrer" target="_blank">
                Смотреть эфир ↗
              </a>
            )}
          </section>
          {!admin && !test && (
            <p className="drawNotice" role="status">
              {closed
                ? info.confirmUntil && Date.now() >= info.confirmUntil
                  ? "Розыгрыш завершён. Итоговый список участниц опубликован."
                  : "Результаты опубликованы. Проверь сообщения бота. На подтверждение места даётся 15 минут." +
                    (info.confirmUntil ? " Подтверждение завершится " + date(info.confirmUntil) + " по Астане." : "")
                : info.phase === "open"
                  ? "Приём открыт! Нажми «" +
                    joinLabel +
                    "» в чате с ботом, чтобы подать заявку."
                  : startNotice + " Подписка не даёт места в очереди."}
            </p>
          )}
          {admin && <Settings info={info} reload={load} />}
          {(results || admin) && <Log info={info} />}
          {!admin && (
            <section className="rules">
              <DrawGuide />
              <details>
                <summary>Гонка и регламент</summary>
                <p>
                  10 января в 12:00 · Крытый паркинг Назарбаев Университета ·{" "}
                  <a href={raceMap}>Карта</a>
                </p>
                <ol>
                  {raceRules.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ol>
              </details>
            </section>
          )}
        </>
      )}
    </main>
  );
}
document.title =
  (results ? "Результаты" : "Розыгрыш") +
  " · " +
  category +
  " · FIXIECRIT 2027";
createRoot(document.getElementById("root")!).render(<Page />);
