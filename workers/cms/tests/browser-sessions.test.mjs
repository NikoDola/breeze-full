import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { admin, bundle, createWorker, migrate } from "./helpers.mjs";

const hash = () => randomBytes(32).toString("hex");
const day = 86400;
async function setup(t) {
  const mf = await createWorker(); t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB"); await migrate(db);
  const code = await bundle(new URL("../src/browser-sessions.ts", import.meta.url));
  const { browserSessionAction } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  return { mf, db, call: (action, body, now, environment = "test") => browserSessionAction(db, environment, action, body, now) };
}

test("remembered sessions renew after activity, expire at exactly 30 idle days, and cannot be revived", async t => {
  const s = await setup(t), now = 2000000000, key = hash(), emailKey = hash();
  await s.call("create", { key, emailKey }, now);
  assert.deepEqual(await s.call("check", { key }, now+29*day), { active: true, emailKey });
  assert.deepEqual(await s.call("check", { key }, now+58*day), { active: true, emailKey });
  assert.deepEqual(await s.call("check", { key }, now+88*day), { active: false });
  assert.deepEqual(await s.call("check", { key }, now+88*day+1), { active: false });
  const idle = hash(); await s.call("create", { key: idle, emailKey }, now);
  assert.deepEqual(await s.call("check", { key: idle }, now+30*day), { active: false });
});

test("activity never moves the 90-day absolute deadline or creates a replacement session", async t => {
  const s = await setup(t), now = 2000000000, key = hash(), emailKey = hash();
  await s.call("create", { key, emailKey }, now);
  for (const offset of [29*day, 58*day, 87*day, 90*day-1]) {
    assert.equal((await s.call("check", { key }, now+offset)).active, true);
  }
  assert.deepEqual(await s.call("check", { key }, now+90*day), { active: false });
  const row = await s.db.prepare("SELECT * FROM cms_browser_sessions").first();
  assert.equal(row.created_at, now); assert.equal(row.expires_at, now+90*day);
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM cms_browser_sessions").first()).n, 1);
});

test("logout revokes copied credentials immediately, across concurrent checks, without revoking another browser", async t => {
  const s = await setup(t), now = 2000000000, key = hash(), other = hash(), emailKey = hash();
  for (const current of [key, other]) await s.call("create", { key: current, emailKey }, now);
  await Promise.all([s.call("check", { key }, now+1), s.call("revoke", { key }, now+1)]);
  for (const result of await Promise.all(Array.from({ length: 8 }, () => s.call("check", { key }, now+2)))) {
    assert.deepEqual(result, { active: false });
  }
  assert.equal((await s.call("check", { key: other }, now+2)).active, true);
  assert.deepEqual(await s.call("check", { key: other }, now+2, "live"), { active: false });
  assert.deepEqual(await s.call("revoke", { key }, now+3), { revoked: true });
});

test("session RPC requires the server bearer, denies browser origins and cannot accept caller-supplied deadlines", async t => {
  const { mf } = await setup(t), key = hash(), emailKey = hash();
  assert.equal((await admin(mf, "auth/session/create", { key, emailKey }, { Authorization: "Bearer wrong" })).status, 401);
  assert.equal((await admin(mf, "auth/session/create", { key, emailKey }, { Origin: "https://evil.example" })).status, 403);
  for (const body of [{ key, emailKey, expires: 9999999999 }, { key: "raw-browser-cookie", emailKey }, { key, emailKey: "user@example.com" }]) {
    assert.equal((await admin(mf, "auth/session/create", body)).status, 400);
  }
  assert.equal((await admin(mf, "auth/session/create", { key, emailKey })).status, 200);
  assert.equal((await (await admin(mf, "auth/session/check", { key })).json()).active, true);
  assert.equal((await admin(mf, "auth/session/revoke", { key })).status, 200);
  assert.equal((await (await admin(mf, "auth/session/check", { key })).json()).active, false);
});
