import assert from "node:assert/strict";
import { total } from "./races.ts";
assert.equal(total([0, 2]), 4000);
assert.equal(total([1, 2, 3]), 4000);
assert.equal(total([2, 3]), 3000);
assert.equal(total([2]), 3000);
assert.equal(total([0]), 4000);
assert.equal(total([3]), 3000);
const url = "http://127.0.0.1:8787/api/";
for (const path of ["/", "/draw", "/status", "/admin", "/admin/draw"]) {
  const page = await fetch(new URL(path, url));
  assert.equal(page.status, 200, path);
  assert.match(page.headers.get("content-type") ?? "", /^text\/html/, path);
  assert.match(await page.text(), /id="root"/, path);
}
const denied = process.argv.includes("--no-admins") ? 503 : 401;
for (const path of ["admin/list", "admin/draw", "admin/file/1"]) {
  const r = await fetch(url + path);
  assert.equal(r.status, denied);
  if (denied === 503)
    assert.equal(await r.text(), "Вход организаторов не настроен");
}
assert.equal((await fetch(url + "status")).status, 404);
assert.equal(
  (
    await fetch(url + "admin/action", {
      method: "POST",
      headers: { origin: "https://example.com" },
    })
  ).status,
  403,
);
const stats = await (await fetch(url + "draw")).json();
assert.deepEqual(Object.keys(stats).sort(), [
  "drawn",
  "ends",
  "phase",
  "starts",
  "stream",
  "total",
]);
assert.ok(stats.drawn >= 0 && stats.drawn <= 5);
for (const [path, status] of [
  ["admin/draw/spin", denied],
  ["admin/draw/settings", denied],
  ["admin/users", denied],
  ["admin/participants", denied],
  ["draw/join", 400],
]) {
  const r = await fetch(url + path, {
    method: "POST",
    headers: {
      origin: new URL(url).origin,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  assert.equal(r.status, status);
}
const riders = await (await fetch(url + "participants")).json();
assert.ok(Array.isArray(riders));
for (const rider of riders)
  assert.deepEqual(Object.keys(rider).sort(), ["bib", "nickname", "races"]);
console.log("OK");
