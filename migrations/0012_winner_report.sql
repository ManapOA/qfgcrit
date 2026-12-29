CREATE TABLE winner_report (
 code TEXT PRIMARY KEY REFERENCES giveaways(code),
 recipient TEXT COLLATE NOCASE NOT NULL REFERENCES draw_organizers(username),
 due INTEGER NOT NULL,
 candidate INTEGER,
 retry_at INTEGER NOT NULL DEFAULT 0,
 sent_at INTEGER
);
