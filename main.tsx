import { Sponsors } from "./Sponsors";
import { Participants } from "./Roster";
import { Admin } from "./Admin";
import { api, money, labels, type Entry, type Info } from "./shared";
import { createRoot } from "react-dom/client";
import { useState, useEffect, type FormEvent } from "react";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/oswald/cyrillic-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/cyrillic-600.css";
import "./style.css";
import { races, fee, total } from "./races";

const raceStart = Date.parse("2027-01-10T12:00:00+05:00");
const dayEnd = Date.parse("2027-01-11T00:00:00+05:00");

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
      <small>{now < dayEnd ? "ГОНКА СТАРТОВАЛА" : "ГОНКА ЗАВЕРШЕНА"}</small>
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
      <div>ДО СТАРТА</div>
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

function Wheel() {
  return (
    <svg viewBox="-250 -250 500 500" aria-hidden="true">
      <g className="spokes">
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
      </g>
    </svg>
  );
}
function Upload({ token }: { token: string }) {
  return (
    <>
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
    </>
  );
}
async function submit(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const form = e.currentTarget;
  const btn = form.querySelector("button[type=submit],button:not([type])")!;
  btn.setAttribute("disabled", "");
  try {
    const data = new FormData(form);
    const { token } = await api("entry", data);
    try {
      localStorage.setItem("lastEntry", token);
    } catch {}
    location.replace("/status#" + token);
    if (location.pathname === "/status") location.reload();
  } catch (err) {
    alert(err);
    btn.removeAttribute("disabled");
  }
}
function savedToken() {
  try {
    return localStorage.getItem("lastEntry");
  } catch {
    return null;
  }
}
const tg = "https://t.me/degradaationn";
const map = "https://go.2gis.com/Vt7UH";
function Home() {
  const [info, set] = useState<Info>(),
    [ids, choose] = useState<number[]>([]),
    [error, fail] = useState(false);

  useEffect(() => {
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    api("event")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <>
      <header className="raceHeader">
        <b>
          FIXIE<span>CRIT</span> 2027
        </b>
        <nav>
          <a href="#rules">Регламент</a>
          <a href="#join">Участие</a>
          <a href="#participants">Участники</a>
          <a href="#sponsors">Спонсоры</a>
        </nav>
      </header>
      <section className="hero">
        <Wheel />
        <article>
          <small>FIXED GEAR ONLY</small>
          <h1>
            FIXIE<span>CRIT</span> 2027
          </h1>
          <h2>10 ЯНВАРЯ · 12:00 · АСТАНА</h2>
          <p>
            Крытый паркинг на территории
            <br />
            Назарбаев Университета
          </p>
          {info?.venue && <p>{info.venue}</p>}
          <Countdown />
          <div className="heroLinks">
            <a className="btn" href={info?.open ? "#join" : tg}>
              {info?.open ? "Зарегистрироваться" : "Записаться в Telegram ↗"}
            </a>
            <a
              className="mapLink"
              href={map}
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть в 2ГИС ↗
            </a>
          </div>
        </article>
      </section>
      <aside>ПРИЗОВОЙ ФОНД　/　СВЫШЕ 500 000 ₸</aside>
      <main className="event">
        <section id="rules">
          <small>01 / ДОПУСК</small>
          <h2>РЕГЛАМЕНТ</h2>
          <ol className="rulesList">
            {[
              "Шлем обязателен на протяжении всей гонки.",
              "Руль — только «баран».",
              "Перед стартом проверь исправность велосипеда, натяжение цепи, высоту седла, крепления и затяжку болтов.",
              "Только фиксированная передача. Передаточное число — меньше 2,8.",
              "Лежаки, крылья и другие аксессуары, которые увеличивают габариты велосипеда или дают преимущество, запрещены. Камеры разрешены.",
              "На старт выходи с чистым велосипедом.",
              "Не толкай соперников, не врезайся в них намеренно и не создавай опасных ситуаций.",
              "Если почувствуешь себя плохо, обязательно обратись к медику.",
            ].map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </section>
        <section id="join">
          <small>02 / УЧАСТИЕ</small>
          <h2>ДИСЦИПЛИНЫ</h2>
          <div className="fees">
            <div>
              <h3>Критериум · М / Ж</h3>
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
              <a className="btn" href={tg}>
                Написать @degradaationn ↗
              </a>
            </div>
          ) : (
            <>
              <p>Отметь, где будешь участвовать.</p>
              <form onSubmit={submit}>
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
              </form>
            </>
          )}
        </section>
        <Participants />
        <Sponsors />
      </main>
      <footer className="raceFooter">
        <b>FIXIECRIT · АСТАНА · 10.01.27</b>
        <a href={map} target="_blank" rel="noopener noreferrer">
          Локация в 2ГИС ↗
        </a>
        <a href={tg}>@degradaationn ↗</a>
      </footer>
    </>
  );
}
function Status() {
  const [row, set] = useState<Entry>(),
    [error, fail] = useState("");
  useEffect(() => {
    api("status")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  return (
    <section>
      <a href="/">FIXIECRIT 2027</a>
      {row ? (
        <>
          <h2>
            №{row.id} / {labels[row.status]}
          </h2>
          <p>
            {row.races} · {money(row.amount)}
          </p>
          <p>
            Сохраните личную ссылку для проверки статуса. Не передавайте её
            другим.
          </p>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(location.href)
                .then(() => alert("Скопировано"))
            }
          >
            Скопировать ссылку
          </button>{" "}
          <button onClick={() => location.reload()}>Обновить</button>
          {row.status === "pay" && (
            <div className="payment">
              {row.phone ? (
                <>
                  <small>ПЕРЕВОД KASPI</small>
                  <h2>{money(row.amount)}</h2>
                  <p>Получатель · {row.receiver}</p>
                  <strong>{row.phone}</strong>{" "}
                  <button
                    onClick={() =>
                      navigator.clipboard
                        .writeText(row.phone)
                        .then(() => alert("Скопировано"))
                    }
                  >
                    Копировать
                  </button>
                  <p>Проверь сумму и получателя, затем прикрепи чек.</p>
                </>
              ) : (
                <p>Реквизиты недоступны. Свяжись с организатором.</p>
              )}
            </div>
          )}
          {(row.status === "retry" || row.status === "pay") && (
            <form onSubmit={submit}>
              <p>{row.reason}</p>
              <Upload token={location.hash.slice(1)} />
            </form>
          )}
        </>
      ) : (
        error || "Загрузка…"
      )}
    </section>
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
