-- The orchestra's forest (#665): members who planted their practice tree in it. Their trees show
-- there without a name; taking the tree out deletes the row.
-- Every statement must be safe to run twice.
CREATE TABLE IF NOT EXISTS practice_forest (
	email TEXT PRIMARY KEY,
	planted_at TEXT NOT NULL DEFAULT (datetime('now'))
);
