import HomeContent from "@/components/sections/home/HomeContent";
import { getPublishedHome, getPublishedReviews } from "@/lib/cms/public";
import { getSite } from "@/lib/cms/site";
import { decemberHomeSeed } from "../../../cms/shared/home-seed";

export default async function HomePage() {
  const [publication, reviews, site] = await Promise.all([getPublishedHome(), getPublishedReviews(), getSite()]);
  return <HomeContent document={publication?.document ?? decemberHomeSeed} publication={publication ?? undefined} reviews={reviews?.document} site={site} />;
}
