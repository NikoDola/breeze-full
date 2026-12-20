import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.breezehc.com"),
  robots: process.env.VERCEL_ENV === "preview" ? { index: false, follow: false } : undefined,
  icons: { icon: "/template-2/breeze-badge.svg" },
  title: {
    default: `${site.fullName} | HVAC in Middle Tennessee`,
    template: `%s | ${site.name}`,
  },
  description:
    "Family-owned Breeze Heating & Cooling provides heating, air conditioning and indoor air quality services in Nashville, Brentwood and Middle Tennessee.",
  openGraph: {
    title: `${site.fullName} | 1st Class Service With A Smile`,
    description:
      "Family owned HVAC service for Nashville and Middle Tennessee. Heating, cooling, repairs, indoor air quality and 24/7 emergency service.",
    type: "website",
    locale: "en_US",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        {children}
      </body>
    </html>
  );
}
