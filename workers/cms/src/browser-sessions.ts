import { InputError, record } from "../../../cms/shared/contract";
import { SESSION_IDLE_SECONDS, SESSION_MAX_SECONDS } from "../../../cms/shared/login-policy";

const hash = /^[a-f0-9]{64}$/;

export async function browserSessionAction(db: D1Database, environment: string, action: string, body: unknown,
  now = Math.floor(Date.now()/1000)) {
  const input = record(body);
  if (typeof input.key !== "string" || !hash.test(input.key) ||
      (action === "create" ? Object.keys(input).length !== 2 || typeof input.emailKey !== "string" || !hash.test(input.emailKey)
        : Object.keys(input).length !== 1)) throw new InputError("Invalid browser session request.");
  const id = `${environment}:${input.key}`;
  if (action === "create") {
    await db.batch([
      db.prepare("DELETE FROM cms_browser_sessions WHERE expires_at <= ? OR last_seen <= ?").bind(now, now-SESSION_IDLE_SECONDS),
      db.prepare(`INSERT INTO cms_browser_sessions(id, email_key, created_at, last_seen, expires_at)
        VALUES (?, ?, ?, ?, ?)`).bind(id, input.emailKey, now, now, now+SESSION_MAX_SECONDS),
    ]);
    return { created: true };
  }
  if (action === "check") {
    // One primary write validates expiry/revocation and records activity atomically.
    // Never cache this result: logout must apply to the very next authorization.
    const row = await db.prepare(`UPDATE cms_browser_sessions SET last_seen = MAX(last_seen, ?1)
      WHERE id = ?2 AND revoked_at IS NULL AND created_at <= ?1 AND expires_at > ?1
        AND last_seen > ?3 RETURNING email_key`)
      .bind(now, id, now-SESSION_IDLE_SECONDS).first<{ email_key: string }>();
    return row ? { active: true, emailKey: row.email_key } : { active: false };
  }
  if (action === "revoke") {
    await db.prepare("UPDATE cms_browser_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?").bind(now, id).run();
    return { revoked: true };
  }
  throw new InputError("Unknown browser session action.");
}
