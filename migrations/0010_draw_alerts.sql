CREATE TABLE draw_alerts (
 uid INTEGER PRIMARY KEY,
 last_event TEXT NOT NULL DEFAULT '',
 retry_at INTEGER NOT NULL DEFAULT 0
);
UPDATE giveaways SET starts=unixepoch('2027-01-01T00:00:00+05:00')*1000,
 ends=unixepoch('2027-01-03T00:00:00+05:00')*1000,revision=revision+1
 WHERE code='main' AND published=0 AND revision=0
 AND NOT EXISTS(SELECT 1 FROM tickets WHERE code='main');
