// Requires the isolated .next-cms-proof production build. Uses disposable D1 only.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdir, appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createWorker, migrate, root, token } from "./helpers.mjs";
import { loadNext } from "./next-auth-helpers.mjs";

const savedEnvironment = { ...process.env };
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const report = { environment: "isolated Next production server + disposable D1", checks: [] };
const check = message => { report.checks.push(message); console.log(`PASS: ${message}`); };
const logDirectory = join(root, ".local");
await mkdir(logDirectory, { recursive: true });
const log = join(logDirectory, "cms-auth-http-proof.log"); await writeFile(log, "");
let app, mf, gateway;
let sessionOutage = false;
try {
  mf = await createWorker();
  const db = await mf.getD1Database("DB"); await migrate(db);
  gateway = createServer(async (req, res) => {
    try {
      if (sessionOutage && req.url.startsWith("/api/admin/auth/session/")) { res.writeHead(503); res.end(); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const response = await mf.dispatchFetch(`http://worker.local${req.url}`, {
        method: req.method, headers: req.headers, ...(body.length ? { body } : {}),
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(502); res.end(); }
  });
  gateway.listen(0, "127.0.0.1"); await once(gateway, "listening");
  const reservation = createServer(); reservation.listen(0, "127.0.0.1"); await once(reservation, "listening");
  const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, NODE_ENV: "production", CMS_LOCAL_PROOF_BUILD: "true", CMS_LIVE_ENABLED: "false",
    CMS_TEST_ENABLED: "true", CMS_TEST_ORIGIN: origin, CMS_WORKER_URL: `http://127.0.0.1:${gateway.address().port}`,
    CMS_AUTH_SECRET: randomBytes(32).toString("hex"), CMS_WRITE_TOKEN: token,
    RESEND_API_KEY: "re_isolated_http_proof_no_real_email", VERCEL: "", VERCEL_ENV: "development" };
  Object.assign(process.env, env);
  app = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  for (const output of [app.stdout, app.stderr]) output.on("data", data => { void appendFile(log, data); });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw new Error("Isolated Next server exited; see private proof log.");
    try { if ((await fetch(origin+"/admin/login")).status === 200) { ready = true; break; } } catch { /* Starting. */ }
    await sleep(100);
  }
  assert.ok(ready, "Isolated server did not become ready.");
  const admin = await fetch(origin+"/admin", { redirect: "manual" });
  assert.equal(admin.status, 307); assert.equal(new URL(admin.headers.get("location"), origin).pathname, "/admin/login");
  for (const [legacy, canonical] of [["/admin-test", "/admin"], ["/admin-test/login", "/admin/login"],
    ["/admin-test/preview?pageId=global", "/admin/preview?pageId=global"]]) {
    const response = await fetch(origin+legacy, { redirect: "manual" });
    assert.equal(response.status, 308);
    const target = new URL(response.headers.get("location"), origin);
    assert.equal(target.pathname+target.search, canonical);
  }
  check("canonical /admin login and legacy redirects preserve the preview query without loops");
  const apiHeaders = { origin, "x-cms-request": "editor", "content-type": "application/json" };
  assert.equal((await fetch(origin+"/api/cms/editor")).status, 401);
  assert.equal((await fetch(origin+"/admin/preview")).status, 401);
  check("compiled editor and preview routes deny missing sessions");

  // This unknown address can never trigger the real Resend transport.
  const send = await fetch(origin+"/api/cms/session", { method: "POST", headers: apiHeaders,
    body: JSON.stringify({ action: "request-code", email: "isolated-security-proof@example.invalid" }) });
  assert.equal(send.status, 200); assert.equal((await send.json()).resendAfter, 60);
  let completed = false;
  for (let i = 0; i < 50; i++) {
    if ((await db.prepare("SELECT status FROM cms_email_login_challenges").first())?.status === "sent") { completed = true; break; }
    await sleep(50);
  }
  assert.ok(completed, "Next after() did not activate the isolated dummy challenge.");
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM cms_browser_sessions").first()).n, 0);
  check("actual Next after() completes background reservation without issuing a session or sending email");

  // Only the test harness knows this disposable server's signing secret/bearer.
  const auth = await loadNext("../../../src/lib/cms/access.ts");
  const issue = async () => `${auth.sessionCookieName()}=${await auth.createEditorSession("nikodola@gmail.com")}`;
  const cookie = await issue();
  const api = (cookie, extra = {}) => fetch(origin+"/api/cms/editor?pageId=home", { headers: { ...apiHeaders, cookie }, ...extra });
  assert.equal((await api(cookie)).status, 200);
  const editor = await fetch(origin+"/admin", { headers: { cookie }, redirect: "manual" });
  assert.equal(editor.status, 200); assert.match(editor.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  const preview = await fetch(origin+"/admin/preview", { headers: { cookie } });
  assert.equal(preview.status, 200); assert.match(preview.headers.get("content-security-policy"), /frame-ancestors 'self'/);
  const login = await fetch(origin+"/admin/login", { headers: { cookie }, redirect: "manual" });
  assert.equal(login.status, 307); assert.equal(new URL(login.headers.get("location"), origin).pathname, "/admin");
  assert.equal((await api(cookie, { method: "POST", headers: { ...apiHeaders, cookie, origin: "https://evil.example" }, body: "{}" })).status, 403);
  check("compiled API/page handlers accept the remembered browser, redirect login and reject CSRF");

  sessionOutage = true;
  assert.equal((await api(cookie)).status, 503);
  assert.equal((await fetch(origin+"/api/cms/session", { method: "DELETE", headers: { ...apiHeaders, cookie } })).status, 503);
  sessionOutage = false;
  const out = await fetch(origin+"/api/cms/session", { method: "DELETE", headers: { ...apiHeaders, cookie } });
  assert.equal(out.status, 200); assert.ok(out.headers.getSetCookie().every(value => /Max-Age=0/i.test(value)));
  assert.equal((await api(cookie)).status, 401);
  assert.equal((await fetch(origin+"/admin/preview", { headers: { cookie } })).status, 401);
  check("real logout revokes replayed cookies; session-state/revocation outages fail closed");

  const active = await issue(), now = Math.floor(Date.now()/1000), day = 86400;
  await db.prepare("UPDATE cms_browser_sessions SET created_at = ?, last_seen = ?, expires_at = ? WHERE revoked_at IS NULL")
    .bind(now-40*day, now-30*day, now+50*day).run();
  assert.equal((await api(active)).status, 401);
  const capped = await issue();
  await db.prepare("UPDATE cms_browser_sessions SET created_at = ?, last_seen = ?, expires_at = ? WHERE revoked_at IS NULL")
    .bind(now-90*day, now, now).run();
  assert.equal((await api(capped)).status, 401);
  check("compiled API enforces 30-day inactivity and 90-day maximum lifetime");
  await writeFile(join(logDirectory, "cms-auth-http-proof.json"), JSON.stringify(report, null, 2)+"\n");
} finally {
  if (app && app.exitCode === null) {
    const stopped = once(app, "exit"); app.kill();
    await Promise.race([stopped, sleep(5000)]);
  }
  if (gateway) { gateway.closeAllConnections(); await new Promise(resolve => gateway.close(resolve)); }
  if (mf) await mf.dispose();
  for (const name of Object.keys(process.env)) if (!(name in savedEnvironment)) delete process.env[name];
  Object.assign(process.env, savedEnvironment);
}
