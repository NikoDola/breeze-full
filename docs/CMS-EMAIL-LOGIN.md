# Breeze email-code login

Implemented and hardened locally on 9 November 2026. All three authentication
findings in the [security review](CMS-EMAIL-LOGIN-SECURITY-REVIEW.md) are fixed
locally: logout revokes copied sessions, fabricated guesses do not lock another
browser's inbox, and known/unknown email requests behave consistently. Remembered
browsers expire after 30 days of inactivity, with a 90-day maximum lifetime.
Hosted deployment and genuine Resend delivery verification remain pending. No
verification emails were sent by the automated tests. Dependency advisories in
the review remain a separate update task.

## Who can sign in

Only these exact email addresses are approved:

- nikodola@gmail.com
- breezehc@gmail.com
- ranahbeard@gmail.com

Capitalization and surrounding spaces are normalized. Aliases, plus-addresses,
other addresses at the same domain and public registration are not enabled.
The server-only list is in `src/lib/cms/email-settings.ts`. The form never receives
that list. Removing an address there also rejects its existing sessions after
the updated server is running.

The sender is fixed to **Breeze admin <verification@nikodola.com>**, with replies
going to nikodola@gmail.com. All three approved inboxes get the same Breeze CMS
editing access. There is no user-management screen or separate permission roles.

Verification emails use the Resend template alias **admin-verification-code**.
Its **CODE** variable must be String type, and the template must be **Published**.
The generated six-digit string is passed to that variable, preserving leading
zeros. Resend supplies the template's subject and content; the app supplies its
fixed sender, recipient and reply-to. No separate plain-text/HTML body overrides
the design. If sending the template fails, the code is disabled as with other
delivery failures; there is no automatic plain-text fallback.

The alias is the default and needs no extra local/Vercel variable. To use another
published template with the same CODE variable, set `RESEND_LOGIN_TEMPLATE_ID`
in the corresponding Breeze environment and restart/redeploy it. Editing and
publishing the template's design in Resend updates the content used for later
sends. Make its expiry wording match the app's ten-minute code lifetime.

At integration time, Resend returned this template as Draft with a String CODE
variable and "Expires in 5 minutes" in its content. The owner must change that
wording to ten minutes and publish it before template delivery can be verified.
Template integration passed all ten focused session tests with mocked delivery
and the isolated production build; no real template email was sent by those tests.

## What the owner needs to do

1. In Resend, open **Domains**, add `nikodola.com`, and copy the DNS records Resend
   supplies to the DNS provider for that domain. Wait for the sending domain to
   show **Verified**. Preserve existing mailbox/MX settings; use the exact sending
   DNS records Resend supplies. A paid mailbox for verification@nikodola.com is
   not required just to send these codes.
2. Create a Resend API key with **Sending access**, restricted to `nikodola.com`.
   Save the value privately. The account's sample `onboarding@resend.dev` sender
   cannot replace domain verification for the three client inboxes.
3. For local Breeze testing, configure the value in
   **`breeze-web/.env.local`**:

   ```dotenv
   RESEND_API_KEY=re_your_actual_private_key
   ```

   A new `CMS_AUTH_SECRET` has already been generated in that same local file.
   Existing configuration was preserved. Restart Breeze's `npm run dev` so the
   new environment values load. Never paste either secret into chat or Git.
4. For a future hosted release, add **Production-only** `RESEND_API_KEY` and
   `CMS_AUTH_SECRET` to the Breeze Vercel project. Use a separate new 64-character
   hex secret for Production. Generate one locally with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Save it as a Secret in Vercel. Keep the matching live `CMS_WRITE_TOKEN`,
   `CMS_WORKER_URL`, `CMS_REVALIDATE_SECRET`, `CMS_LIVE_ORIGIN` and
   `CMS_LIVE_ENABLED=true`. Keep test mode disabled in Production.
5. Apply the database migrations and deploy the updated Worker **before** the
   matching Next.js release, using the rollout section below. A Vercel environment
   edit alone does not update an existing deployment.
6. After configuration/release, open `/admin-test/login` in the exact configured
   origin. Enter one approved email, click **Send verification code**, check that
   inbox (and Spam), and enter its six-digit code in the same browser. Sign out
   after testing. One genuine successful sign-in is sufficient; do not deliberately
   exhaust a real client's lockout or send quota.

