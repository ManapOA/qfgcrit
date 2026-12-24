import { useState, type FormEvent } from "react";
export const setupError =
  "Вход организаторов не настроен. Проверьте секрет ADMIN_TOKEN в настройках действующего Worker и нажмите Deploy.";
export function Login<T>({
  path,
  onSuccess,
}: {
  path: "list" | "draw";
  onSuccess: (data: T) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    fail("");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const options = {
        signal: controller.signal,
        cache: "no-store" as const,
        credentials: "same-origin" as const,
      };
      const login = await fetch("/api/login", {
        ...options,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: String(form.get("user")).trim(),
          password: form.get("password"),
        }),
      });
      if (!login.ok) {
        fail(
          login.status === 503
            ? setupError
            : login.status === 401
              ? "Проверьте логин и пароль."
              : login.status === 429
                ? "Слишком много попыток. Повторите через минуту."
                : "Не удалось войти. Код ответа " + login.status,
        );
        return;
      }
      if ((await login.json()) !== true) throw Error();
      const result = await fetch("/api/admin/" + path, options);
      if (result.status === 401) {
        fail(
          "Пароль принят, но сессия не сохранилась. Откройте страницу в обычном браузере, разрешите cookie для сайта и повторите вход.",
        );
        return;
      }
      if (!result.ok) {
        fail("Не удалось открыть панель. Код ответа " + result.status);
        return;
      }
      onSuccess((await result.json()) as T);
    } catch {
      fail(
        controller.signal.aborted
          ? "Сервер не ответил за 15 секунд. Повторите вход."
          : "Не удалось получить ответ сервера. Проверьте соединение и обновите страницу.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  return (
    <form
      className={path === "draw" ? "card login" : undefined}
      onSubmit={submit}
    >
      <h2>
        {path === "draw" ? "Вход организатора" : "FIXIECRIT 2027 / ОРГАНИЗАТОР"}
      </h2>
      <label>
        Логин
        <input
          placeholder="admin"
          name="user"
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>
      <label>
        Пароль
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Входим…" : "Войти"}</button>
    </form>
  );
}
