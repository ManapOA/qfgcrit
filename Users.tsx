import { useState, type FormEvent } from "react";
export function Users({
  users,
  reload,
}: {
  users: { username: string }[];
  reload: () => Promise<void>;
}) {
  const [editing, edit] = useState("");
  const [notice, show] = useState("");
  const [busy, lock] = useState(false);
  async function change(
    action: string,
    user: string,
    password?: string,
    form?: HTMLFormElement,
  ) {
    if (busy) return;
    if (
      action === "remove" &&
      !confirm("Удалить " + user + " и завершить все его сеансы?")
    )
      return;
    lock(true);
    show("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, user, password }),
      });
      if (!response.ok) {
        show(
          response.status >= 500
            ? "Ошибка сервера. Попробуйте ещё раз."
            : await response.text(),
        );
        return;
      }
      form?.reset();
      edit("");
      show(
        (action === "create"
          ? "Создан администратор "
          : action === "remove"
            ? "Удалён администратор "
            : "Пароль изменён, сеансы завершены для ") + user,
      );
      await reload();
    } catch {
      show("Проверьте соединение и обновите список.");
    } finally {
      lock(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    void change(
      editing ? "reset" : "create",
      editing || String(data.get("user")).trim().toLowerCase(),
      String(data.get("password")),
      form,
    );
  }
  return (
    <div className="team">
      <div className="panel">
        <p>
          <strong>admin</strong> · Главный администратор
        </p>
        <p>
          Остальные администраторы управляют заявками, настройками гонки и
          розыгрышем. Только вы можете менять их доступ.
        </p>
        {users.map(({ username }) => (
          <div key={username} className="line">
            <b>{username}</b>{" "}
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                edit(username);
                show("");
              }}
            >
              Сменить пароль
            </button>{" "}
            <button
              className="link"
              disabled={busy}
              onClick={() => change("remove", username)}
            >
              Удалить
            </button>
          </div>
        ))}
      </div>
      <div className="panel">
        <form onSubmit={submit} key={editing}>
          <h3>
            {editing
              ? "Новый пароль для " + editing
              : "Добавить администратора"}
          </h3>
          {!editing && (
            <label>
              Логин
              <input
                name="user"
                required
                minLength={3}
                maxLength={32}
                pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}"
                placeholder="adm-manap"
                autoComplete="off"
                autoCapitalize="none"
              />
            </label>
          )}
          <label>
            Пароль · от 6 символов
            <input
              name="password"
              required
              type="password"
              autoComplete="new-password"
              minLength={6}
              maxLength={128}
            />
          </label>
          <button disabled={busy}>
            {busy
              ? "Сохранение…"
              : editing
                ? "Сохранить пароль"
                : "Создать администратора"}
          </button>
          {editing && (
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => edit("")}
            >
              Отмена
            </button>
          )}
        </form>
        {notice && <p role="status">{notice}</p>}
      </div>
    </div>
  );
}
