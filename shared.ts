import { setupError } from "./Login";
export type Entry = {
  id: number;
  name: string;
  phone: string;
  city: string;
  races: string;
  amount: number;
  receiver?: string;
  status: string;
  reason: string;
  present: number;
};
export type Info = { open: boolean; venue: string };
export const labels: Record<string, string> = {
  waiting: "На проверке",
  ok: "Подтверждено",
  pay: "Ждём оплату",
  retry: "Нужен новый чек",
};
export const money = (n: number) => n.toLocaleString("ru-RU") + " ₸";
export async function api(path: string, body?: unknown): Promise<any> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: path === "status" ? { "X-Token": location.hash.slice(1) } : {},
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status === 503 && path.startsWith("admin/")
          ? setupError
          : res.status >= 500
            ? "Сервис недоступен"
            : await res.text(),
      ),
      { status: res.status },
    );
  return res.json();
}
