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
function Home() {
  const [info, set] = useState<Info>(),
    [ids, choose] = useState<number[]>([]),
    [error, fail] = useState(false);

  useEffect(() => {
    api("event")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <>
      <header>
        <b>
          FIXIE<span>CRIT</span> 2027
        </b>
        <a href="/draw">Розыгрыш слотов</a>
        <a href="#rules">Регламент</a>
        <a href="#join">Заявка</a>
      </header>
      <section className="hero">
        <Wheel />
        <article>
          <small>FIXED GEAR ONLY</small>
          <h1>
            FIXIE<span>CRIT</span> 2027
          </h1>
          <h2>10 ЯНВАРЯ</h2>
          <p>Крытый паркинг · {info?.venue || "Место и время объявим позже"}</p>
          <a className="btn" href="#join">
            {info?.open ? "Зарегистрироваться" : "Условия участия"}
          </a>
        </article>
      </section>
      <aside>ПРИЗОВОЙ ФОНД　/　СВЫШЕ 500 000 ₸</aside>
      <main>
        <section id="rules">
          <small>01 / ДОПУСК</small>
          <h2>НА СТАРТЕ</h2>
          {[
            "Фиксированная передача",
            "Шлем и руль-баран",
            "Передаточное число < 2,8",
          ].map((x) => (
            <p className="line" key={x}>
              {x}
            </p>
          ))}
        </section>
        <section id="join">
          {savedToken() && (
            <p>
              <a href={"/status#" + savedToken()}>Моя последняя заявка</a>
            </p>
          )}
          <small>02 / РЕГИСТРАЦИЯ</small>
          <h2>ДИСЦИПЛИНЫ</h2>
          <p>
            Критериум — 4 000 ₸. FGFS и трекстенд входят бесплатно. Отметь, где
            будешь участвовать. Без критериума — 3 000 ₸ за одну или обе
            дисциплины.
          </p>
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
            {!info ? (
              <p>
                {error ? "Ошибка загрузки. Обновите страницу." : "Загрузка…"}
              </p>
            ) : !info.open ? (
              <p>Регистрация закрыта</p>
            ) : ids.length === 0 ? (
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
                  <input name="name" required minLength={2} maxLength={90} />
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
        </section>
      </main>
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
