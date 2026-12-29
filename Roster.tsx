import { useState, useRef, type FormEvent } from "react";
import { api } from "./shared";
import { races } from "./races";
export type Rider = {
  id: number;
  bib: number;
  nickname: string;
  races: string;
};
const label = (s: string) => s.replace("Трекстенд", "Трек-стенд");
function useRoster(list: Rider[]) {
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
        <h2>Участники · {riders.length}</h2>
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
