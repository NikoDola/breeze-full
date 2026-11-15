import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createWorker, migrate, token } from "./helpers.mjs";
import { loadNext, localAuthEnvironment } from "./next-auth-helpers.mjs";

const approved = ["nikodola@gmail.com", "breezehc@gmail.com", "ranahbeard@gmail.com"];
const origin = "http://localhost:3000", day = 86400;
const headers = { host: "localhost:3000", origin, "x-cms-request": "editor", "content-type": "application/json" };
const request = (body, extra = {}, method = "POST") => new Request(origin+"/api/cms/session", {
  method, headers: { ...headers, ...extra }, body: method === "POST" ? JSON.stringify(body) : undefined,
});
const cookies = response => response.headers.getSetCookie().map(value => value.split(";")[0]);
const sessionCookie = (s, response) => cookies(response).find(value => value.startsWith(s.auth.sessionCookieName()+"="));
async function setup(t) {
  const restore = localAuthEnvironment(), originalFetch = globalThis.fetch, originalWarn = console.warn;
  const mf = await createWorker(), background = [], warnings = [];
  const flush = async () => { while (background.length) await background.shift()(); };
  t.after(async () => { await flush(); restore(); globalThis.fetch = originalFetch; console.warn = originalWarn; await mf.dispose(); });
  console.warn = message => warnings.push(message);
  process.env.CMS_WRITE_TOKEN = token;
  const db = await mf.getD1Database("DB"); await migrate(db);
  const auth = await loadNext("../../../src/lib/cms/access.ts");
  const api = await loadNext("../../../src/featured/admin-test/session-api.ts", { after: task => background.push(task) });
  const emails = [];
  const state = { delivery: "ok", workerDown: false, throttleDown: false, activationTimeout: false };
  globalThis.fetch = async (url, init) => {
    if (url === "https://api.resend.com/emails") {
      const body = JSON.parse(init.body);
      assert.equal(body.from, "Breeze admin <verification@nikodola.com>");
      assert.equal(body.template.id, process.env.RESEND_LOGIN_TEMPLATE_ID || "admin-verification-code");
      assert.match(body.template.variables.CODE, /^\d{6}$/);
      assert.equal(body.text, undefined); assert.equal(body.html, undefined); assert.equal(body.subject, undefined);
      assert.match(init.headers["Idempotency-Key"], /^breeze-login\/[a-f0-9]{32}$/);
      emails.push({ ...body, code: body.template.variables.CODE });
      if (state.delivery === "timeout") throw new Error("timeout with secret provider details");
      return state.delivery === "ok" ? Response.json({ id: randomBytes(16).toString("hex") }) : Response.json({ message: "private provider error" }, { status: 403 });
    }
    if (url.endsWith("auth/throttle") ? state.throttleDown : state.workerDown) throw new Error("database offline");
    const response = await mf.dispatchFetch(url, init);
    if (state.activationTimeout && url.endsWith("/auth/email/complete") && JSON.parse(init.body).status === "sent") {
      state.activationTimeout = false;
      throw new Error("connection lost after activation");
    }
    return response;
  };
  const send = async (email = approved[0], cookie) => {
    const response = await api.POST(request({ action: "request-code", email }, cookie ? { cookie } : {}));
    await flush();
    return { response, cookie: cookies(response)[0], code: emails.at(-1)?.code };
  };
  const verify = (email, code, cookie) => api.POST(request({ action: "verify-code", email, code }, cookie ? { cookie } : {}));
  return { db, api, auth, emails, state, send, verify, flush, background, warnings };
}

