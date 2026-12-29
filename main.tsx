import {
  raceRules,
  raceMap,
  raceStart,
  dayEnd,
  organizer as tg,
} from "./raceInfo";
import { Sponsors } from "./Sponsors";
import { Admin } from "./Admin";
import {
  api,
  money,
  labels,
  type ApplicationStatus,
  type Info,
} from "./shared";
import { createRoot } from "react-dom/client";
import { useState, useEffect, type FormEvent } from "react";
import "./style.css";
import { races, fee, total } from "./races";

function Countdown() {
  const [now, setNow] = useState(Date.now);
  const interval = now < raceStart ? 1000 : now < dayEnd ? 60000 : 0;
  useEffect(() => {
    if (!interval) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, interval);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [interval]);
  if (now >= raceStart)
    return (
      <small>{now < dayEnd ? "Гонка стартовала" : "Гонка завершена"}</small>
    );
  const left = Math.ceil((raceStart - now) / 1000);
  const values = [
    Math.floor(left / 86400),
    Math.floor(left / 3600) % 24,
    Math.floor(left / 60) % 60,
    left % 60,
  ];
  return (
    <div
      className="countdown"
      role="timer"
      aria-label="До старта гонки по времени Астаны"
    >
      <div>До старта</div>
      <div className="digitsRow">
        {["дни", "часы", "минуты", "секунды"].map((unit, i) => (
          <div key={unit}>
            <b key={values[i]}>{String(values[i]).padStart(2, "0")}</b>
            {unit}
          </div>
        ))}
      </div>
    </div>
  );
}

