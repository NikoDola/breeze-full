-- Opaque browser credentials are stored only as environment-scoped keyed hashes.
CREATE TABLE cms_browser_sessions (
  id TEXT PRIMARY KEY,
  email_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL CHECK (last_seen >= created_at),
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  revoked_at INTEGER
);
CREATE INDEX cms_browser_session_expiry ON cms_browser_sessions(expires_at);
CREATE INDEX cms_browser_session_idle ON cms_browser_sessions(last_seen);
