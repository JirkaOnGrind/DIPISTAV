import { describe, expect, it } from "vitest";
import { PRODUCT_CATEGORIES, type ProductVariant } from "@/lib/product-catalog";
import {
  getTimberGeometry,
  hasPhysicalTimberGeometry,
  projectTimberPoint,
} from "@/lib/timber-geometry";

const beam: ProductVariant = {
  id: "test-beam",
  selection: {},
  availability: "in-stock",
  illustrationVariant: "beam",
  pricing: { basis: "piece", rate: 1, displayUnit: "ks" },
  dimensions: { widthMm: 80, heightMm: 120, lengthMm: 5000 },
};
const distance = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("physical timber geometry", () => {
  it("separates overflow sideways with a physical gap instead of extending the in-space dimensions", () => {
    const geometry = getTimberGeometry(beam, 3, { space: { width: 160, height: 120 } });
    expect(geometry.storage.outsideCount).toBe(1);
    expect(geometry.length).toBe(5000);
    expect(geometry.storage.stackHeight).toBe(120);
    const points = (outside: boolean) =>
      geometry.pieces
        .filter((p) => Boolean(p.outside) === outside)
        .flatMap((p) => [...p.top, ...p.side, ...p.end]);
    expect(
      Math.min(...points(true).map((p) => p[0])) - Math.max(...points(false).map((p) => p[0])),
    ).toBeCloseTo(750);
  });
  it("changes 8x12 to 8x16 by increasing height one third while retaining width and length", () => {
    const original = getTimberGeometry(beam, 1).pieces[0];
    const taller = getTimberGeometry(
      { ...beam, dimensions: { ...beam.dimensions, heightMm: 160 } },
      1,
    ).pieces[0];
    expect(
      distance(taller.end[0], taller.end[3]) / distance(original.end[0], original.end[3]),
    ).toBeCloseTo(4 / 3);
    expect(distance(taller.end[0], taller.end[1])).toBeCloseTo(
      distance(original.end[0], original.end[1]),
    );
    expect(distance(taller.top[0], taller.top[3])).toBeCloseTo(
      distance(original.top[0], original.top[3]),
    );
  });

  it("uses physical length and fits all pieces inside the padded viewBox", () => {
    const geometry = getTimberGeometry(beam, 30, 5);
    const [x, y, width, height] = geometry.viewBox.split(" ").map(Number);
    expect(geometry.pieces).toHaveLength(30);
    expect(new Set(geometry.pieces.map((p) => p.layer)).size).toBe(6);
    expect(distance(geometry.pieces[0].top[0], geometry.pieces[0].top[3])).toBeCloseTo(
      distance(projectTimberPoint(0, 0, 0), projectTimberPoint(0, 5000, 0)),
    );
    for (const p of geometry.pieces.flatMap((p) => [...p.top, ...p.side, ...p.end])) {
      expect(p[0]).toBeGreaterThan(x);
      expect(p[0]).toBeLessThan(x + width);
      expect(p[1]).toBeGreaterThan(y);
      expect(p[1]).toBeLessThan(y + height);
    }
    expect(getTimberGeometry(beam, 500).count).toBe(500);
  });

  it("uses catalogue dimensions for all piece-based timber, including unavailable variants", () => {
    for (const category of PRODUCT_CATEGORIES.filter((c) => c.sectionId === "rezivo")) {
      for (const variant of category.variants) {
        expect(hasPhysicalTimberGeometry(variant)).toBe(true);
        if (!hasPhysicalTimberGeometry(variant)) continue;
        const geometry = getTimberGeometry(variant, 1);
        expect(geometry.width).toBe(variant.dimensions!.widthMm);
        expect(geometry.height).toBe(
          variant.dimensions!.heightMm ?? variant.dimensions!.thicknessMm,
        );
        expect(geometry.length).toBe(variant.dimensions!.lengthMm);
      }
    }
  });
});
