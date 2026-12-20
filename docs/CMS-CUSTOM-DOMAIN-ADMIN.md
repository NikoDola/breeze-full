# Breeze admin on the client domain

Released 15 November 2026. The owner selected
`https://www.breezehc.com/admin` as the client entry point. It now redirects to
the email-code login form at `/admin/login` on the same origin. The owner
confirmed a successful genuine sign-in on that client domain after release.

## What the error means

The public homepage at `https://www.breezehc.com/` returned HTTP 200 from Vercel.
Both its `/admin` and the old Vercel address's `/admin` returned HTTP 404 with
`{"error":"Not found."}`. The domain reaches the application; this is the CMS
security response, not evidence that the public website or DNS is down.

The server intentionally hides admin routes when its deployment scope, origin
or required authentication configuration is invalid. The earlier source pinned
production CMS access to `https://breeze-full.vercel.app`. The live Worker's
authenticated health response reported live storage, writes enabled and content
schema readiness, but no `emailLoginReady` field. That Worker does not provide
the updated login readiness evidence. Production Vercel variable values and
remote migration status could not be checked: both saved provider sign-ins had
expired and their refresh attempts failed. Do not claim a particular production
secret is missing until those settings are inspected. After the owner renewed
both provider sign-ins, production variable metadata confirmed that
`CMS_AUTH_SECRET` was absent. A new independent Production-only secret was added;
the existing Resend, write and revalidation credentials were preserved.

## Released behavior

- `/admin` opens the editor for a verified browser; otherwise it redirects to
  `/admin/login`. `/admin/preview` remains protected and same-origin frameable.
- Old `/admin-test` paths redirect permanently to matching `/admin` paths,
  preserving preview query parameters.
- The shared live-origin constant, Worker upload origin and example Next
  environment now pin `https://www.breezehc.com` exactly. Alternate Vercel hosts,
  the bare domain, Preview and unrelated origins cannot authenticate or upload.
  Use the exact www URL for sign-in; any bare-domain redirect belongs to the
  existing public domain configuration.
- Codes retain the approved server-only email list, same-browser binding,
  ten-minute expiry, one-use verification, durable budgets and revocable sessions.
- The existing Resend template was backed up, corrected to ten-minute wording
  and published. The owner confirmed a local code reached Inbox. This does not
  by itself prove production email delivery. After rollout, the owner separately
  confirmed successful genuine sign-in on the client domain.

The one-page client PDF is in the parent workspace at
`output/pdf/admin_manual_breeze-login.pdf`. It uses the selected client URL and
describes the released and owner-verified email-code flow.

## Release evidence

- GitHub main commit: `a11ce1d4dd395d18afc1152e5315c4f46507d287`.
  It contains the 23 login/domain source, configuration and test files only;
  unrelated local styling edits were preserved and excluded from this release.
- Vercel Production deployment: `dpl_EL3DqYSqBmw3VSLQjSdSTiyQpwgb`, Ready,
  `breeze-full-2bo8n6ui1-nikodolas-projects.vercel.app`.
  Previous deployment: `dpl_AVmpWngUh9qhBEWH3FV9vUU3kHwu`.
- Live Worker: `ac0c3db6-61c2-4b4b-895b-d53993d8d340`.
  Previous Worker version: `9304cf8c-f5cd-4871-b0be-c399c14e51b2`.
  Its authenticated health returned environment live, writes enabled,
  `schemaReady: true`, `emailLoginReady: true` before the Next release.
- A consistent production SQL export in the ignored
  `.local/live-admin-release-20261115/` directory was restored into an in-memory
  SQLite database and passed integrity checking before migration. Migrations
  0005-0009 were reviewed and applied successfully. Existing content counts
  remained 29 pages, 29 drafts, 47 revisions, 11 media assets and 2 revision/media
  associations. No content editing or publishing was used for acceptance.
