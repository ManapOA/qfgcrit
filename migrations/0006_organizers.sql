CREATE TABLE IF NOT EXISTS organizers (
  username TEXT PRIMARY KEY NOT NULL CHECK(username <> 'admin'),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);
