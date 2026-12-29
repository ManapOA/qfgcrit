CREATE TABLE draw_organizers (
  username TEXT PRIMARY KEY COLLATE NOCASE,
  uid INTEGER UNIQUE
);
UPDATE giveaways SET starts=unixepoch('2026-12-30T00:00:00+05:00')*1000,
 ends=unixepoch('2027-01-01T00:00:00+05:00')*1000, revision=revision+1
 WHERE code='main' AND published=0 AND revision=1
 AND NOT EXISTS(SELECT 1 FROM tickets WHERE code='main');
