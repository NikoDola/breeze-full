import type { Metadata } from "next";
import HomeContent from "@/components/sections/home/HomeContent";
import { getPublishedHome, getPublishedReviews } from "@/lib/cms/public";
import { getSite } from "@/lib/cms/site";
import { decemberHomeSeed } from "../../../cms/shared/home-seed";
import { localBusinessJsonLd } from "@/featured/seo/local-business";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const [publication, reviews, site] = await Promise.all([getPublishedHome(), getPublishedReviews(), getSite()]);
  return <>
    {process.env.BREEZE_LOCAL_BUSINESS_VERIFIED === "true" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: localBusinessJsonLd(site) }} />}
    <HomeContent document={publication?.document ?? decemberHomeSeed} publication={publication ?? undefined} reviews={reviews?.document} site={site} />
  </>;
}
