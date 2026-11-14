import "server-only";
import { randomBytes } from "node:crypto";
import { cmsOrigin } from "./scope";
import { throttleEditor } from "./throttle";
import { emailAuthConfigured, loginDigest, loginEmailAllowed, loginEmailKeyAllowed, normalizeLoginEmail } from "./email-settings";
import { authWorker } from "./auth-worker";
import { SESSION_MAX_SECONDS } from "../../../cms/shared/login-policy";

export function editorEnabled() {
  return Boolean(cmsOrigin() && emailAuthConfigured() && (process.env.CMS_WRITE_TOKEN?.length ?? 0) >= 32);
}
export const SESSION_SECONDS = SESSION_MAX_SECONDS;
export function sessionCookieName() {
  return cmsOrigin()?.startsWith("https:") ? "__Host-breeze-cms-session" : "breeze-cms-session";
}
export function cookieValue(headers: Pick<Headers, "get">, name: string) {
  const prefix = `${name}=`;
  return headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(prefix))?.slice(prefix.length);
}
function sessionKey(value: string | undefined) {
  // Old stateless cookies are deliberately retired. No email or device address is in this token.
  return value && /^v3\.[a-f0-9]{64}$/.test(value)
    ? loginDigest("browser-session-v3", process.env.CMS_WRITE_TOKEN!, value) : null;
}
export async function createEditorSession(email: string) {
  if (!editorEnabled() || !loginEmailAllowed(email)) throw new Error("CMS sign-in is unavailable.");
  const value = `v3.${randomBytes(32).toString("hex")}`;
  const result = await authWorker("session", "create", { key: sessionKey(value), emailKey: loginDigest("email", normalizeLoginEmail(email)) });
  if (result.created !== true) throw new Error("CMS session could not be created.");
  return value;
}
export async function sessionAuthorized(headers: Pick<Headers, "get">) {
  if (!editorEnabled() || headers.get("host") !== new URL(cmsOrigin()!).host) return false;
  const key = sessionKey(cookieValue(headers, sessionCookieName()));
  if (!key) return false;
  const result = await authWorker("session", "check", { key });
  if (result.active === false) return false;
  if (result.active !== true || typeof result.emailKey !== "string") throw new Error("Invalid CMS session result.");
  return loginEmailKeyAllowed(result.emailKey);
}
export async function revokeEditorSession(headers: Pick<Headers, "get">) {
  const key = sessionKey(cookieValue(headers, sessionCookieName()));
  if (!key) return;
  const result = await authWorker("session", "revoke", { key });
  if (result.revoked !== true) throw new Error("CMS session could not be revoked.");
}
// Passwords and cached Basic headers cannot bypass verified-email sign-in.
export const authorized = sessionAuthorized;

export async function protectEditor(request: Request): Promise<Response | null> {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (!editorEnabled()) return Response.json({ error: "Not found." }, { status: 404, headers });
  try {
    if (!await authorized(request.headers)) return Response.json({ error: "Your session has expired. Please sign in again." }, { status: 401, headers });
  } catch {
    console.warn(JSON.stringify({ event: "cms.auth.session-protection-unavailable" }));
    return Response.json({ error: "Admin access is temporarily unavailable. Please try again shortly." }, { status: 503, headers });
  }
  if (!["GET", "HEAD"].includes(request.method) &&
    (request.headers.get("origin") !== cmsOrigin() || request.headers.get("x-cms-request") !== "editor")) {
    return Response.json({ error: "Invalid request origin." }, { status: 403, headers });
  }
  return null;
}
export async function protectEditorRequest(request: Request): Promise<Response | null> {
  if (editorEnabled() && request.headers.get("host") === new URL(cmsOrigin()!).host &&
      (request.headers.has("authorization") || cookieValue(request.headers, sessionCookieName()) !== undefined)) {
    const limited = await throttleEditor(request);
    if (limited) return limited;
  }
  return protectEditor(request);
}
