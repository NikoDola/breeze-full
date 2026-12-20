# December Breeze website preview

Review this branch against `main`. The branch includes the chat baseline, public-facing December changes and the handoff below. Vercel uses repository fallback content on this branch. Existing production CMS records still need their approved copy and images published through the editor.

## Review all ten requests

| Item | Change to review | Input still required |
| --- | --- | --- |
| 01 · Home | **/** retains the family hero and headline and uses the requested introduction. The review display and experience badge remain visible. | Kam supplies a dated Google rating and review count and supports the 20+ years claim. Enter verified figures in **Homepage → Hero**. |
| 02 · Actions | **/** keeps the phone button and adds a distinct replacement-estimate link. It calls the office until a confirmed estimate URL is supplied. Request Service continues to open the existing intake. | Rana confirms the scheduling and estimate destinations. A configured native booking link turns on “Schedule Service Now” in the hero. |
| 03 · Navigation | The old HVAC, Promotions, Emergency, Client and About menu becomes Heating, Air Conditioning, Indoor Air Quality, Comfort Club, Financing, About Us, Careers and More. **More** leads to all services, Emergency, Promotions, Reviews, Gallery and Contact. Desktop also has an emergency link in the top strip. | Kam identifies any actual customer portal and the exact services to remove. No service route has been retired. |
| 04 · Comfort Club | A homepage section links to **/comfort-club**, where Join Comfort Club takes customers to the existing form with an explanation of the follow-up. **Homepage → Comfort Club** controls visibility, heading, introduction and button label. | Confirm Gold/Platinum pricing, visit counts, priority scheduling, eligible repairs and discounts, exclusions, payment, renewal and cancellation. |
| 05 · Photos | Homepage artwork, logo and brand stay in place. **Gallery** and eligible interior pages already have image controls for the approved replacements. | Rana supplies original, authorized photos and captions. Review van and technician photos for **/services** or **/repairs-and-services**, installations for **/gallery**, and the team for **/about-us**. Confirm the slogan rendering before editing branded assets. |
| 06 · IAQ | **/indoor-quality** has the proposed headline and a page-specific assessment action. The copy covers purification, filtration, UV lights, humidifiers, dehumidifiers and testing as topics to discuss. The fallback removes conflicting vendor names, the numeric pollution claim and unsupported health claims. | Confirm offerings and the HomeAdvice/AirAdvice instrument, measurement period, report and follow-up before making specific service claims. |
| 07 · Local search | The homepage, **/indoor-quality**, **/comfort-club** and CMS service routes have explicit canonicals. IAQ and Club have distinct search copy. Sitemap timestamps no longer imply every page was edited at build time. Preview pages have noindex metadata. | Confirm public business address, phone and actual service cities, especially Franklin and Nolensville. Enable structured data after verifying the visible listing. Rana checks the sitemap and affected URLs in Search Console. |
| 08 · Booking and tracking | The existing HCP lead form remains deferred. Optional approved booking/estimate links and GA4 click events are implemented. Consent and the analytics opt-out apply to tracking. | Confirm the HCP account flow, office assignment and mobile confirmations. Supply a GA4 property and approved booking/estimate URLs. Accepted submissions, inquiries and appointments need a documented provider signal or CRM reporting. |
| 09 · Order | Main navigation, homepage and actions are the first wave. IAQ, membership copy and local search are the second. Configurable booking links and tracking are the third. | Schedule the remaining content and workflow confirmations with Kam and Rana. |
| 10 · Review and release | The feature branch is ready for comparison. Use the existing service, IAQ and Club paths. The checklist below covers the release decision. | Niko shares any approved itemized quote and confirms scope and dates before publication. |

## Provider configuration

| Setting | When to enable |
| --- | --- |
| `HOUSECALL_PRO_BOOKING_URL` | Rana supplies and approves a verified native Housecall Pro booking link. An empty setting keeps the current lead form action. |
| `HOUSECALL_PRO_ESTIMATE_URL` | The office verifies that this Housecall Pro link creates the intended replacement-estimate inquiry. An empty setting keeps the call action. |
| `BREEZE_GA4_ID` | Rana approves a production GA4 property. Review consent and disable automatic enhanced measurement for this stream if only the documented custom events are desired. |
| `BREEZE_LOCAL_BUSINESS_VERIFIED=true` | Breeze confirms the public name, address and phone displayed on the site. Inspect the JSON-LD against those values before production. |

Measure `phone_click`, `estimate_click`, `membership_click` and `booking_click` as intent. The estimate call can contribute to both phone and estimate intent. Keep these totals distinct. Use native reporting for `estimate_requested`, `membership_inquiry`, `booking_request_submitted` and `booking_confirmed` only when supported. Report CRM totals separately until the provider supports connecting a completion to a site action. [Housecall Pro booking settings](https://help.housecallpro.com/en/articles/7034474-online-booking-overview) · [GA4 events](https://developers.google.com/analytics/devguides/collection/ga4/events)

## Niko’s staging checklist

1. Open **/**, **/indoor-quality**, **/comfort-club**, **/contact-us#service-form** and **/gallery** on desktop and mobile. Check nav around 930 px, Escape and submenu focus, visible phone/estimate links, the Club section and the chat loader.
2. Review the published-content differences in the admin and record current revision IDs before changing them. Copy approved edits into drafts, with a distinct publication for Home, IAQ, Club and Gallery. Home template v4 is read-compatible with v1–v3 and requires matching Worker and Next readers before the first v4 save.
3. Check the ordinary request flow and any provider-approved booking or estimate flow with Rana. Arrange any real test submission first. Have the office confirm the record type and destination. Check that declining consent or closing a form produces zero recorded completions.
4. Compare navigation and the action destinations to the table above. Approve the selected photos and copy before publication. If any service is retired later, map its existing URL to an equivalent destination or decide on retirement explicitly. Exclude obsolete destinations from internal links and the sitemap.
5. Verify the published pages and in-scope Search Console URLs after release. Keep the previous deploy and CMS revision IDs. A rollback after saving a v4 document needs compatible readers or a compatible document revision restored first.
