import "server-only";
import { workerOrigin } from "./worker";

export async function authWorker(group: "email" | "session", action: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${workerOrigin()}/api/admin/auth/${group}/${action}`, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { Authorization: `Bearer ${process.env.CMS_WRITE_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("CMS sign-in protection unavailable.");
  const result = await response.json();
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Invalid sign-in protection result.");
  return result;
}