For Preview, configure separate Preview `CMS_AUTH_SECRET` and preferably a separate
domain-restricted Resend key; preserve the existing `cms-testing` branch scope,
test origin and test Worker URL. The local secret is not a Production recovery key.

Official references:
[Resend domains](https://resend.com/docs/dashboard/domains/introduction),
[API keys](https://resend.com/docs/dashboard/api-keys/introduction),
[Vercel environment settings](https://vercel.com/docs/environment-variables/managing-environment-variables).

## Client flow and limits

- Enter an email, receive a code, then choose **Verify and sign in**. Passwords
  and the former Basic-auth route no longer authenticate. Old stateless sessions
  are invalidated by this release; everyone verifies once to remember the browser.
- Codes expire in ten minutes, are tied to the requesting browser and inbox,
  and are consumed atomically once. New delivered codes replace older codes for
  that browser/inbox; other browsers retain their own pending sign-in.
- Five failed verification attempts within an hour lock that source and the
  matching browser/inbox binding for one hour from the fifth failure. Unbound,
  expired or replayed attempts cannot poison another browser's counter. Further
  guesses do not extend the lock; resends, refreshing or switching IP do not reset
  the browser lock. A different browser/source can still use its correct pending
  code for the same email. Successful verification before lockout clears the
  relevant counters. Existing signed-in editing uses no code attempts.
- Sending is limited to one code per minute and five per hour for each source
  IP and each inbox, plus 50 per UTC day per Worker environment. These limits are
  independent of verification failures and persist across restarts. Reservations
  include unknown/dummy requests and failed sends, not just delivered emails.
  Local requests share one loopback bucket; users on one network can share a bucket.
- The Resend Free quota is shared by all usage in that Resend account. This app's
  daily cap is not an account-wide guarantee if other applications also send mail.
- A remembered browser returns directly to the editor without another code while
  its session is valid. Authorized CMS requests update its last activity in D1.
  Exactly 30 days without activity expires it; exactly 90 days from verification
  expires it even with ongoing use. Activity never moves the 90-day deadline or
  silently creates a replacement session. Verify email again after expiry.
- The persistent cookie contains a 256-bit random opaque credential. It expires
  after 90 days and is HttpOnly, SameSite=Strict, Path=/, plus Secure and __Host-
  on HTTPS. D1 stores its keyed hash, a hashed email and timestamps. It contains
  no MAC address, device fingerprint, plaintext email, verification code or secret.
  No localStorage/sessionStorage credential is used. Closing the browser preserves
  access; private browsing or clearing cookies can require a new code sooner.
- **Sign out** revokes that browser session in D1 before clearing the cookies.
  A copied cookie then fails authorization. Other devices keep their independent
  sessions. Explicit sign-out requires a new verification code next time; there
  is no second remembered-device token that survives logout. Rotating the auth
  secret or write token also invalidates sessions.
- Unknown emails get no email. All syntactically valid code requests share the
  same public generic message and 60-second resend wait, including private quota
  refusals. Keep the current challenge cookie when an early resend is refused so
  its existing code remains usable. Next after() performs delivery after the
  response, preventing provider latency/failures from identifying approved inboxes.
  Safe provider errors are logged privately as cms.auth.email-delivery-unavailable.
- Only an approved email with a valid delivered code can get a session. Provider
  failures/timeouts disable their codes and never trigger automatic resends.
  A lost background job leaves an unusable pending code which expires. Try again
  later or use the existing support link if no code arrives. The route has a
  30-second maximum duration for reservation, send and activation/invalidation.
- Every page/API authorization checks current D1 state without caching; logout
  revocation is effective on the next check. Session-store outages temporarily
  block admin access. A revocation outage shows the existing sign-out error and
  is never presented as a successful logout. Public website access is independent.

## Server configuration and storage

`CMS_AUTH_SECRET` is a dedicated Next-only 64-hex-character random secret. It keys
the purpose-separated session/code/browser/email hashes. Never
use `NEXT_PUBLIC_` for it or `RESEND_API_KEY`. The Worker receives neither secret
nor plaintext verification codes; Next calls the fixed Resend HTTPS API directly.
The three approved addresses and sender are server-side code settings, so no
`ADMIN_ALLOWED_EMAILS` variable is needed for Breeze. That root setting still
belongs to the separate business dashboard.

`CMS_TEST_USERNAME`, `CMS_TEST_PASSWORD`, `CMS_LIVE_USERNAME` and
`CMS_LIVE_PASSWORD` are retired for Breeze after this release. They may remain
in old private configurations, but the new app never authenticates with them.

Migration `0008_email_login.sql` adds separate challenge and send-budget tables
in the existing CMS D1 database and uses migration 0007's persistent failure
table. It changes no website content, drafts, publications or media. Codes and
browser secrets are stored only as HMAC hashes. Atomic D1 transactions reserve
sends and consume codes, including simultaneous requests. Failed/uncertain sends
retain their quota reservation and cannot authenticate. Old challenge/budget rows
are cleaned up when new requests arrive. General traffic limits remain separate.

Migration `0009_browser_sessions.sql` adds cms_browser_sessions with hashed ID,
hashed email, created_at, last_seen, expires_at and revoked_at. Session create/check/
revoke are authenticated server-to-Worker RPCs, never browser-facing Worker calls.
The Worker supplies timestamps and deadlines; a caller cannot extend them. An
atomic primary UPDATE checks revocation and both expiry limits while recording
activity. Logout sets revoked_at; a simultaneous activity update cannot clear it.
Old idle/absolutely expired records are pruned during new session creation.

## Hosted rollout

From `breeze-web/workers/cms/`, after the release is authorized:

```powershell
# Preview
npx wrangler d1 migrations apply DB --remote --config wrangler.jsonc
npx wrangler deploy --config wrangler.jsonc

# Production - separate target; run only for the intended live release
npx wrangler d1 migrations apply DB --remote --config wrangler.live.jsonc
npx wrangler deploy --config wrangler.live.jsonc
```

These Wrangler configs default to content writes disabled. Preserve the target's
existing deliberate write flag and secrets when deploying. Login itself also
works with content writes disabled. Check the authenticated Worker health
response reports `emailLoginReady: true` (table presence), then release the matching
Next.js source/environment. Never deploy Next before the new Worker endpoint is
ready. The health flag in the updated Worker requires all four login/session
tables, including cms_browser_sessions; an older Worker's flag is not proof of
these new endpoints. Local migrations 0007, 0008 and 0009 have been applied.
Before 0009, three consistent SQLite backups passed integrity checks in the
private backups/before-browser-sessions-20261109-175804 directory. The migration
changes no content, drafts, publications or media. No new API keys or UI fields
are needed for remembered sessions. Preserve the existing authentication secrets.

Remote acceptance scripts now require an existing verified-email Preview cookie
in the private `CMS_PROOF_SESSION_COOKIE` setting, including its cookie name.
They no longer use Basic credentials. The isolated local proof uses a generated
test session secret and disposable databases; no authentication bypass is exposed
by the application. Keep session cookies out of source control and logs.

## Verification

Completed locally on 9 November 2026 after hardening: 51 focused security/CMS
workflow checks passed. Next and Worker TypeScript, targeted source lint and the
isolated Next production build passed. A production-mode HTTP proof on a separate
temporary port with disposable D1 passed five groups: compiled page/API gates,
real Next after() completion, remembered-login redirects/CSRF, logout replay and
outage behavior, and idle/absolute expiry. It sent no real emails and stopped its
own temporary server. The normal development servers were not replaced.
The normal Breeze development stack was then started on localhost:3000 and
127.0.0.1:8787. Its login route and authenticated Worker health returned 200 with
emailLoginReady/schemaReady true. A scan of 497 current browser/public files found
no occurrence of the configured local auth, write-token or Resend secret values.

Automated checks use generated secrets, disposable local D1 databases and a
mock Resend transport. They cover all three approved inboxes, unknown inboxes,
cross-browser/identity attempts, exact expiry, one-use/concurrent verification,
five-failure lockout, attacker/victim separation, uniform known/unknown responses,
resend and hourly/daily budgets, provider errors/timeouts, secret rotation, CSRF,
secure cookies, copied-cookie revocation, concurrent session checks, independent
devices, exact 30-day/90-day boundaries, and rejection of old password/Basic paths.

From breeze-web/workers/cms:

```powershell
node --test tests/browser-sessions.test.mjs tests/email-login.test.mjs tests/session.test.mjs tests/security.test.mjs tests/login-lockout.test.mjs tests/throttle.test.mjs tests/workflow.test.mjs
# After producing the isolated .next-cms-proof build:
node tests/auth-http-proof.mjs
```

Real DNS verification, Resend sending permission and inbox delivery can only be
confirmed with the owner's configured account and one genuine sign-in. Automated success does not prove
that production credentials or DNS are configured.