test("approved inboxes receive one-use codes and a persistent opaque remembered-browser cookie", async t => {
  const s = await setup(t);
  for (const email of approved) {
    await s.db.prepare("UPDATE cms_email_login_send_limits SET last_sent = 0").run();
    const pending = await s.send(` ${email.toUpperCase()} `);
    assert.equal(pending.response.status, 200); assert.equal(s.emails.at(-1).to[0], email);
    const body = await pending.response.json();
    assert.equal(body.resendAfter, 60); assert.ok(!JSON.stringify(body).includes(pending.code));
    assert.match(pending.response.headers.get("set-cookie"), /HttpOnly.*SameSite=Strict/i);
    assert.equal(await s.auth.authorized(new Headers({ ...headers, cookie: pending.cookie })), false);
    const result = await s.verify(email, pending.code, pending.cookie);
    assert.equal(result.status, 200);
    const session = sessionCookie(s, result);
    assert.match(session, /=v3\.[a-f0-9]{64}$/); assert.ok(!session.includes(email));
    assert.match(result.headers.get("set-cookie"), /Max-Age=7776000/i);
    assert.equal(await s.auth.authorized(new Headers({ ...headers, cookie: session })), true);
    assert.equal((await s.verify(email, pending.code, pending.cookie)).status, 401);
  }
  for (const table of ["cms_email_login_challenges", "cms_browser_sessions"]) {
    const raw = JSON.stringify((await s.db.prepare(`SELECT * FROM ${table}`).all()).results);
    for (const email of approved) assert.ok(!raw.includes(email));
    for (const sent of s.emails) assert.ok(!raw.includes(JSON.stringify(sent.code)));
  }
});

test("a configured published Resend template receives the actual code, including its string type", async t => {
  const s = await setup(t); process.env.RESEND_LOGIN_TEMPLATE_ID = "custom-published-login";
  const pending = await s.send();
  assert.equal(s.emails[0].template.id, "custom-published-login");
  assert.deepEqual(Object.keys(s.emails[0].template.variables), ["CODE"]);
  assert.equal((await s.verify(approved[0], s.emails[0].template.variables.CODE, pending.cookie)).status, 200);
});

test("unknown inboxes receive no email or session, and old password/Basic/stateless cookies are retired", async t => {
  const s = await setup(t), unknown = await s.send("unknown@example.com");
  assert.equal(unknown.response.status, 200); assert.equal(s.emails.length, 0);
  assert.equal((await s.verify("unknown@example.com", "123456", unknown.cookie)).status, 401);
  assert.equal((await s.api.POST(request({ username: "editor", password: "old password" }))).status, 400);
  assert.equal(await s.auth.authorized(new Headers({ ...headers, authorization: "Basic ZWRpdG9yOnBhc3N3b3Jk" })), false);
  for (const value of ["old-payload.old-signature", "v3."+"a".repeat(64), "[object Promise]"]) {
    assert.equal(await s.auth.authorized(new Headers({ ...headers, cookie: `${s.auth.sessionCookieName()}=${value}` })), false);
  }
  await assert.rejects(s.auth.createEditorSession("unknown@example.com"));
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM cms_browser_sessions").first()).n, 0);
});

test("CSRF, malformed input and wrong hosts never schedule email; codes remain browser/inbox-bound", async t => {
  const s = await setup(t), body = { action: "request-code", email: approved[0] };
  assert.equal((await s.api.POST(request(body, { origin: "https://evil.example" }))).status, 403);
  assert.equal((await s.api.POST(request(body, { host: "evil.example" }))).status, 404);
  assert.equal((await s.api.POST(request({ ...body, extra: true }))).status, 400);
  assert.equal((await s.api.POST(request({ ...body, email: "<nikodola@gmail.com>" }))).status, 400);
  assert.equal(s.background.length, 0); assert.equal(s.emails.length, 0);
  const pending = await s.send();
  assert.equal((await s.verify(approved[0], pending.code)).status, 401);
  assert.equal((await s.verify(approved[1], pending.code, pending.cookie)).status, 401);
  assert.equal((await s.verify(approved[0], pending.code, pending.cookie)).status, 200);
});

