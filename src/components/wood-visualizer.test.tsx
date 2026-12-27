import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WoodVisualizer } from "@/components/wood-visualizer";
import { getArtworkInteractionMotion } from "@/lib/artwork-interaction-motion";
import type { ProductVariant } from "@/lib/product-catalog";
import { PRODUCT_CATEGORIES } from "@/lib/product-catalog";
import { PRODUCT_GALLERY } from "@/lib/product-gallery";

function variant(dimensions: ProductVariant["dimensions"]): ProductVariant {
  return {
    id: "motion-test",
    selection: {},
    dimensions,
    availability: "in-stock",
    pricing: null,
    illustrationVariant: "beam",
  };
}

describe("artwork interaction motion", () => {
  it.each(["drivi-na-paletach", "fosny", "krajinky"])(
    "keeps category photos available for every variant of %s",
    (categoryId) => {
      const category = PRODUCT_CATEGORIES.find((item) => item.id === categoryId)!;
      for (const variant of category.variants) {
        const markup = renderToStaticMarkup(
          <WoodVisualizer
            categoryId={category.id}
            imageSrc={category.imageSrc}
            imageAlt={category.name}
            quantity={1}
            variant={variant}
          />,
        );
        for (const photo of PRODUCT_GALLERY[categoryId]) {
          expect(markup, variant.id).toContain(photo.src);
        }
        expect(markup, variant.id).toContain(PRODUCT_GALLERY[categoryId][0].alt);
        expect(markup, variant.id).not.toContain("sem bude přidaná fotka");
      }
    },
  );
  it("keeps all four firewood photos available for both packages and every species and length", () => {
    const category = PRODUCT_CATEGORIES.find((item) => item.id === "stipane-drevo")!;
    for (const variant of category.variants) {
      const markup = renderToStaticMarkup(
        <WoodVisualizer
          categoryId={category.id}
          imageSrc={category.imageSrc}
          imageAlt={category.name}
          quantity={1}
          variant={variant}
        />,
      );
      for (const photo of ["19", "3", "5", "7"]) {
        expect(markup, variant.id).toContain(`/images/products/stipane-volne-${photo}.webp`);
      }
    }
  });
  it("offers visualization only for timber and keeps fuel gallery-only", () => {
    for (const category of PRODUCT_CATEGORIES) {
      const markup = renderToStaticMarkup(
        <WoodVisualizer
          categoryId={category.id}
          imageSrc={category.imageSrc}
          imageAlt={category.name}
          quantity={500}
          variant={category.variants[0]}
          mediaViewMode="visualization"
        />,
      );
      expect(markup).not.toContain("data-visualization-limit");
      if (category.sectionId === "paliva") {
        expect(markup).not.toContain("Vizualizace");
        expect(markup).not.toContain("data-beam-preview");
        expect(markup).not.toContain("data-artwork-visual-layer");
        expect(markup).toContain("data-product-gallery");
        const photoCount =
          PRODUCT_GALLERY[category.variants[0].id]?.length ??
          PRODUCT_GALLERY[category.id]?.length ??
          4;
        expect(markup.match(/aria-pressed=/g) ?? []).toHaveLength(photoCount > 1 ? photoCount : 0);
        expect(markup).toContain("500");
      } else {
        expect(markup).toContain("Vizualizace");
        expect(markup).toContain("data-beam-preview");
      }
    }
  });
  it("renders the desktop modes and exactly four numbered gallery choices", () => {
    const markup = renderToStaticMarkup(
      <WoodVisualizer
        categoryId="test-product"
        imageSrc="/test-product.webp"
        imageAlt="Testovací produkt"
        quantity={1}
      />,
    );

    expect(markup).toContain("Vizualizace");
    expect(markup).toContain("Galerie");
    expect(markup.indexOf(">Galerie<")).toBeLessThan(markup.indexOf(">Vizualizace<"));
    expect(markup.match(/aria-pressed=/g)).toHaveLength(4);
    for (const item of [1, 2, 3, 4]) {
      expect(markup).toContain(`${item}: sem bude přidaná fotka`);
    }
  });

  it("opens each product in gallery mode without restoring an older preference", () => {
    const store = readFileSync("src/lib/media-view-mode.ts", "utf8");

    expect(store).toContain('const DEFAULT_MODE: MediaViewMode = "gallery"');
    expect(store).toContain("selection.scopeKey === scopeKey");
    expect(store).not.toContain("localStorage");
  });

  it("expands the current non-lath length amplitude by an additional 10 percent", () => {
    for (const categoryId of ["tramy", "fosny", "prkna"]) {
      expect(getArtworkInteractionMotion(categoryId, variant({ lengthMm: 3000 })).lengthScale).toBe(
        0.9747,
      );
      expect(getArtworkInteractionMotion(categoryId, variant({ lengthMm: 4000 })).lengthScale).toBe(
        1,
      );
      expect(getArtworkInteractionMotion(categoryId, variant({ lengthMm: 5000 })).lengthScale).toBe(
        1.0253,
      );
      expect((1.0253 - 1) / (1.023 - 1)).toBeCloseTo(1.1, 8);
    }
  });

  it("keeps the non-lath end anchoring unchanged while length scaling grows", () => {
    for (const categoryId of ["tramy", "fosny", "prkna"]) {
      expect(getArtworkInteractionMotion(categoryId, variant({ lengthMm: 7000 }))).toMatchObject({
        lengthScale: 1.0633,
        translateXPercent: -0.8,
        translateYPercent: -0.4,
      });
    }
  });

  it("creates a visible but bounded profile jump from 8 to 20 cm", () => {
    expect(
      getArtworkInteractionMotion("tramy", variant({ widthMm: 80, heightMm: 80, lengthMm: 3000 }))
        .profileScale,
    ).toBe(0.95);
    expect(
      getArtworkInteractionMotion("tramy", variant({ widthMm: 200, heightMm: 200, lengthMm: 3000 }))
        .profileScale,
    ).toBe(1.05);
  });

  it("keeps every non-lath profile inside the premium preview safe bounds", () => {
    for (const dimensions of [
      { widthMm: 80, heightMm: 80, lengthMm: 3000 },
      { widthMm: 80, heightMm: 200, lengthMm: 4000 },
      { widthMm: 200, heightMm: 200, lengthMm: 7000 },
    ]) {
      const motion = getArtworkInteractionMotion("tramy", variant(dimensions));
      expect(motion.scaleX).toBeGreaterThanOrEqual(0.92);
      expect(motion.scaleX).toBeLessThanOrEqual(1.08);
      expect(motion.scaleY).toBeGreaterThanOrEqual(0.92);
      expect(motion.scaleY).toBeLessThanOrEqual(1.08);
    }
  });

  it("communicates a tall rectangular beam without destabilizing its footprint", () => {
    const motion = getArtworkInteractionMotion(
      "tramy",
      variant({ widthMm: 80, heightMm: 200, lengthMm: 4000 }),
    );
    expect(motion.scaleY).toBeGreaterThan(motion.scaleX);
    expect(motion.scaleY - motion.scaleX).toBeLessThan(0.08);
  });

  it("keeps the approved lath scaling byte-for-byte equivalent", () => {
    expect(
      getArtworkInteractionMotion("late", variant({ widthMm: 30, heightMm: 50, lengthMm: 4000 })),
    ).toMatchObject({ lengthScale: 1.05, profileScale: 1, scaleX: 1.05, scaleY: 1.05 });
    expect(
      getArtworkInteractionMotion("late", variant({ widthMm: 40, heightMm: 60, lengthMm: 5000 })),
    ).toMatchObject({
      lengthScale: 1.09,
      profileScale: 1.06,
      scaleX: 1.1554,
      scaleY: 1.1554,
    });
  });

  it("declares the 250 ms transition and reduced-motion override", () => {
    const styles = readFileSync("src/styles.css", "utf8");
    expect(styles).toContain("transition: transform 0.25s ease-out");
    expect(styles).toContain("[data-artwork-interaction-transform]");
    expect(styles).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("uses the same bounded perceptual transform in the standalone beam widget", () => {
    const widget = readFileSync("public/widgets/beam-configurator.js", "utf8");
    expect(widget).toContain("const profileScale = 0.95 + profileProgress * 0.1");
    expect(widget).toContain("500: 1.0253, 600: 1.044275, 700: 1.06325");
    expect(widget).toContain("clamp(lengthScale * profileScale * aspectScaleX, 0.92, 1.08)");
    expect(widget).toContain("scaleX(${scaleX}) scaleY(${scaleY})");
  });
});
