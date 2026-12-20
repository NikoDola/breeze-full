import "server-only";
import { cache } from "react";
import { site, withGlobalSettings, type SiteData } from "@/lib/site";
import { housecallBookingLink } from "@/lib/integrations/housecall-pro";
import { getPublishedGlobal } from "./public";

export const getSite = cache(async (): Promise<SiteData> => {
  const publication = await getPublishedGlobal();
  return {
    ...(publication ? withGlobalSettings(publication.document) : site),
    bookingHref: housecallBookingLink(process.env.HOUSECALL_PRO_BOOKING_URL),
    estimateHref: housecallBookingLink(process.env.HOUSECALL_PRO_ESTIMATE_URL, true),
    membershipHref: housecallBookingLink(process.env.HOUSECALL_PRO_MEMBERSHIP_URL, true),
    assessmentHref: housecallBookingLink(process.env.HOUSECALL_PRO_IAQ_URL, true),
  };
});