test("five wrong codes lock the offending browser/source for an hour across resends and spoofed headers", async t => {
  const s = await setup(t), pending = await s.send();
  const wrong = pending.code === "111111" ? "222222" : "111111";
  for (let i = 0; i < 2; i++) assert.equal((await s.verify(approved[0], wrong, pending.cookie)).status, 401);
  await s.db.prepare("UPDATE cms_email_login_send_limits SET last_sent = 0").run();
  const resent = await s.send(approved[0], pending.cookie);
  const wrongAgain = resent.code === "111111" ? "222222" : "111111";
  for (let i = 0; i < 2; i++) assert.equal((await s.verify(approved[0], wrongAgain, resent.cookie)).status, 401);
  const fifth = await s.verify(approved[0], wrongAgain, resent.cookie);
  assert.equal(fifth.status, 429); assert.equal(fifth.headers.get("retry-after"), "3600");
  assert.equal((await s.verify(approved[0], resent.code, resent.cookie)).status, 429);
  const retry = await s.api.POST(request({ action: "request-code", email: approved[0] }, { cookie: resent.cookie, "x-forwarded-for": "203.0.113.5" }));
  await s.flush();
  assert.equal(retry.status, 200, "private send refusal uses the same generic response");
  assert.equal(cookies(retry)[0], resent.cookie); assert.equal(s.emails.length, 2);
  const cookie = `${s.auth.sessionCookieName()}=${await s.auth.createEditorSession(approved[0])}`;
  assert.equal(await s.auth.protectEditorRequest(new Request(origin+"/api/cms/editor", { headers: { ...headers, cookie } })), null);
});

test("cooldowns and delivery errors/timeouts have the same generic response and never activate failed codes", async t => {
  const s = await setup(t), pending = await s.send(), expected = await pending.response.json();
  const early = await s.send(approved[0], pending.cookie);
  assert.equal(early.response.status, 200); assert.deepEqual(await early.response.json(), expected);
  assert.equal(early.cookie, pending.cookie); assert.equal(s.emails.length, 1);
  for (const outcome of ["error", "timeout"]) {
    await s.db.prepare("UPDATE cms_email_login_send_limits SET last_sent = 0").run();
    s.state.delivery = outcome;
    const failed = await s.send(approved[0], pending.cookie);
    assert.equal(failed.response.status, 200); assert.deepEqual(await failed.response.json(), expected);
    assert.equal((await s.verify(approved[0], failed.code, failed.cookie)).status, 401);
  }
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM cms_email_login_challenges WHERE status = 'failed'").first()).n, 2);
  const deliveryWarnings = s.warnings.map(value => JSON.parse(value)).filter(value => value.event === "cms.auth.email-delivery-unavailable");
  assert.deepEqual(deliveryWarnings, [
    { event: "cms.auth.email-delivery-unavailable", stage: "provider", reason: "rejected", providerStatus: 403 },
    { event: "cms.auth.email-delivery-unavailable", stage: "provider", reason: "unavailable" },
  ]);
  const logs = JSON.stringify(s.warnings);
  for (const privateValue of [approved[0], "private provider error", "secret provider details", process.env.RESEND_API_KEY, ...s.emails.map(value => value.code)]) {
    assert.ok(!logs.includes(privateValue));
  }
});

test("provider work happens after the response; latency and activation failures cannot expose approved emails", async t => {
  const s = await setup(t); s.state.activationTimeout = true;
  const response = await s.api.POST(request({ action: "request-code", email: approved[0] }));
  assert.equal(response.status, 200); assert.equal(s.emails.length, 0); assert.equal(s.background.length, 1);
  assert.match((await response.json()).message, /will arrive shortly/);
  await s.flush();
  assert.equal(s.emails.length, 1);
  assert.equal((await s.db.prepare("SELECT status FROM cms_email_login_challenges").first()).status, "failed");
  assert.deepEqual(s.warnings.map(value => JSON.parse(value)).find(value => value.event === "cms.auth.email-delivery-unavailable"),
    { event: "cms.auth.email-delivery-unavailable", stage: "activation", reason: "unavailable", providerStatus: 200 });
  assert.equal((await s.verify(approved[0], s.emails[0].code, cookies(response)[0])).status, 401);
});

test("missing configuration and Worker outages fail closed for known and unknown emails, access and logout", async t => {
  const s = await setup(t), value = await s.auth.createEditorSession(approved[0]);
  const cookie = `${s.auth.sessionCookieName()}=${value}`;
  process.env.RESEND_API_KEY = "";
  for (const email of [approved[0], "unknown@example.com"]) assert.equal((await s.send(email)).response.status, 503);
  process.env.RESEND_API_KEY = "re_test"; s.state.workerDown = true;
  for (const email of [approved[0], "unknown@example.com"]) assert.equal((await s.send(email)).response.status, 503);
  assert.equal((await s.verify(approved[0], "123456")).status, 503);
  assert.equal((await s.auth.protectEditorRequest(new Request(origin, { headers: { ...headers, cookie } }))).status, 503);
  const out = await s.api.DELETE(request(null, { cookie }, "DELETE"));
  assert.equal(out.status, 503); assert.equal(out.headers.getSetCookie().length, 0);
  s.state.workerDown = false; s.state.throttleDown = true;
  assert.equal(await s.auth.protectEditorRequest(new Request(origin, { headers: { ...headers, cookie } })), null,
    "an independent general traffic limiter outage does not bypass the live session check");
});

