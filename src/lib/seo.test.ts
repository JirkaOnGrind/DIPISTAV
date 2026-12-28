import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalUrl, pageSeo, privatePageSeo } from "@/lib/seo";

describe("canonical URLs", () => {
  it("always ends public paths with a trailing slash", () => {
    expect(canonicalUrl("/")).toBe("https://dipistav.cz/");
    expect(canonicalUrl("/doprava")).toBe("https://dipistav.cz/doprava/");
    expect(canonicalUrl("/doprava/")).toBe("https://dipistav.cz/doprava/");
    expect(canonicalUrl("/category/tramy")).toBe("https://dipistav.cz/category/tramy/");
  });

  it("emits canonical and og:image for public and private pages", () => {
    const publicSeo = pageSeo("/kontakt", "Kontakt | DIPISTAV", "Kontakt na pilu DIPISTAV.");
    expect(publicSeo.links).toEqual([{ rel: "canonical", href: "https://dipistav.cz/kontakt/" }]);
    expect(publicSeo.meta).toContainEqual({
      property: "og:image",
      content: "https://dipistav.cz/images/onas1.webp",
    });

    const privateSeo = privatePageSeo(
      "/checkout",
      "Dokončení objednávky | DIPISTAV",
      "Dokončení objednávky.",
    );
    expect(privateSeo.links).toEqual([{ rel: "canonical", href: "https://dipistav.cz/checkout/" }]);
    expect(privateSeo.meta).toContainEqual({ name: "robots", content: "noindex" });
  });
});

describe("sitemap", () => {
  it("lists every public URL with a trailing slash", () => {
    const sitemap = readFileSync("public/sitemap.xml", "utf8");
    const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.endsWith("/")).toBe(true);
    }
    expect(urls).toContain("https://dipistav.cz/obchodni-podminky/");
    expect(urls).toContain("https://dipistav.cz/doprava/");
  });
});