- Read-only live HTTP checks passed: `/admin` returns 307 to `/admin/login`, the
  login returns 200 with the email field and Send verification code button,
  old login/preview links redirect with queries preserved, and anonymous preview
  and editor API access return 401. Admin routes retain noindex and framing
  restrictions. Vercel normalizes the old base alias through `/admin/`; following
  that chain reaches the same login without a loop. The bare domain redirects
  to www, the public homepage returns 200, and the old Vercel admin hostname is
  rejected. Private evidence is in the same ignored release directory.
- Local validation: 62 focused tests, Next production build, Worker TypeScript,
  targeted lint and six compiled HTTP proof groups passed. Tests use disposable
  databases and mocked email. Temporary proof servers were stopped.
- The owner confirmed successful real email-code sign-in at
  `https://www.breezehc.com/admin`. The private recovery environment was backed
  up, its origin updated and the new independent auth secret preserved there.
  Existing credentials were retained.

## Procedure for a future coordinated release

The owner requested making this exact live admin URL work. If needed, restore account
access with `npx vercel login` from the Breeze project and `npx wrangler login`
from `workers/cms/`. Never paste tokens or credentials into chat.

1. Confirm the connected Vercel project is `breeze-full`
   (`prj_w0vgYQ8eOEMOt6ftAqPcaPRu8rTV`) under its existing team, Production/main,
   and that `www.breezehc.com` belongs to it. Record the current production
   deployment ID for rollback. Inspect production variable names/configuration
   without printing secret values.
2. Confirm Cloudflare's target is `breeze-live-api` and D1 is `breeze-live-db`
   (`829be11e-abe5-4e7f-b6d2-7816cdcb5709`). Export the database to a private,
   dated backup and verify it before applying pending migrations. List pending
   migrations with `npx wrangler d1 migrations list DB --remote --config
   wrangler.live.jsonc`; apply them with `npx wrangler d1 migrations apply DB
   --remote --config wrangler.live.jsonc`. Email login needs 0007, 0008 and 0009.
   These add authentication storage and preserve website content/media.
3. Deploy the matching live Worker before Next. The tracked config intentionally
   defaults to content writes disabled. The live health check on 15 November
   showed writes enabled; preserve that deliberate setting with
   `npx wrangler deploy --config wrangler.live.jsonc --var CMS_WRITES_ENABLED:true`
   after reconfirming the current setting. Preserve its existing write and
   monitoring secrets. Verify authenticated health returns environment live,
   `schemaReady: true` and `emailLoginReady: true`.
4. Set Production-only `CMS_LIVE_ORIGIN=https://www.breezehc.com`, with
   `CMS_LIVE_ENABLED=true` and the existing exact live Worker URL. Preserve
   matching `CMS_WRITE_TOKEN` and `CMS_REVALIDATE_SECRET`. Inspect before changing
   secrets: retain an existing valid production `CMS_AUTH_SECRET`; if absent,
   generate an independent 64-hex-character random value and store it privately.
   Configure a domain-restricted Resend sending key in `RESEND_API_KEY` if absent.
   Do not reuse the local auth secret or expose any secret as `NEXT_PUBLIC_`.
   Keep test/proof flags disabled. Environment edits require a new deployment.
5. Deploy the verified source from main to Vercel Production. Keep the normal
   local development server running in development mode. Verify the live
   `/admin` redirects to `/admin/login`, login returns HTML, legacy URLs redirect,
   anonymous preview/API calls remain denied and public pages still load.
6. Ask the owner to request one genuine code and sign in on the exact www origin,
   then confirm sign-out works. Do not create sessions directly in production or
   modify real content to test authentication. Check the protected read-only
   preflight for publishing readiness once signed in. Record deployment IDs,
   migration results and delivery confirmation here.

If release fails, use the recorded Vercel deployment rollback and reconcile its
origin/environment with the corresponding Worker. Do not restore an old content
backup over current client edits merely to undo an authentication release.
