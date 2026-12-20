import Header from "@/components/sections/SiteHeader";
import Footer from "@/components/sections/SiteFooter";
import HousecallProChat from "@/components/sections/HousecallProChat";
import SiteProvider from "@/components/sections/SiteContext";
import { getSite } from "@/lib/cms/site";
import ClarityProvider from "@/components/analytics/ClarityProvider";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const site = await getSite();
  const production = process.env.VERCEL_ENV === "production";
  const analyticsEnabled = production && process.env.CLARITY_ENABLED !== "false";
  const analyticsId = production && /^G-[A-Z0-9]{5,20}$/.test(process.env.BREEZE_GA4_ID ?? "") ? process.env.BREEZE_GA4_ID : undefined;
  return (
    <SiteProvider value={site}>
      <ClarityProvider enabled={analyticsEnabled} analyticsId={analyticsId}>
        <Header />
        <main id="main">{children}</main>
        <Footer />
      </ClarityProvider>
      <HousecallProChat />
    </SiteProvider>
  );
}
