const encoder = new TextEncoder();
const base64 = (buffer: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)));
export async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return base64(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: encoder.encode(salt),
      },
      key,
      256,
    ),
  );
}
export async function equalSecret(a: string, b: string) {
  const digest = (value: string) =>
    crypto.subtle.digest("SHA-256", encoder.encode(value));
  return (
    crypto.subtle as SubtleCrypto & {
      timingSafeEqual(a: ArrayBuffer, b: ArrayBuffer): boolean;
    }
  ).timingSafeEqual(await digest(a), await digest(b));
}
// Rotation of ADMIN_TOKEN invalidates all existing session cookies.
export async function sessionKey(token: string, id: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(token),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64(await crypto.subtle.sign("HMAC", key, encoder.encode(id)));
}
let initialized = false;
export async function ensureOrganizers(db: D1Database) {
  if (initialized) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS organizers (
  username TEXT PRIMARY KEY NOT NULL CHECK(username <> 'admin'),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);`,
    )
    .run();
  initialized = true;
}
