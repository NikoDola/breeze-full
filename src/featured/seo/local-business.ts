import type { SiteData } from "@/lib/site";

export function localBusinessJsonLd(site: SiteData) {
  const url = "https://www.breezehc.com/";
  const { street, city, state, zip, country } = site.address;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "HVACBusiness",
    "@id": `${url}#business`,
    name: site.fullName,
    url,
    telephone: site.phoneHref.replace(/^tel:/, ""),
    address: { "@type": "PostalAddress", streetAddress: street, addressLocality: city, addressRegion: state, postalCode: zip, addressCountry: country },
  }).replace(/</g, "\\u003c");
}
