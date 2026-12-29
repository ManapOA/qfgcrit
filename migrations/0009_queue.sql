CREATE TABLE IF NOT EXISTS giveaways (
 code TEXT PRIMARY KEY, starts INTEGER NOT NULL, ends INTEGER NOT NULL,
 published INTEGER DEFAULT 0, stream TEXT DEFAULT '', revision INTEGER DEFAULT 0,
 expires INTEGER, CHECK(starts < ends)
);
INSERT OR IGNORE INTO giveaways(code,starts,ends,published,stream)
 SELECT 'main',unixepoch(starts||'T00:00:00+05:00')*1000,
 unixepoch(ends||'T00:00:00+05:00')*1000+86400000,0,stream FROM draw_settings WHERE id=1;
CREATE TABLE IF NOT EXISTS tickets (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 code TEXT REFERENCES giveaways(code) ON DELETE CASCADE,
 uid INTEGER NOT NULL, username TEXT NOT NULL, joined INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'waiting', deadline INTEGER, answered INTEGER,
 notified TEXT, UNIQUE(code,uid)
);
CREATE INDEX IF NOT EXISTS ticket_order ON tickets(code,id);
CREATE VIEW IF NOT EXISTS queue_order AS
 SELECT *,row_number() OVER w AS place,
 sum(state IN ('waiting','yes')) OVER w AS active
 FROM tickets WINDOW w AS (PARTITION BY code ORDER BY id);
