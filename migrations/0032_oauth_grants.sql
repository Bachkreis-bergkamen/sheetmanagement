-- Apps connected over OAuth for the MCP server (docs/wiki/MCP.md): one row per consent a member
-- gave, until they revoke it on /profil or it goes unused for long. The access tokens are signed
-- and short; the refresh token is kept only as its SHA-256 and replaced on every use.
-- Every statement must be safe to run twice.

CREATE TABLE IF NOT EXISTS oauth_grants (
	id TEXT PRIMARY KEY,
	email TEXT NOT NULL,
	client_name TEXT NOT NULL,
	redirect_host TEXT NOT NULL,
	scope TEXT NOT NULL,
	refresh_hash TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	used_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS oauth_grants_email ON oauth_grants (email);
