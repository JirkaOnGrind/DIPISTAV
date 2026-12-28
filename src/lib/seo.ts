import { COMPANY_EMAIL, COMPANY_NAME, COMPANY_PHONE_HREF } from "./site";

export const SITE_ORIGIN = "https://dipistav.cz";

export function canonicalUrl(path: string) {
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return `${SITE_ORIGIN}${pathname}/`;
}

export const noIndex = { name: "robots", content: "noindex" };
export const noIndexNoFollow = { name: "robots", content: "noindex,nofollow" };

export function pageSeo(
  path: string,
  title: string,
  description: string,
  image = "/images/onas1.webp",
) {
  const url = canonicalUrl(path);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: COMPANY_NAME },
      { property: "og:locale", content: "cs_CZ" },
      { property: "og:url", content: url },
      { property: "og:image", content: new URL(image, SITE_ORIGIN).href },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

export function privatePageSeo(
  path: string,
  title: string,
  description: string,
  robots: { name: string; content: string } = noIndex,
  image = "/images/onas1.webp",
) {
  const seo = pageSeo(path, title, description, image);
  return {
    ...seo,
    meta: [...seo.meta, robots],
  };
}

const homepage = canonicalUrl("/");

export const businessSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${homepage}#website`,
      url: homepage,
      name: COMPANY_NAME,
      inLanguage: "cs",
      publisher: { "@id": `${homepage}#business` },
    },
    {
      "@type": "LocalBusiness",
      "@id": `${homepage}#business`,
      name: COMPANY_NAME,
      url: homepage,
      logo: `${homepage}favicon.png`,
      image: `${homepage}images/onas1.webp`,
      address: {
        "@type": "PostalAddress",
        streetAddress: "Všesulov 4",
        addressLocality: "Všesulov",
        postalCode: "270 34",
        addressCountry: "CZ",
      },
      email: COMPANY_EMAIL,
      telephone: COMPANY_PHONE_HREF.slice("tel:".length),
      openingHoursSpecification: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "07:00",
        closes: "16:00",
      },
    },
  ],
};
