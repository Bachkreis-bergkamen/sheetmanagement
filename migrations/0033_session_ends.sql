-- "Auf allen Geräten abmelden" (#637): sessions from before `ended_at` (seconds since the epoch) no
-- longer count, whichever way they began. A row only for those who used it.
CREATE TABLE IF NOT EXISTS session_ends (
	email TEXT PRIMARY KEY,
	ended_at INTEGER NOT NULL
) WITHOUT ROWID;
