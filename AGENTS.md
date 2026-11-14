`<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Breeze project map

This independent repository lives at `projects/breeze-web/` inside the Website
Products workspace. Run its commands from this directory, or use
`npm run dev:breeze` from the workspace root. Relative paths below are local to
this repository; its GitHub/Vercel repository root remains this folder.

Read `docs/WEBSITE.md` before editing the website. It maps routes to `src/featured/`, full sections to `src/components/sections/`, reusable controls to `src/components/ui/`, and styles to `src/styles/`.
Read `codex.md` for the project's verification guidance.

Careers currently shows email application instructions instead of the form.
Applicants email their CV or résumé directly to the fixed `breezehc@gmail.com`
address on both local and live pages, using the subject
“Application for Employment – Breeze HVAC”. `CareersForm.tsx` remains dormant.
`src/lib/careers.ts` owns this address/subject; older Global recipient settings
cannot override them. Business details shows the fixed address as information.
`formHeading` is retained for schema compatibility and edits the instructions
heading; the original stock form heading renders as “How to apply”. No careers
email transport, submission endpoint or file upload is configured.

Business details uses one continuous form with Contact information, Location,
Social profiles and Shared website text headings followed by divider lines.
Keep these fields and the shared-text subgroups visible without tabs or disclosures.

At 850px and below, Expand preview opens a full-screen native dialog with a
persistent top Cancel preview button. Its iframe fits the available screen width
and height; closing restores the editor and preserves unsaved changes. Desktop
expansion keeps the existing wider inline preview.

Preview headings and controls use an eye icon. The status, Save draft and Publish
changes bar is the last item below editing, preview and publishing details. Keep
it in normal page flow rather than pinned above the form.

## Login protection

Login now uses a browser-bound, one-use ten-minute email code. Only
nikodola@gmail.com, breezehc@gmail.com and ranahbeard@gmail.com are approved in
the server-only `src/lib/cms/email-settings.ts` list. Resend sends from
verification@nikodola.com. Emails use Resend's published admin-verification-code
template with String CODE;
optional RESEND_LOGIN_TEMPLATE_ID overrides its ID/alias. Template owns subject
and content. Keep expiry wording at ten minutes. Configure Next-only
RESEND_API_KEY and a separate
64-hex-character CMS_AUTH_SECRET per environment; credentials never go to the
browser or Worker. Shared passwords, Basic auth and old sessions no longer work.
Five failed code attempts lock the requesting source and browser/inbox binding
for one hour from the fifth failure, never the entire inbox across browsers.
Unbound requests only affect their source; resends/refreshes do not reset locks.
Sends have persistent 60-second, five/hour source/inbox and 50/day reservation
budgets. Approved/unknown requests share the same reservation path, generic
response and public 60-second resend wait; Next after() performs delivery after
the response. Only approved inboxes receive email. Provider failures are logged
privately and disable their codes. A 30-second route duration bounds that work.

Remembered browsers use a 256-bit opaque HttpOnly/SameSite=Strict cookie, with
Secure and __Host- on HTTPS. D1 stores its scope-keyed hash, hashed email and
timestamps. Every authorization checks/updates D1 activity without caching:
30 days of inactivity or 90 days from verification requires a new code.
The cookie expires at 90 days; activity never extends that absolute deadline.
Logout revokes that session in D1 before clearing cookies; other devices stay
signed in. No MAC addresses, fingerprints or browser-storage tokens exist.
Old stateless cookies are retired, so this release requires one fresh sign-in.
Session/protection outages fail closed; a failed logout is not reported as success.
Apply migrations 0007, 0008 and 0009, deploy the matching Worker, then Next.
These changes and migrations are local; hosted rollout remains pending. See
`docs/CMS-EMAIL-LOGIN.md` for exact setup, release order and testing boundaries.

The 9 November review and remediation are in
`docs/CMS-EMAIL-LOGIN-SECURITY-REVIEW.md`. All three reproduced authentication
findings are fixed locally, verified by 51 focused tests and an isolated compiled
HTTP proof. Dependency advisories remain a separate update task.

## Mandatory CMS text controls

One heading or sentence must use one editor field. If its design has colored
words or emphasis, use the shared rich text editor with Default and Breeze Orange
controls. Never create separate inputs for heading lines, highlighted words,
colors or fragments of the same sentence. Line breaks, punctuation and selected
word colors belong inside the one field. Reuse this control for all future CMS
work and preserve existing copy/formatting when converting old content.

Homepage > Hero edits its heading in one rich text field with Default/Orange
controls, plus introduction, manual Google rating/review count and button labels.
Homepage sections use one searchable **Select Section** combobox, numbered in
public page order (1. Hero, 2. Heating & cooling, etc.), instead of section buttons.
The homepage artwork remains fixed. Template version 3 adds the hero slot while
versions 1 and 2 remain readable; see `docs/CMS-HOMEPAGE-HERO.md` before changing
this contract or rolling out its Worker/Next readers.
