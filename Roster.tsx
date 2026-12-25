import { useState, useEffect, useRef, type FormEvent } from "react";
import { api } from "./shared";
import { races } from "./races";
type PublicRider = { bib: number; nickname: string; races: string };
export type Rider = PublicRider & { id: number };
const label = (s: string) => s.replace("Трекстенд", "Трек-стенд");
function useRoster<T extends PublicRider>(list: T[]) {
  const [query, find] = useState("");
  const [race, filter] = useState("");

  const rows = list.filter(
    (r) =>
      r.races.includes(race) &&
      (r.bib + " " + r.nickname)
        .toLowerCase()
        .includes(query.trim().toLowerCase().replace(/^№/, "")),
  );

  return {
    rows,
    controls: (
      <div className="rosterTools">
        <input
          type="search"
          aria-label="Поиск участника"
          placeholder="Имя или стартовый номер"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="Дисциплина"
          value={race}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Все дисциплины</option>
          {races.map((r) => (
            <option value={r} key={r}>
              {label(r)}
            </option>
          ))}
        </select>
      </div>
    ),
  };
}
export function Participants() {
  const [list, set] = useState<PublicRider[]>();
  const [error, fail] = useState(false);
  const [all, expand] = useState(false);
  function load() {
    api<PublicRider[]>("participants")
      .then((data) => {
        set(data);
        fail(false);
      })
      .catch(() => fail(true));
  }
  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    return () => clearInterval(id);
  }, []);
  const { rows, controls } = useRoster(list || []);
  return (
    <section id="participants" className="wide">
      <h2>Участники {list && <span> / {list.length}</span>}</h2>
      {error && (
        <p role="alert">
          Не удалось обновить список.{" "}
          <button className="link" onClick={load}>
            Повторить
          </button>
        </p>
      )}
      {!list ? (
        !error && <p>Загрузка…</p>
      ) : !list.length ? (
        <p>Здесь появятся стартовые номера, имена и дисциплины участников.</p>
      ) : (
        <>
          {controls}
          {!rows.length && <p>Совпадений нет.</p>}
          {rows.slice(0, all ? undefined : 10).map((r) => (
            <div className="runner" key={r.bib}>
              <strong>№{r.bib}</strong>
              <b>{r.nickname}</b>
              <div>{label(r.races)}</div>
            </div>
          ))}
          {rows.length > 10 && (
            <button className="link" onClick={() => expand(!all)}>
              {all ? "Свернуть" : "Показать всех (" + rows.length + ")"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function RosterEditor({
  riders,
  reload,
}: {
  riders: Rider[];
  reload: () => Promise<void>;
}) {
  const { rows, controls } = useRoster(riders);
  const [target, edit] = useState<Rider>();
  const [notice, show] = useState("");
  const [busy, lock] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  async function change(data: object) {
    lock(true);
    show("");
    try {
      await api("admin/participants", data);
      form.current?.reset();
      edit(undefined);
      await reload();
      show("Стартовый список обновлён");
    } catch (e) {
      show(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      lock(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void change({
      action: target ? "edit" : "add",
      id: target?.id,
      bib: Number(f.get("bib")),
      nickname: f.get("nickname"),
      ids: f.getAll("race").map(Number),
    });
  }
  return (
    <div className="team">
      <div className="panel">
        <form key={target?.id ?? "add"} onSubmit={submit} ref={form}>
          <h3>{target ? "Изменить участника" : "Добавить участника"}</h3>
          <p>
            Эти данные увидят все посетители сайта. Указывайте только
            согласованное имя или ник. Оплата проверяется в разделе «Заявки».
          </p>
          <label>
            Стартовый номер
            <input
              type="number"
              min="1"
              max="9999"
              name="bib"
              required
              defaultValue={target?.bib}
            />
          </label>
          <label>
            Имя или ник
            <input
              name="nickname"
              required
              maxLength={60}
              defaultValue={target?.nickname}
            />
          </label>
          {races.map((r, i) => (
            <label key={r}>
              <input
                name="race"
                type="checkbox"
                value={i}
                defaultChecked={target?.races.includes(r)}
              />{" "}
              {label(r)}
            </label>
          ))}
          <button disabled={busy}>
            {target ? "Сохранить" : "Опубликовать"}
          </button>{" "}
          {target && (
            <button
              type="button"
              className="soft"
              onClick={() => edit(undefined)}
            >
              Отмена
            </button>
          )}
        </form>
        {notice && <p role="status">{notice}</p>}
      </div>
      <div className="panel">
        <a href="/#participants" target="_blank" rel="noopener">
          На сайте · {riders.length} ↗
        </a>
        {riders.length ? (
          controls
        ) : (
          <p>Список пока пуст. Добавьте первого участника.</p>
        )}
        {!!riders.length && !rows.length && <p>Совпадений нет.</p>}
        {rows.map((r) => (
          <div key={r.id} className="line">
            <b>
              №{r.bib} · {r.nickname}
            </b>
            <div>{label(r.races)}</div>
            <button
              disabled={busy}
              className="soft"
              onClick={() => {
                show("");
                edit(r);
                form.current?.scrollIntoView({ block: "start" });
              }}
            >
              Изменить
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (confirm("Убрать " + r.nickname + " из публичного списка?"))
                  void change({ action: "remove", id: r.id });
              }}
            >
              Убрать
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
