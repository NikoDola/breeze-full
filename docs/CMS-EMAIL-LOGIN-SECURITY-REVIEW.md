# Email verification security review

Reviewed 9 November 2026 against Breeze commit `a3b5253` (`change template`).
Scope: email-code requests and verification, D1 attempt accounting, session
cookies, logout, API/page authorization, secret exposure and production dependency
advisories. This was a local source review with isolated reproductions, not a
production penetration test. No real verification emails were sent and no live
client data, credentials, authentication behavior or deployments were changed.

**Original audit result: three confirmed authentication weaknesses. All three
are now fixed locally as described below; hosted deployment is pending.** No way to
obtain a new session without a valid approved-inbox code was found in this review.
That is a bounded finding, not a guarantee that the application is vulnerability-free.

## Remediation completed on 9 November

The original findings below describe commit `a3b5253`, before these fixes.

- Session credentials are now opaque 256-bit random cookies. Migration 0009 adds
  D1 records containing only a scope-keyed credential hash, hashed email, creation,
  last-activity, absolute-expiry and revocation timestamps. Every authorization
  checks current D1 state without an authentication-result cache. Logout revokes
  the record before clearing cookies or reporting success. A copied cookie is
  rejected on the next request; other browser sessions remain valid. Database
  outages fail closed for access, issuance and logout.
- The owner's requested remembered-session policy is 30 days without authorized
  CMS requests, capped at 90 days from verification. Activity updates last_seen,
  never the absolute expiry. The persistent cookie expires after 90 days. Old
  stateless cookies are rejected; everyone verifies once after this release.
- Five failed codes lock the source and the relevant browser/inbox binding,
  rather than the entire inbox across browsers. Browser accounting requires a
  matching, unexpired challenge/binding; fabricated attempts affect their own
  source. Locks persist across resends and IP changes for that browser, without
  disabling another browser's correct pending code. Shared-network source limits
  and email-send quotas remain deliberate abuse controls, so this is not a claim
  that every possible resource-exhaustion attack has been eliminated.
- Every syntactically valid email follows the same private reservation/configuration
  path and public generic response with a 60-second resend wait. Known and unknown
  addresses have the same failed-code accounting. Next after() runs provider work
  after the response; unknown emails receive no message. Provider latency/errors
  therefore do not determine the public response. Delivery failures disable codes
  and emit a safe private event. Quota reservations include dummy unknown requests
  and persist on failures; private quota details are not exposed.

Verification: 51 focused authentication/security/CMS workflow tests passed,
including the three original exploit cases and exact idle/absolute expiry edges.
Next and Worker TypeScript, targeted source lint and the isolated production build
passed. A real HTTP proof against that compiled build and disposable D1 confirmed
after() completion, independent page/API gates, remembered-login redirect, CSRF,
logout replay rejection, protection outages and both expiry limits. No real emails
were sent. Temporary proof servers were stopped. Migration 0009 was applied locally
after three verified backups; no hosted deployment or remote migration occurred.

Production dependency advisories below remain a separate update task.

## 1. Medium: signing out does not revoke the session on the server

Locations: `src/featured/admin-test/session-api.ts:50` and
`src/lib/cms/access.ts:28`.

DELETE clears the browser's session/challenge cookies. Authorization subsequently
checks only the cookie signature, approved email and expiry; it never checks a
server-side session record or revocation list. A copy obtained before sign-out
remains authorized for the rest of the eight-hour lifetime, including from a
different IP. This requires possession of a valid session cookie; it is not a
cookie-guessing or signature-forgery vulnerability.

Reproduced with a successful mocked-email login: logout returned 200; replaying
the original cookie from another source still passed `protectEditorRequest`.
The existing test checks that logout emits expired cookies, not that replay fails.

Recommended fix: persist a hashed session identifier and server-side expiry or a
revocation record in D1. Revoke it on logout and consult current session state at
every protected page/API authorization boundary. Fail closed when required
session state cannot be checked. Keep the signed, HttpOnly, Secure, host-only
cookie and absolute expiry. Test logout replay, separate concurrent sessions,
revocation outages and independent API authorization.