function EntryForm({
  children,
  receipt = false,
}: {
  children: React.ReactNode;
  receipt?: boolean;
}) {
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    lock(true);
    fail("");
    try {
      const { token } = await api<{ token: string }>(
        "entry",
        new FormData(e.currentTarget),
      );
      try {
        localStorage.setItem("lastEntry", token);
      } catch {}
      if (receipt) location.reload();
      else location.replace("/status#" + token);
    } catch (err) {
      fail(err instanceof Error ? err.message : "Не удалось отправить заявку.");
      lock(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>{children}</fieldset>
      {busy && <p role="status">Отправляем…</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
function savedToken() {
  try {
    return localStorage.getItem("lastEntry");
  } catch {
    return null;
  }
}

function Home() {
  const [info, set] = useState<Info>(),
    [ids, choose] = useState<number[]>([]),
    [error, fail] = useState(false);

  useEffect(() => {
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    api<Info>("event")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <>
      <header className="raceHeader">
        <a className="wordmark" href="/">
          FIXIECRIT <em>2027</em>
        </a>
        <a className="drawShortcut" href="/draw">
          Розыгрыш ↗
        </a>
        <nav>
          <a href="#rules">Регламент</a>
          <a href="#join">Участие</a>
          <a className="drawNav" href="/draw">
            Розыгрыш
          </a>
          <a href="#sponsors">Спонсоры</a>
        </nav>
      </header>
      <section className="hero">
        <a
          className="cover"
          href="/poster.webp"
          target="_blank"
          rel="noreferrer"
          aria-label="Открыть афишу FIXIECRIT"
        >
          <img src="/poster.webp" alt="FIXIECRIT" fetchPriority="high" />
        </a>
        <article>
          <h1>
            Критериум <em>Астана</em>
          </h1>
          <h2>10 января 2027 года, 12:00</h2>
          <p>
            Крытый паркинг на территории
            <br />
            Назарбаев Университета
          </p>
          {info?.venue && <p>{info.venue}</p>}
          <Countdown />
          <div className="heroLinks">
            <a className="btn" href={info?.open ? "#join" : tg}>
              {info?.open ? "Зарегистрироваться" : "Записаться в Telegram"}
            </a>
            <a
              className="mapLink"
              href={raceMap}
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть в 2ГИС
            </a>
          </div>
        </article>
      </section>
      <aside>
        Общий призовой фонд <strong>1 500 000 ₸</strong>
      </aside>
      <main className="event">
        <section id="rules">
          <h2>Регламент</h2>
          <ol className="rulesList">
            {raceRules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </section>
        <section id="join">
          <h2>Участие</h2>
          <div className="fees">
            <div>
              <h3>Критериум М / Ж</h3>
              <strong>4 000 ₸</strong>
              <p>FGFS и трек-стенд входят в стоимость.</p>
            </div>
            <div>
              <h3>FGFS + трек-стенд</h3>
              <strong>3 000 ₸</strong>
              <p>За одну или обе дисциплины без критериума.</p>
            </div>
          </div>
          {savedToken() && (
            <p>
              <a href={"/status#" + savedToken()}>Моя последняя заявка</a>
            </p>
          )}
          {!info ? (
            <p>
              {error
                ? "Не удалось загрузить форму. Свяжись с организатором."
                : "Загрузка…"}
            </p>
          ) : !info.open ? (
            <div className="signUp">
              <h3>Запись в Telegram</h3>
              <p>
                Напиши организатору, в каких дисциплинах хочешь участвовать.
              </p>
              <a className="contact" href={tg}>
                Написать @degradaationn
              </a>
            </div>
          ) : (
            <>
              <p>Отметь, где будешь участвовать.</p>
              <EntryForm>
                {races.map((r, i) => (
                  <label className="line" key={r}>
                    <input
                      type="checkbox"
                      name="race"
                      value={i}
                      checked={ids.includes(i)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...ids.filter((j) => j > 1 || i > 1), i]
                            : ids.filter((j) => j !== i),
                        )
                      }
                    />
                    {r}
                    <strong>
                      {i > 1 && ids.some((j) => j < 2)
                        ? "Бесплатно"
                        : money(fee(i))}
                    </strong>
                  </label>
                ))}
                {ids.length === 0 ? (
                  <p>Выберите одну или несколько дисциплин</p>
                ) : (
                  <>
                    <h2 aria-live="polite">Итого {money(total(ids))}</h2>
                    <p>
                      После отправки откроется личная страница с реквизитами для
                      оплаты.
                    </p>
                    <h3>Анкета участника</h3>
                    <label>
                      Имя и фамилия
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={90}
                      />
                    </label>
                    <label>
                      Телефон
                      <input
                        type="tel"
                        name="phone"
                        placeholder="+7 700 000 00 00"
                        required
                        pattern="[+]?[78]( *[0-9]){10}"
                      />
                    </label>
                    <label>
                      Город (необязательно)
                      <input
                        name="city"
                        autoComplete="address-level2"
                        maxLength={80}
                      />
                    </label>
                    <label>
                      <input type="checkbox" name="agree" required />
                      Согласен на обработку данных и чека организаторами для
                      регистрации и сверки оплаты
                    </label>
                    <button>Создать заявку</button>
                  </>
                )}
              </EntryForm>
            </>
          )}
        </section>
        <section className="wide audience">
          <div>
            <h2>
              Зрителям <em>вход свободный</em>
            </h2>
            <p>
              Приходи поддержать гонщиков. Среди зрителей разыграем призы в день
              гонки.
            </p>
            <a href="/spectators.webp" target="_blank" rel="noreferrer">
              Афиша для зрителей ↗
            </a>
          </div>
          <div>
            <h2>
              Розыгрыш <em>слотов</em>
            </h2>
            <p>
              Первые пять участников стартуют бесплатно, следующие пять получат
              скидку 50%.
            </p>
            <a href="/draw">Условия и результаты →</a>
          </div>
        </section>
        <Sponsors />
      </main>
      <footer className="raceFooter">
        <b>FIXIECRIT 2027</b>
        <a href={raceMap} target="_blank" rel="noopener noreferrer">
          Локация в 2ГИС
        </a>
        <a href={tg}>@degradaationn</a>
      </footer>
    </>
  );
}

function Copy({ text, label }: { text: string; label: string }) {
  const [feedback, tell] = useState("");
  return (
    <button
      type="button"
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          tell("Скопировано");
        } catch {
          prompt("Скопируй текст", text);
        }
      }}
      aria-live="polite"
    >
      {feedback || label}
    </button>
  );
}
function Status() {
  const [row, set] = useState<ApplicationStatus>();
  const [error, fail] = useState("");
  const token = location.hash.slice(1);
  useEffect(() => {
    if (!token) return;
    api<ApplicationStatus>("status")
      .then(set)
      .catch((e) => fail(e.message));
  }, [token]);
  return (
    <main className="statusPage">
      <header>
        <a href="/" className="wordmark">
          FIXIECRIT 2027
        </a>
        <a href={tg}>Организатор</a>
      </header>
      {!token || error ? (
        <section>
          <h1>Заявка недоступна</h1>
          <p>
            {error ||
              "Открой личную ссылку, которую ты получил после регистрации."}
          </p>
          <p>
            Если потерял ссылку, <a href={tg}>напиши организатору</a>.
          </p>
        </section>
      ) : !row ? (
        <p>Загрузка…</p>
      ) : (
        <>
          <section>
            <div className="summaryRow">
              <span>Заявка №{row.id}</span>
              <button className="link" onClick={() => location.reload()}>
                Обновить
              </button>
            </div>
            <h1>{labels[row.status]}</h1>
            <p>
              {row.races} · {money(row.amount)}
            </p>
            {row.status === "waiting" && (
              <p>
                Чек отправлен. Организатор проверит оплату, и статус обновится
                здесь.
              </p>
            )}
            {row.status === "ok" && (
              <p>
                Твой стартовый номер — {row.id}. Ждём тебя 10 января в 12:00 в
                Астане.{" "}
                <a href={raceMap} target="_blank" rel="noopener noreferrer">
                  Открыть в 2ГИС
                </a>
              </p>
            )}
            {row.status === "pay" &&
              (row.phone ? (
                <div className="payment">
                  <h3>Перевод Kaspi</h3>
                  <p>Получатель · {row.receiver}</p>
                  <div className="summaryRow">
                    <strong>{row.phone}</strong>
                    <Copy text={row.phone} label="Скопировать номер" />
                  </div>
                  <p>Проверь сумму и получателя перед переводом.</p>
                </div>
              ) : (
                <p>Реквизиты недоступны. Свяжись с организатором.</p>
              ))}
            {row.status === "retry" && <p role="alert">{row.reason}</p>}
            {(row.status === "retry" || row.status === "pay") && (
              <EntryForm receipt>
                <input type="hidden" name="token" value={token} />
                <label>
                  Чек · PDF, JPG или PNG до 5 МБ
                  <input
                    name="receipt"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    required
                  />
                </label>
                <button>Отправить чек</button>
              </EntryForm>
            )}
          </section>
          <section>
            <h3>Личная ссылка</h3>
            <p>
              Сохрани её, чтобы вернуться к заявке. Не передавай ссылку другим.
            </p>
            <Copy text={location.href} label="Скопировать ссылку" />
          </section>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  /^\/admin\/?$/.test(location.pathname) ? (
    <Admin />
  ) : location.pathname === "/status" ? (
    <Status />
  ) : (
    <Home />
  ),
);