function previewRequest(ip, body, cookie, method = "POST") {
  const preview = process.env.CMS_TEST_ORIGIN;
  return new Request(preview+"/api/cms/session", { method,
    headers: { ...headers, host: new URL(preview).host, origin: preview, "x-vercel-forwarded-for": ip, ...(cookie ? { cookie } : {}) },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
}
function preview() {
  Object.assign(process.env, { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cms-testing",
    CMS_TEST_ORIGIN: "https://breeze-full-git-cms-testing-nikodolas-projects.vercel.app", CMS_WORKER_URL: "https://breeze-test-api.nikodola.workers.dev" });
}

test("HTTPS uses persistent host-only Secure/HttpOnly/Strict cookies and ordinary network changes preserve the session", async t => {
  const s = await setup(t); preview();
  const send = await s.api.POST(previewRequest("203.0.113.9", { action: "request-code", email: approved[0] }));
  await s.flush();
  assert.equal(send.status, 200); assert.match(send.headers.get("set-cookie"), /^__Host-breeze-cms-challenge=/);
  assert.match(send.headers.get("set-cookie"), /; Secure(?:;|$)/i);
  assert.ok(!send.headers.get("set-cookie").includes("Domain="));
  const login = await s.api.POST(previewRequest("203.0.113.9", { action: "verify-code", email: approved[0], code: s.emails[0].code }, cookies(send)[0]));
  const cookie = sessionCookie(s, login), raw = login.headers.getSetCookie().find(item => item.startsWith("__Host-breeze-cms-session="));
  assert.equal(login.status, 200); assert.match(raw, /; Secure(?:;|$)/i);
  assert.match(raw, /HttpOnly/i); assert.match(raw, /SameSite=Strict/i); assert.match(raw, /Max-Age=7776000/i);
  assert.ok(!raw.includes("Domain="));
  assert.equal(await s.auth.protectEditorRequest(previewRequest("198.51.100.25", null, cookie, "GET")), null);
  assert.equal(s.emails.length, 1, "returning on another network does not request a code");
});

test("tampered, wrong-host, wrong-scope, rotated-secret and no-longer-approved sessions are rejected", async t => {
  const s = await setup(t), value = await s.auth.createEditorSession(approved[0]);
  const h = new Headers({ ...headers, cookie: `${s.auth.sessionCookieName()}=${value}` });
  assert.equal(await s.auth.authorized(h), true);
  h.set("cookie", `${s.auth.sessionCookieName()}=${value}x`); assert.equal(await s.auth.authorized(h), false);
  h.set("cookie", `${s.auth.sessionCookieName()}=${value}`); h.set("host", "evil.example"); assert.equal(await s.auth.authorized(h), false);
  h.set("host", "localhost:3000");
  for (const name of ["CMS_AUTH_SECRET", "CMS_WRITE_TOKEN"]) {
    const saved = process.env[name]; process.env[name] = randomBytes(32).toString("hex");
    if (name === "CMS_WRITE_TOKEN") {
      await assert.rejects(s.auth.authorized(h), /protection unavailable/);
    } else assert.equal(await s.auth.authorized(h), false);
    process.env[name] = saved;
  }
  const { loginDigest } = await loadNext("../../../src/lib/cms/email-settings.ts");
  await s.db.prepare("UPDATE cms_browser_sessions SET email_key = ?").bind(loginDigest("email", "unknown@example.com")).run();
  assert.equal(await s.auth.authorized(h), false);
  preview(); h.set("host", new URL(process.env.CMS_TEST_ORIGIN).host);
  h.set("cookie", `${s.auth.sessionCookieName()}=${value}`); assert.equal(await s.auth.authorized(h), false);
});

test("logout revokes a copied session before reporting success and leaves a separate browser signed in", async t => {
  const s = await setup(t), pending = await s.send();
  const login = await s.verify(approved[0], pending.code, pending.cookie), cookie = sessionCookie(s, login);
  const other = `${s.auth.sessionCookieName()}=${await s.auth.createEditorSession(approved[0])}`;
  assert.equal((await s.api.DELETE(request(null, { cookie, origin: "https://evil.example" }, "DELETE"))).status, 403);
  const out = await s.api.DELETE(request(null, { cookie }, "DELETE"));
  assert.equal(out.status, 200); assert.equal(out.headers.getSetCookie().length, 2);
  assert.ok(out.headers.getSetCookie().every(item => /Max-Age=0/i.test(item)));
  assert.equal((await s.auth.protectEditorRequest(new Request(origin+"/api/cms/editor", { headers: { ...headers, cookie } }))).status, 401);
  assert.equal(await s.auth.protectEditorRequest(new Request(origin+"/api/cms/editor", { headers: { ...headers, cookie: other } })), null);
});

test("idle/absolute expiry are enforced by the server and do not silently renew or create new sessions", async t => {
  const s = await setup(t), cookie = `${s.auth.sessionCookieName()}=${await s.auth.createEditorSession(approved[0])}`;
  const h = new Headers({ ...headers, cookie }), now = Math.floor(Date.now()/1000);
  await s.db.prepare("UPDATE cms_browser_sessions SET created_at = ?, last_seen = ?, expires_at = ?")
    .bind(now-40*day, now-29*day, now+50*day).run();
  assert.equal(await s.auth.authorized(h), true);
  assert.ok((await s.db.prepare("SELECT last_seen FROM cms_browser_sessions").first()).last_seen >= now);
  await s.db.prepare("UPDATE cms_browser_sessions SET last_seen = ?").bind(now-30*day).run();
  assert.equal(await s.auth.authorized(h), false);
  await s.db.prepare("UPDATE cms_browser_sessions SET created_at = ?, last_seen = ?, expires_at = ?")
    .bind(now-90*day, now, now).run();
  assert.equal(await s.auth.authorized(h), false);
  assert.equal((await s.db.prepare("SELECT COUNT(*) AS n FROM cms_browser_sessions").first()).n, 1);
  assert.equal(s.emails.length, 0);
});

test("known/unknown requests share statuses, body, cooldown and failed-code lock behavior", async t => {
  const s = await setup(t); preview();
  const bodies = [], challenges = [];
  for (const [index, email] of [approved[0], "unknown@example.com"].entries()) {
    let cookie;
    for (let i = 0; i < 6; i++) {
      const response = await s.api.POST(previewRequest(`203.0.113.${50+index}`, { action: "request-code", email }, cookie));
      assert.equal(response.status, 200); assert.equal(response.headers.get("retry-after"), null);
      bodies.push(await response.json()); cookie = cookies(response)[0]; await s.flush();
    }
    challenges.push(cookie);
  }
  for (const body of bodies) assert.deepEqual(body, bodies[0]);
  assert.equal(s.emails.length, 1);
  const wrong = s.emails[0].code === "111111" ? "222222" : "111111";
  for (const [index, email] of [approved[0], "unknown@example.com"].entries()) {
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await s.api.POST(previewRequest(`203.0.113.${50+index}`,
      { action: "verify-code", email, code: wrong }, challenges[index]))).status);
    assert.deepEqual(statuses, [401,401,401,401,429]);
  }
});

test("five fabricated attempts from another source cannot block the victim's legitimate code", async t => {
  const s = await setup(t); preview();
  const pending = await s.api.POST(previewRequest("203.0.113.70", { action: "request-code", email: approved[0] }));
  await s.flush(); const code = s.emails[0].code;
  for (let i = 0; i < 5; i++) {
    await s.api.POST(previewRequest("203.0.113.71", { action: "verify-code", email: approved[0], code: "000000" }));
  }
  const legitimate = await s.api.POST(previewRequest("203.0.113.70", { action: "verify-code", email: approved[0], code }, cookies(pending)[0]));
  assert.equal(legitimate.status, 200);
});
