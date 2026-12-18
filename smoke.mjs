import assert from "node:assert/strict";
import { total } from "./races.ts";
assert.equal(total([0, 2]), 7000);
assert.equal(total([1, 2, 3]), 7000);
assert.equal(total([2, 3]), 3000);
assert.equal(total([2]), 3000);
assert.equal(total([0]), 4000);
assert.equal(total([3]), 3000);
const url = "http://127.0.0.1:8787/api/";
for (const path of ["admin/list", "admin/file/1"]) {
  const r = await fetch(url + path);
  assert.equal(r.status, 401);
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
console.log("OK");
