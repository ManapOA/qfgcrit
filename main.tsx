import { createRoot } from "react-dom/client";
import { useState, useEffect, type FormEvent } from "react";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/oswald/cyrillic-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/cyrillic-600.css";
import "./style.css";
import { races, fee, total } from "./races";
type Entry = {
  id: number;
  name: string;
  phone: string;
  team: string;
  races: string;
  amount: number;
  status: string;
  reason: string;
  present: number;
};
type Info = { open: boolean; venue: string; phone: string; receiver: string };
const labels: Record<string, string> = {
  waiting: "На проверке",
  ok: "Подтверждено",
  retry: "Нужен новый чек",
};
const money = (n: number) => n.toLocaleString("ru-RU") + " ₸";
async function api(path: string, body?: unknown): Promise<any> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: path === "status" ? { "X-Token": location.hash.slice(1) } : {},
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(res.status >= 500 ? "Сервис недоступен" : await res.text());
  return res.json();
}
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
function Upload({ token }: { token?: string }) {
  return (
    <>
      <input type="hidden" name="token" value={token || ""} />
      <label>
        Чек · PDF, JPG или PNG до 5 МБ
        <input
          name="receipt"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          required
        />
      </label>
      <button>Отправить {token ? "чек" : "заявку"}</button>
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
    location.replace("/status#" + token);
    if (location.pathname === "/status") location.reload();
  } catch (err) {
    alert(err);
    btn.removeAttribute("disabled");
  }
}
const demo = new URLSearchParams(location.search).get("test") === "1";
function Home() {
  const [done, finish] = useState(false);
  const [info, set] = useState<Info>(),
    [ids, choose] = useState<number[]>([]),
    [error, fail] = useState(false);
  useEffect(() => {
    if (demo) {
      set({ open: true, phone: "", receiver: "", venue: "" });
      return;
    }
    api("event")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <>
      {demo && <aside>ТЕСТ · БЕЗ ОПЛАТЫ И СОХРАНЕНИЯ</aside>}
      <header>
        <b>
          QFG<span>//</span>CRIT
        </b>
        <a href="#rules">Регламент</a>
        <a href="#join">Заявка</a>
      </header>
      <section className="hero">
        <Wheel />
        <article>
          <small>01 / 2027　 •　 FIXED GEAR ONLY</small>
          <h1>
            QFG<span>CRIT</span>
          </h1>
          <h2>10 ЯНВАРЯ　/　2027</h2>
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
          <small>02 / РЕГИСТРАЦИЯ</small>
          <h2>ДИСЦИПЛИНЫ</h2>
          <p>
            FGFS и трекстенд — 3 000 ₸ за одну или обе дисциплины. Вместе с
            критериумом — 7 000 ₸.
          </p>
          {demo && (
            <p>
              Тестовая регистрация. Используй вымышленные данные и любой
              тестовый скриншот. Данные останутся на устройстве.
            </p>
          )}
          {done ? (
            <div role="status">
              <h2>Тест пройден</h2>
              <p>
                {ids.map((i) => races[i]).join(", ")} · {money(total(ids))}
              </p>
              <p>
                В реальной регистрации заявка ушла бы на проверку. Сейчас ничего
                не отправлено.
              </p>
              <button
                onClick={() => {
                  choose([]);
                  finish(false);
                }}
              >
                Повторить тест
              </button>
            </div>
          ) : (
            <form
              onSubmit={
                demo
                  ? (e) => {
                      e.preventDefault();
                      const file = new FormData(e.currentTarget).get("receipt");
                      if (
                        !(file instanceof File) ||
                        file.size > 5242880 ||
                        ![
                          "image/jpeg",
                          "image/png",
                          "application/pdf",
                        ].includes(file.type)
                      )
                        return alert("Выберите JPG, PNG или PDF до 5 МБ");
                      finish(true);
                      document.getElementById("join")?.scrollIntoView();
                    }
                  : submit
              }
            >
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
                  <strong>{money(fee(i))}</strong>
                </label>
              ))}
              {!info?.open ? (
                <p>
                  {error
                    ? "Ошибка загрузки. Обновите страницу."
                    : info
                      ? "Регистрация закрыта"
                      : "Загрузка…"}
                </p>
              ) : ids.length === 0 ? (
                <p>Выберите одну или несколько дисциплин</p>
              ) : (
                <>
                  <div className="payment">
                    <small>РЕКВИЗИТЫ ДЛЯ ПЕРЕВОДА · KASPI</small>
                    <h2 aria-live="polite">{money(total(ids))}</h2>
                    {demo || info.phone === "TEST" ? (
                      <>
                        <p>Номер карты получателя</p>
                        <strong className="digits">•••• •••• •••• ••••</strong>
                        <p>
                          Реквизиты появятся позже. Пока ничего не переводи.
                        </p>
                      </>
                    ) : (
                      <>
                        <p>Получатель · {info.receiver}</p>
                        <strong>{info.phone}</strong>{" "}
                        <button
                          type="button"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(info.phone)
                              .then(() => alert("Скопировано"))
                          }
                        >
                          Копировать
                        </button>
                        <p>
                          Проверь получателя и сумму перед переводом. Прикрепи
                          чек в анкете ниже.
                        </p>
                      </>
                    )}
                  </div>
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
                    Команда (необязательно)
                    <input name="team" maxLength={80} />
                  </label>
                  <label>
                    <input type="checkbox" name="agree" required />
                    Согласен на обработку данных и чека организаторами для
                    регистрации и сверки оплаты
                  </label>
                  <Upload />
                </>
              )}
            </form>
          )}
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
      <a href="/">QFGCRIT</a>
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
          {row.status === "retry" && (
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
function csv(rows: Entry[]) {
  const lines = [
    ["№", "Имя", "Телефон", "Команда", "Заезды", "Сумма", "Статус", "Явка"],
    ...rows.map((r) => [
      r.id,
      r.name,
      r.phone,
      r.team,
      r.races,
      r.amount,
      labels[r.status],
      r.present,
    ]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          lines
            .map((line) =>
              line
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^([\s]*[=+@-])/, "'$1")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(";"),
            )
            .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = "qfgcrit.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Admin() {
  const [data, set] = useState<{
      rows: Entry[];
      ready: boolean;
      settings: { venue: string; opened: number };
      log: { admin: string; action: string; entry: number; created: string }[];
    }>(),
    [q, search] = useState(""),
    [filter, select] = useState("");
  const load = () =>
    api("admin/list")
      .then(set)
      .catch(() => set(undefined));
  useEffect(() => {
    void load();
  }, []);
  async function act(action: string, id?: number, extra = {}) {
    const reason =
      action === "retry" ? prompt("Причина возврата участнику") : "";
    if (
      (action === "retry" && !reason) ||
      (action === "ok" && !confirm("Поступление сверено в Kaspi?"))
    )
      return;
    try {
      await api("admin/action", { action, id, reason, ...extra });
    } catch (e) {
      alert(e);
    }
    await load();
  }
  if (!data)
    return (
      <section>
        <h2>QFG / ОРГАНИЗАТОР</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(
                "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              await load();
            } catch (e) {
              alert(e);
            }
          }}
        >
          <label>
            Логин
            <input name="user" required />
          </label>
          <label>
            Пароль
            <input name="password" type="password" required />
          </label>
          <button>Войти</button>
        </form>
      </section>
    );
  const ok = data.rows.filter((r) => r.status === "ok");
  const rows = data.rows.filter(
    (r) =>
      (!filter || r.races.includes(filter)) &&
      [r.name, r.phone, r.id, r.team, labels[r.status]]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <section>
      <button onClick={() => act("logout")}>Выйти</button>{" "}
      <button onClick={load}>Обновить</button>
      <h2>ЗАЯВКИ / {data.rows.length}</h2>
      <p>
        Подтверждено {ok.length} · {money(ok.reduce((s, r) => s + r.amount, 0))}{" "}
        · Пришли {ok.filter((r) => r.present).length}
      </p>
      <details>
        <summary>Настройки гонки</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(
              "settings",
              undefined,
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          <label>
            Место и время
            <input name="venue" defaultValue={data.settings.venue} />
          </label>
          <label>
            <input
              type="checkbox"
              name="opened"
              disabled={!data.ready}
              defaultChecked={!!data.settings.opened}
            />
            Открыть регистрацию
          </label>
          {!data.ready && "Настройте секреты оплаты"}
          <button>Сохранить</button>
        </form>
      </details>
      <input
        placeholder="Поиск по имени, телефону, статусу или №"
        onChange={(e) => search(e.target.value)}
      />
      <select onChange={(e) => select(e.target.value)}>
        <option value="">Все дисциплины</option>
        {races.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <button onClick={() => csv(rows)}>CSV для Excel ({rows.length})</button>
      {rows.map((r) => (
        <div className="card" key={r.id}>
          <small>
            №{r.id} · {labels[r.status]}
          </small>
          <h3>
            {r.name} / {r.team}
          </h3>
          <p>
            +{r.phone} · {r.races} · {money(r.amount)}
          </p>
          <a href={"/api/admin/file/" + r.id}>Скачать чек</a>{" "}
          {r.status === "waiting" ? (
            <>
              <button onClick={() => act("ok", r.id)}>Подтвердить</button>{" "}
              <button onClick={() => act("retry", r.id)}>Вернуть</button>
            </>
          ) : r.status === "ok" ? (
            <button onClick={() => act("present", r.id)}>
              {r.present ? "Пришёл" : "Отметить явку"}
            </button>
          ) : (
            r.reason
          )}
        </div>
      ))}
      <details>
        <summary>Последние действия · UTC</summary>
        {data.log.map((l, i) => (
          <p key={i}>
            {l.created} · {l.admin} · {l.action} {l.entry}
          </p>
        ))}
      </details>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(
  location.pathname === "/admin" ? (
    <Admin />
  ) : location.pathname === "/status" ? (
    <Status />
  ) : (
    <Home />
  ),
);