Deleting a cookie alone does not invalidate a stolen copy, as described in the
[OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## 2. Medium: unauthenticated requests can lock another inbox for one hour

Locations: `src/lib/cms/email-login.ts:96` and
`workers/cms/src/email-login.ts:108`.

Verification with no challenge cookie fabricates a random challenge ID/binding
and still calls the Worker. The Worker unconditionally increments the supplied
email's failure counter, even when no matching challenge/binding exists. Five
such requests lock that inbox across all IPs and browsers. Origin/custom-header
checks block browser CSRF but do not stop a direct HTTP client constructing these
public request headers.

Reproduction in disposable D1:

- A legitimate browser requested a code.
- Another source submitted five guesses without any challenge cookie.
- Responses were 401, 401, 401, 401, 429.
- The legitimate browser's correct code then returned 429 with Retry-After 3600.

This prevents sign-in; it does not give the attacker editing access or take down
the public website. Already signed-in sessions continue working. The existing
five-attempt tests deliberately use a real challenge and miss this case.

Minimum fix: count invalid/unbound attempts against the requesting source, and
only attribute failures to an inbox after validating an outstanding challenge's
ID, email and browser binding. Keep those checks and counter updates atomic.

That minimum change does not eliminate the broader tradeoff: an attacker can
request their own challenge for a known inbox. An unconditional inbox-wide lock
can therefore still be abused. Retain the requested five-failure/one-hour rule
for the relevant source/browser challenge, and deliberately design the
cross-source abuse controls so they do not let one stranger disable every valid
browser. Keep durable send limits and test distributed guesses/resends as well as
victim availability. This needs a coordinated policy change, not simply removal
of the inbox limit. [OWASP notes this lockout denial-of-service tradeoff](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

## 3. Low: resend responses reveal whether an email is approved

Location: `src/lib/cms/email-login.ts:61`.

Unknown emails return early with generic success, before any persistent send
reservation. Approved emails use the Worker and Resend. Two rapid requests
produce 200 then 429 for an approved address; an unknown address produces 200
then 200. Missing provider configuration, delivery errors and response time can
also distinguish the branches. The generic success message alone does not hide
the allowlist. This reveals membership, not the code or mailbox contents.

Recommended fix: make externally visible request statuses, bodies, cooldown
behavior and timing independent of approval status. Keep email delivery restricted
to approved addresses. A durable queued/background delivery step can separate
provider latency/errors from the public response, with diagnostics available only
to the operator. Do not replace this with unlimited sends or disable rate limits.
Add unknown/approved response-equivalence checks, including failure conditions.

## Production dependencies: update, but distinguish alerts from proven exploits

`npm audit --omit=dev --json` reported four affected package entries: Next.js
(critical), Zod (high), and the `@vercel/cli-config` / `@vercel/oidc` dependency
chain (high). These are not four independently reproduced attacks against Breeze.

Installed versions were Next 16.3.8, Sharp 0.35.5, OIDC 4.0.0, CLI-config 0.3.1 and
Zod 4.1.11. Audit offered Next 16.4.5 and OIDC 4.0.7 as updates.

- The [Next image-optimization advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw)
  lists Sharp >=0.35.5 as a workaround. `npm ls` confirmed Next resolves the
  existing fixed Sharp 0.35.5 here.
- The [Server Actions denial-of-service advisory](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r)
  requires at least one Server Action. No `use server` directive was found in
  Breeze source during this review.
- The [typed-array cache advisory](https://github.com/vercel/next.js/security/advisories/GHSA-673q-mjm6-r5xr)
  requires an affected `use cache` function. None was found in Breeze source.
  The maintainer nevertheless recommends upgrading.
- The Zod alert concerns oversized constrained collections. Its installed chain
  here parses Vercel CLI configuration; no public login input path reaching that
  parser was established. Do not describe this as demonstrated remote code
  execution or an authentication bypass.

Upgrade the affected dependencies deliberately, check the installed Next guides,
and rerun the focused suite plus the production build. No package changes were
made in this review. Development dependencies and the independent root app were
outside this dependency audit.

## Protections verified and boundaries

The existing 29 focused tests passed:

```powershell
# From breeze-web/workers/cms/
node --test tests/email-login.test.mjs tests/session.test.mjs tests/security.test.mjs tests/login-lockout.test.mjs tests/throttle.test.mjs
```

Coverage includes approved email checks, six-digit random codes, purpose-separated
keyed hashes, browser binding, expiry, atomic one-use/concurrent verification,
persistent limits, fail-closed delivery/verification, CSRF, cookie attributes,
signature tampering, secret rotation, scope separation and rejection of old
password/Basic access. Passing those tests does not cover the three findings above.

The original local-only reproduction script is in the workspace's ignored
`tmp/cms-verification-security-review.mjs`. It uses generated secrets, mocked
Resend delivery and disposable D1; it asserts the three current vulnerabilities
to establish the pre-fix evidence. It is historical and is expected to fail against
the repaired implementation. Current regression tests are in session.test.mjs,
email-login.test.mjs and browser-sessions.test.mjs; the compiled HTTP check is
auth-http-proof.mjs. Do not treat the original script as a current passing test.

A scan of 522 existing browser/public JS, JSON and source-map files found no
occurrence of the current local CMS_AUTH_SECRET, CMS_WRITE_TOKEN or RESEND_API_KEY.
The scan did not print secret values. Git tracks `.env.example`, not the private
environment files, and the checked `.env.local` / `.local` credential files are
ignored. This does not audit historical commits, hosted artifacts or provider logs.

Admin framing protection is enforced. The more comprehensive script policy is
currently **report-only** in `src/proxy.ts:34`; it does not block script injection.
No XSS was demonstrated in this review. Enforcing the policy after compatibility
testing is a further hardening task. Email-code access is one factor: compromise
of an approved mailbox permits sign-in. Protect those mailboxes and the Resend,
Vercel and Cloudflare accounts with MFA.

Production rollout, deployed secrets, domain verification, the current published
Resend template and genuine inbox delivery were not inspected or changed in the
remediation. The fixes require the coordinated Worker/D1/Next rollout documented
in CMS-EMAIL-LOGIN.md. Production dependency updates remain outstanding.
