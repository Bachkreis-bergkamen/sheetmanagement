-- What lies in the copy outside Google and Cloudflare (#639), so each round copies only what changed.
-- `name` is the object's name there; `gone_at` (ms since the epoch) when a round no longer found
-- the file here: it stays in the copy for a while, in case it was deleted by mistake.
CREATE TABLE IF NOT EXISTS outside_copy (
	id TEXT PRIMARY KEY,
	version TEXT NOT NULL,
	name TEXT NOT NULL,
	path TEXT NOT NULL,
	pieces INTEGER NOT NULL,
	bytes INTEGER NOT NULL,
	gone_at INTEGER
) WITHOUT ROWID;
