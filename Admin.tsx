import { RosterEditor, type Rider } from "./Roster";
import { useEffect, useRef, useState } from "react";
import { api, labels, money, type Entry } from "./shared";
import { Login } from "./Login";
import { Users } from "./Users";
import { races } from "./races";
import "./admin.css";
function csv(rows: Entry[]) {
  const lines = [
    ["№", "Имя", "Телефон", "Город", "Заезды", "Сумма", "Статус", "Явка"],
    ...rows.map((r) => [
      r.id,
      r.name,
      r.phone,
      r.city ?? "",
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
  a.download = "fixiecrit-2027.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const pages = {
  entries: ["Заявки", "M4 4h16v16H4z M8 9h8M8 14h5"],
  attendance: ["Явка", "M4 12l5 5L20 6"],
  draw: [
    "Розыгрыш",
    "M12 2a10 10 0 1 0 .01 0M12 2v20M2 12h20M5 5l14 14M19 5L5 19",
  ],
  roster: ["Стартовый список", "M3 5h2M9 5h12M3 12h2M9 12h12M3 19h2M9 19h12"],
  settings: ["Настройки", "M3 7h5m4 0h9M3 17h9m4 0h5M8 4h4v6H8zM12 14h4v6h-4z"],
  users: [
    "Администраторы",
    "M9 4a4 4 0 1 0 .01 0M2 21v-2a7 5 0 0 1 14 0v2M19 7v6m-3-3h6",
  ],
  history: ["Журнал", "M4 6a10 10 0 1 1-1 10M4 2v5h5M12 7v6l4 2"],
};
type Page = keyof typeof pages;
const audit: Record<string, string> = {
  roster: "Стартовый список",
  create: "Создан администратор",
  remove: "Удалён администратор",
  reset: "Изменён пароль",
  present: "Изменена явка",
  undo: "Отменено подтверждение",
  settings: "Обновлены настройки",
  ok: "Оплата подтверждена",
  retry: "Запрошен новый чек",
};
function currentPage(): Page {
  const hash = location.hash.slice(1);
  return Object.hasOwn(pages, hash) && hash !== "draw"
    ? (hash as Page)
    : "entries";
}
type Act = (action: string, id?: number, extra?: object) => Promise<boolean>;
function EntryDialog({
  entry: r,
  act,
  close,
  busy,
}: {
  entry: Entry;
  act: Act;
  close: () => void;
  busy: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, change] = useState("");
  const [reason, write] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Заявка участника"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="between">
          <small>Заявка №{r.id}</small>
          <button className="soft" aria-label="Закрыть" onClick={close}>
            ✕
          </button>
        </div>
        <h2>{r.name}</h2>
        <a href={"tel:+" + r.phone}>+{r.phone}</a> {r.city && " · " + r.city}
        <div className="bill">
          <div>{r.races}</div>
          <div className="between">
            <b>{money(r.amount)}</b>
            <span className={"tag " + r.status}>{labels[r.status]}</span>
          </div>
        </div>
        {r.reason && <p>Причина возврата: {r.reason}</p>}
        {r.status !== "pay" && (
          <a className="receipt" href={"/api/admin/file/" + r.id}>
            ↓ Скачать чек
          </a>
        )}
        {mode ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act(mode, r.id, { reason })) close();
            }}
          >
            {mode === "ok" ? (
              <p>Поступление на {money(r.amount)} сверено в Kaspi?</p>
            ) : (
              <label>
                {mode === "undo"
                  ? "Причина отмены. Явка будет снята."
                  : "Почему нужен новый чек? Участник увидит причину."}
                <textarea
                  autoFocus
                  required
                  maxLength={300}
                  value={reason}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
            )}
            <button disabled={busy || (mode !== "ok" && !reason.trim())}>
              {mode === "ok"
                ? "Да, подтвердить"
                : mode === "retry"
                  ? "Вернуть заявку"
                  : "Отменить подтверждение"}
            </button>{" "}
            <button type="button" className="soft" onClick={() => change("")}>
              Назад
            </button>
          </form>
        ) : (
          <>
            {r.status === "waiting" && (
              <div className="actions">
                <button onClick={() => change("ok")}>Подтвердить</button>
                <button className="soft" onClick={() => change("retry")}>
                  Вернуть
                </button>
              </div>
            )}
            {r.status === "ok" && (
              <button className="danger" onClick={() => change("undo")}>
                Отменить подтверждение
              </button>
            )}
            <button
              className="soft"
              disabled={busy}
              onClick={() => act("link", r.id)}
            >
              Личная ссылка
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
export function Admin() {
  const [expanded, expand] = useState(false);
  const [tools, toggleTools] = useState(false);
  const [page, navigate] = useState(currentPage);
  const [status, setStatus] = useState("");
  const [selected, open] = useState<number>();
  const [busy, lock] = useState(false);
  const [notice, tell] = useState("");
  const [updated, stamp] = useState("");
  const version = useRef(0);
  const [loading, initial] = useState(true);
  const [data, set] = useState<{
      users?: { username: string }[];
      roster: Rider[];
      rows: Entry[];
      ready: boolean;
      settings: { venue: string; opened: number };
      log: { admin: string; action: string; entry: number; created: string }[];
    }>(),
    [error, fail] = useState(""),
    [limit, show] = useState(50),
    [q, search] = useState(""),
    [filter, select] = useState("");

  const load = async () => {
    const v = ++version.current;
    try {
      const result = await api<NonNullable<typeof data>>("admin/list");
      if (v !== version.current) return;
      set(result);
      fail("");
      stamp(
        new Date().toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    } catch (e) {
      if (v !== version.current) return;
      if (e instanceof Error && "status" in e && e.status === 401) {
        set(undefined);
        fail("");
        open(undefined);
      } else fail(e instanceof Error ? e.message : "Ошибка соединения");
    }
  };
  useEffect(() => {
    void load().finally(() => initial(false));
    function route() {
      navigate(currentPage());
      expand(false);
      toggleTools(false);
      setStatus("");
      search("");
      select("");
      show(50);
      open(undefined);
      tell("");
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    if (!data) return;
    const id = setInterval(() => {
      if (!document.hidden) void load();
    }, 15000);
    return () => clearInterval(id);
  }, [!!data]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => tell(""), 3500);
    return () => clearTimeout(id);
  }, [notice]);
  const act: Act = async (action, id, extra = {}) => {
    if (busy) return false;
    lock(true);
    try {
      const result = await api<{ token: string }>("admin/action", {
        action,
        id,
        ...extra,
      });
      if (action === "link")
        prompt(
          "Передайте ссылку только после проверки участника",
          location.origin + "/status#" + result.token,
        );
      else if (action === "logout") {
        location.replace("/admin");
        return true;
      } else
        tell(
          action === "present"
            ? "Явка обновлена"
            : audit[action] || "Сохранено",
        );
      await load();
      return true;
    } catch (e) {
      alert(e);
      await load();
      return false;
    } finally {
      lock(false);
    }
  };
  if (!data)
    return (
      <div className="desk gate">
        <div className="panel">
          {error ? (
            <div role="alert">
              {error}
              <button onClick={load}>Повторить</button>
            </div>
          ) : loading ? (
            "Загрузка…"
          ) : (
            <Login<NonNullable<typeof data>> path="list" onSuccess={set} />
          )}
        </div>
      </div>
    );
  const active = page === "users" && !data.users ? "entries" : page;
  const attendance = active === "attendance";
  const paid = data.rows.filter((r) => r.status === "ok");
  const here = paid.filter((r) => r.present).length;
  const queue = data.rows.filter((r) => r.status === "waiting").length;
  const opened = data.ready && !!data.settings.opened;
  const entry = data.rows.find((r) => r.id === selected);
  const matches = (r: Entry) =>
    attendance
      ? !status || (status === "here" ? r.present : !r.present)
      : !status || r.status === status;
  const rows = (attendance ? paid : data.rows).filter(
    (r) =>
      matches(r) &&
      (!filter || r.races.includes(filter)) &&
      [r.name, r.phone, r.id, r.city, labels[r.status]]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase().replace(/^№/, "").replace(/^\+/, "")),
  );
  const metrics: [string, string, number][] = attendance
    ? [
        ["", "Допущены", paid.length],
        ["here", "Пришли", here],
        ["away", "Ожидаем", paid.length - here],
      ]
    : [
        ["", "Все заявки", data.rows.length],
        ["waiting", "На проверке", queue],
        ["ok", "Подтверждено", paid.length],
      ];
  const reset = () => {
    search("");
    setStatus("");
    select("");
    show(50);
  };
  return (
    <div className="desk layout">
      <nav aria-label="Панель организатора">
        <a className="brand" href="/">
          FIXIECRIT 2027
        </a>
        <div className={"links" + (expanded ? " expanded" : "")}>
          {(Object.keys(pages) as Page[])
            .filter((p) => p !== "users" || data.users)
            .map((p) => (
              <a
                key={p}
                onClick={() => expand(false)}
                href={p === "draw" ? "/admin/draw" : "#" + p}
                aria-current={active === p ? "page" : undefined}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={pages[p][1]} />
                </svg>
                {pages[p][0]}
                {p === "entries" && queue > 0 && <b>{queue}</b>}
                {p === "draw" && " ↗"}
              </a>
            ))}
          <button
            className="compact"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? "Скрыть" : "Ещё"} {expanded ? "−" : "+"}
          </button>
        </div>
        <button className="exit" onClick={() => act("logout")}>
          Выйти
        </button>
      </nav>
      <div className="work">
        <div className="between heading">
          <div>
            <h2>{pages[active][0]}</h2>
          </div>
          <div className="sync">
            <a href="#settings" className={opened ? "enabled" : ""}>
              ● Регистрация {opened ? "открыта" : "закрыта"}
            </a>
            <button
              title="Обновить"
              aria-label="Обновить"
              className="soft"
              onClick={load}
            >
              ↻ {updated || "Обновить"}
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
        {active === "roster" && (
          <RosterEditor riders={data.roster} reload={load} />
        )}
        {active === "users" && data.users && (
          <Users users={data.users} reload={load} />
        )}
        {active === "settings" && (
          <form
            key={JSON.stringify(data.settings)}
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              void act(
                "settings",
                undefined,
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <h3>Настройки гонки</h3>
            <label>
              Место и время
              <input
                maxLength={180}
                name="venue"
                defaultValue={data.settings.venue}
              />
            </label>
            <label>
              <input
                name="opened"
                type="checkbox"
                disabled={!data.ready}
                defaultChecked={opened}
              />{" "}
              Принимать заявки на гонку
            </label>
            <p>
              {!data.ready
                ? "Для открытия укажите реквизиты PHONE и RECEIVER в Cloudflare."
                : "Закрытие регистрации не мешает отправке чеков по личной ссылке."}
            </p>
            <button disabled={busy}>Сохранить настройки</button>
          </form>
        )}
        {active === "history" && (
          <div className="panel">
            <h3>Последние 30 действий · UTC</h3>
            {data.log.length === 0 && (
              <p>Здесь появятся действия организаторов.</p>
            )}
            {data.log.map((l, i) => {
              const [key, ...rest] = l.action.split(" ");
              return (
                <div className="logrow" key={i}>
                  <time>{l.created}</time>
                  <b>{l.admin}</b>
                  <div>
                    {audit[key] || key} {rest.join(" ")}{" "}
                    {l.entry && " · №" + l.entry}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {(active === "entries" || attendance) && (
          <>
            <div className="metrics">
              {metrics.map(([key, name, n]) => (
                <button
                  key={key}
                  aria-pressed={status === key}
                  onClick={() => {
                    setStatus(key);
                    show(50);
                  }}
                >
                  {name}
                  <b>{n}</b>
                </button>
              ))}
              {!attendance && (
                <div>
                  Сумма оплат
                  <b>{money(paid.reduce((n, r) => n + r.amount, 0))}</b>
                </div>
              )}
            </div>
            <div className="panel roster">
              <div className={"tools" + (tools ? " expanded" : "")}>
                <input
                  type="search"
                  aria-label="Поиск"
                  placeholder="Имя, телефон или №"
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    show(50);
                  }}
                />
                <button
                  className="compact"
                  aria-expanded={tools}
                  onClick={() => toggleTools(!tools)}
                >
                  Фильтры{filter || status ? " •" : ""}
                </button>
                <select
                  aria-label="Дисциплина"
                  value={filter}
                  onChange={(e) => {
                    select(e.target.value);
                    show(50);
                  }}
                >
                  <option value="">Все дисциплины</option>
                  {races.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <select
                  aria-label="Статус"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    show(50);
                  }}
                >
                  <option value="">Все статусы</option>
                  {attendance ? (
                    <>
                      <option value="here">Пришли</option>
                      <option value="away">Ещё не пришли</option>
                    </>
                  ) : (
                    Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))
                  )}
                </select>
                <button
                  disabled={!rows.length}
                  onClick={() => csv(rows)}
                  className="soft"
                >
                  ↓ CSV ({rows.length})
                </button>
              </div>
              {(q || filter || status) && (
                <div className="filters">
                  Найдено: {rows.length}{" "}
                  <button className="plain" onClick={reset}>
                    Сбросить фильтры
                  </button>
                </div>
              )}
              {rows.length === 0 ? (
                <div className="empty">
                  <h3>
                    {q || filter || status
                      ? "Совпадений нет"
                      : attendance
                        ? "Пока нет подтверждённых участников"
                        : "Заявок пока нет"}
                  </h3>
                  <p>
                    {q || filter || status
                      ? "Измените запрос или сбросьте фильтры."
                      : attendance
                        ? "Здесь появятся участники после проверки оплаты."
                        : opened
                          ? "Новые заявки появятся здесь автоматически."
                          : "Приём заявок закрыт."}
                  </p>
                  {!attendance && !opened && !q && !filter && !status && (
                    <a href="#settings">Перейти к настройкам →</a>
                  )}
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>№</th>
                      <th>Участник</th>
                      <th>Дисциплины</th>
                      {!attendance && <th>Сумма</th>}
                      <th>{attendance ? "Явка" : "Оплата"}</th>
                      <th aria-label="Действия" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((r) => (
                      <tr key={r.id} onClick={() => open(r.id)}>
                        <td>#{r.id}</td>
                        <td>
                          <button className="name" onClick={() => open(r.id)}>
                            {r.name}
                          </button>
                          <div>
                            +{r.phone}
                            {r.city && " · " + r.city}
                          </div>
                        </td>
                        <td>{r.races}</td>
                        {!attendance && <td>{money(r.amount)}</td>}
                        <td>
                          <span
                            className={
                              "tag " +
                              (attendance
                                ? r.present
                                  ? "ok"
                                  : "pay"
                                : r.status)
                            }
                          >
                            {attendance
                              ? r.present
                                ? "Пришёл"
                                : "Ожидается"
                              : labels[r.status]}
                          </span>
                        </td>
                        <td>
                          {attendance ? (
                            <button
                              className={r.present ? "soft" : ""}
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void act("present", r.id, {
                                  present: r.present ? 0 : 1,
                                });
                              }}
                            >
                              {r.present ? "Снять явку" : "Отметить"}
                            </button>
                          ) : (
                            <button
                              className={r.status === "waiting" ? "" : "soft"}
                              onClick={() => open(r.id)}
                            >
                              {r.status === "waiting" ? "Проверить" : "Открыть"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {rows.length > limit && (
                <button className="soft more" onClick={() => show(limit + 50)}>
                  Показать ещё {Math.min(50, rows.length - limit)}
                </button>
              )}
            </div>
            {entry && (
              <EntryDialog
                key={entry.id + "-" + entry.status}
                entry={entry}
                close={() => open(undefined)}
                act={act}
                busy={busy}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
