import { describe, expect, it } from "vitest";
import {
  PRODUCT_CATEGORIES,
  getDefaultTimberSelection,
  resolveProductVariant,
} from "@/lib/product-catalog";
import {
  TIMBER_DEFAULT_QUANTITIES,
  getTimberStorage,
  getStorageOptions,
  getTimberLayoutForDimension,
  getTimberCapacity,
  getTimberLayoutForSpace,
} from "@/lib/timber-storage";

describe("timber storage", () => {
  it("starts with one piece and preserves every piece in partial rows through 500", () => {
    for (const category of PRODUCT_CATEGORIES.filter((c) => c.sectionId === "rezivo")) {
      const mode = category.modes?.[0]?.id;
      const variant = resolveProductVariant(
        category,
        mode,
        getDefaultTimberSelection(category, mode),
      )!;
      const defaults = getTimberStorage(variant, TIMBER_DEFAULT_QUANTITIES[category.id]);
      expect(defaults.count).toBe(1);
      for (const quantity of [1, 7, 12, 31, 100, 500]) {
        expect(getStorageOptions(variant, quantity)).toHaveLength(quantity);
        for (const columns of [...new Set([1, Math.min(5, quantity), quantity])]) {
          const storage = getTimberStorage(variant, quantity, columns);
          expect(storage.count).toBe(quantity);
          expect(Number.isInteger(storage.layers)).toBe(true);
          expect(storage.stackWidth).toBe(columns * variant.dimensions!.widthMm!);
        }
      }
    }
  });
  it("allows five pieces per row for twelve boards, leaving the last row incomplete", () => {
    const category = PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!;
    const variant = resolveProductVariant(
      category,
      "sorted",
      getDefaultTimberSelection(category, "sorted"),
    )!;
    const storage = getTimberStorage(variant, 12, 5);
    expect(storage.option).toBe(5);
    expect(storage.layers).toBe(3);
    expect(
      [0, 1, 2].map((layer) => storage.pieces.filter((p) => p.layer === layer).length),
    ).toEqual([5, 5, 2]);
  });
  it("tiles every unsorted width and length into full mixed layers of the exact requested volume", () => {
    const variants = PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!.variants.filter(
      (v) => v.modeId === "unsorted",
    );
    for (const variant of variants)
      for (const quantity of [1, 3, 20]) {
        for (const option of getStorageOptions(variant, quantity)) {
          const storage = getTimberStorage(variant, quantity, option);
          expect(storage.volumeM3).toBeCloseTo(quantity, 8);
          for (let layer = 0; layer < storage.layers; layer++) {
            const pieces = storage.pieces.filter((p) => p.layer === layer);
            expect(pieces.reduce((sum, p) => sum + p.width, 0)).toBe(storage.stackWidth);
            for (const piece of pieces)
              expect(variant.volumeCalculation!.memberWidthsCm).toContain(piece.width / 10);
          }
        }
        const first = getTimberStorage(variant, quantity);
        expect(first.pieces).toEqual(getTimberStorage(variant, quantity).pieces);
        expect(new Set(first.pieces.map((p) => p.width)).size).toBeGreaterThan(1);
        const more = getTimberStorage(variant, quantity + 1, first.option);
        expect(more.pieces.slice(0, first.count)).toEqual(first.pieces);
      }
  });
  it("automatically places forty beams and laths eight across and five high", () => {
    for (const id of ["tramy", "late"]) {
      const category = PRODUCT_CATEGORIES.find((c) => c.id === id)!;
      const variant = resolveProductVariant(
        category,
        undefined,
        getDefaultTimberSelection(category),
      )!;
      const stack = getTimberStorage(variant, 40);
      expect(stack.option).toBe(8);
      expect(stack.layers).toBe(5);
      expect(stack.stackWidth).toBeGreaterThan(stack.stackHeight);
    }
  });
  it("adds pieces onto a stable broad base instead of chasing complete rectangles", () => {
    for (const category of PRODUCT_CATEGORIES.filter((c) => c.sectionId === "rezivo")) {
      const mode = category.modes?.[0]?.id;
      const variant = resolveProductVariant(
        category,
        mode,
        getDefaultTimberSelection(category, mode),
      )!;
      let previous = getTimberStorage(variant, 1);
      for (let quantity = 2; quantity <= 500; quantity++) {
        const next = getTimberStorage(variant, quantity);
        expect(next.count).toBe(quantity);
        expect(next.option - previous.option).toBeGreaterThanOrEqual(0);
        expect(next.option - previous.option).toBeLessThanOrEqual(1);
        expect(Math.abs(next.layers - previous.layers)).toBeLessThanOrEqual(1);
        expect(next.pieces.slice(0, previous.count)).toEqual(previous.pieces);
        previous = next;
      }
    }
  });
  it("couples dimensions without losing pieces, including tall partial stacks", () => {
    const category = PRODUCT_CATEGORIES.find((c) => c.id === "late")!;
    const variant = resolveProductVariant(
      category,
      undefined,
      getDefaultTimberSelection(category),
    )!;
    const wide = getTimberStorage(
      variant,
      40,
      getTimberLayoutForDimension(variant, 40, "width", 600),
    );
    expect([wide.stackWidth, wide.stackHeight, wide.count]).toEqual([600, 160, 40]);
    const high = getTimberStorage(
      variant,
      40,
      getTimberLayoutForDimension(variant, 40, "height", 800),
    );
    expect([high.stackWidth, high.stackHeight, high.count]).toEqual([120, 800, 40]);
    const partial = getTimberStorage(variant, 90, { rows: 80 });
    expect(partial.count).toBe(90);
    expect(partial.layers).toBe(80);
    expect(partial.pieces.filter((p) => p.layer === 79)).toHaveLength(1);
  });
  it("floors available space to complete pieces and rejects insufficient length", () => {
    const category = PRODUCT_CATEGORIES.find((c) => c.id === "tramy")!;
    const variant = resolveProductVariant(
      category,
      undefined,
      getDefaultTimberSelection(category),
    )!;
    expect(getTimberCapacity(variant, 1000, 1200, 4000)).toEqual({
      capacity: 30,
      quantity: 30,
      option: 5,
    });
    expect(getTimberCapacity(variant, 999, 1199, 4000).quantity).toBe(20);
    expect(getTimberCapacity(variant, 1000, 1200, 3999).quantity).toBe(0);
    expect(getTimberCapacity(variant, 0, 1200, 4000).quantity).toBe(0);
    expect(getTimberCapacity(variant, 12000, 6000, 4000).quantity).toBe(500);
  });
  it("keeps an exact space limit and fills below it as quantity changes", () => {
    const variant = PRODUCT_CATEGORIES.find((c) => c.id === "tramy")!.variants.find(
      (v) => v.selection.profile === "8x12" && v.selection.length === "400",
    )!;
    const limit = { axis: "width" as const, limitMm: 5000 };
    const stack = getTimberStorage(variant, 100, limit);
    expect([stack.stackWidth, stack.count, stack.layers]).toEqual([4960, 100, 2]);
    const more = getTimberStorage(variant, 200, limit);
    expect([more.stackWidth, more.count, more.layers]).toEqual([4960, 200, 4]);
    const high = getTimberStorage(variant, 100, { axis: "height", limitMm: 501 });
    expect([high.stackHeight, high.count]).toEqual([480, 100]);
  });
  it("floors mixed-board width limits and chooses a width that respects height limits", () => {
    const variants = PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!.variants.filter(
      (v) => v.modeId === "unsorted",
    );
    for (const variant of variants) {
      const wide = getTimberStorage(variant, 1, { axis: "width", limitMm: 490 });
      expect(wide.stackWidth).toBeLessThanOrEqual(490);
      expect(wide.volumeM3).toBeCloseTo(1, 8);
      const high = getTimberStorage(variant, 1, { axis: "height", limitMm: 999 });
      expect(high.stackHeight).toBeLessThanOrEqual(999);
      expect(high.volumeM3).toBeCloseTo(1, 8);
    }
  });
  it("keeps compatible space limits and chooses the smaller required expansion", () => {
    const variant = PRODUCT_CATEGORIES.find((c) => c.id === "tramy")!.variants.find(
      (v) => v.selection.profile === "8x12" && v.selection.length === "400",
    )!;
    const wide = getTimberLayoutForSpace(variant, 100, "width", 5000, 600);
    expect(wide.otherLimitMm).toBe(600);
    const high = getTimberLayoutForSpace(variant, 100, "height", 501, wide.limitMm);
    expect(high.otherLimitMm).toBe(5000);
    const narrow = getTimberLayoutForSpace(variant, 100, "width", 800, high.limitMm);
    expect(narrow.otherLimitMm).toBe(1200);
    const fewer = getTimberLayoutForSpace(variant, 40, "width", 800, narrow.otherLimitMm);
    expect(fewer.otherLimitMm).toBe(1200);
    for (const layout of [wide, high, narrow, fewer]) {
      const stack = getTimberStorage(variant, layout === fewer ? 40 : 100, layout);
      expect(stack.stackWidth).toBeLessThanOrEqual(
        layout.axis === "width" ? layout.limitMm : layout.otherLimitMm,
      );
      expect(stack.stackHeight).toBeLessThanOrEqual(
        layout.axis === "height" ? layout.limitMm : layout.otherLimitMm,
      );
    }
  });
  it("fills the width and stays low within 160 by 500 cm regardless of the last edited axis", () => {
    const category = PRODUCT_CATEGORIES.find((c) => c.id === "tramy")!;
    const variant = resolveProductVariant(
      category,
      undefined,
      getDefaultTimberSelection(category),
    )!;
    for (const axis of ["width", "height"] as const) {
      const layout = getTimberLayoutForSpace(
        variant,
        40,
        axis,
        axis === "width" ? 1600 : 5000,
        axis === "width" ? 5000 : 1600,
      );
      expect(layout.adjustments).toEqual([]);
      const stack = getTimberStorage(variant, 40, layout);
      expect([stack.option, stack.layers, stack.stackWidth, stack.stackHeight]).toEqual([
        8, 5, 1600, 1000,
      ]);
    }
    const tooLow = getTimberLayoutForSpace(variant, 40, "height", 900, 1600);
    expect(tooLow.adjustments).toEqual([{ axis: "height", fromMm: 900, toMm: 1000 }]);
    const tooNarrow = getTimberLayoutForSpace(variant, 40, "width", 600, 800);
    expect(tooNarrow.adjustments).toEqual([{ axis: "width", fromMm: 600, toMm: 2000 }]);
  });
  it("uses the widest compatible mixed-board layers without filling the height ceiling", () => {
    for (const variant of PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!.variants.filter(
      (v) => v.modeId === "unsorted",
    )) {
      const layout = getTimberLayoutForSpace(variant, 1, "height", 5000, 1600);
      const stack = getTimberStorage(variant, 1, layout);
      expect(stack.stackWidth).toBe(
        Math.max(...getStorageOptions(variant, 1).filter((w) => w <= 1600)),
      );
      expect(stack.stackHeight).toBeLessThan(5000);
      expect(stack.volumeM3).toBeCloseTo(1, 8);
      expect(layout.adjustments).toEqual([]);
    }
  });
  it("keeps the mixed-board capacity model inside the entered volume envelope", () => {
    const category = PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!;
    const variant = category.variants.find((v) => v.modeId === "unsorted")!;
    const result = getTimberCapacity(variant, 1000, 1000, variant.dimensions!.lengthMm!);
    expect(result.quantity).toBeGreaterThan(0);
    const storage = getTimberStorage(variant, result.quantity, result.option);
    expect(storage.stackWidth).toBeLessThanOrEqual(1000);
    expect(storage.stackHeight).toBeLessThanOrEqual(1000);
    expect(storage.volumeM3).toBeCloseTo(result.quantity, 8);
  });
});

describe("three dimensional timber space", () => {
  const category = PRODUCT_CATEGORIES.find((c) => c.id === "tramy")!;
  const original = resolveProductVariant(category, undefined, getDefaultTimberSelection(category))!;
  const variant = {
    ...original,
    dimensions: { ...original.dimensions, widthMm: 200, heightMm: 200, lengthMm: 4000 },
  };
  it("counts both length slots without capping theoretical capacity at order maximum", () => {
    expect(getTimberCapacity(variant, 4000, 4000, 8000).capacity).toBe(800);
    expect(getTimberCapacity(variant, 4000, 4000, 7999).capacity).toBe(400);
  });
  it("keeps the count and fills the available ground before stacking higher", () => {
    const space = { width: 1600, height: 1000, length: 8000 };
    const smaller = getTimberStorage(variant, 40, { space });
    expect(smaller.piles).toBe(2);
    expect(smaller.stackHeight).toBe(600);
    expect(smaller.pieces.filter((p) => p.layer === 0)).toHaveLength(16);
    const storage = getTimberStorage(variant, 41, { space });
    expect(storage.count).toBe(41);
    expect(storage.piles).toBe(2);
    expect(storage.length).toBe(8000);
    expect(storage.stackHeight).toBe(600);
    expect(storage.pieces.filter((p) => p.pile === 0)).toHaveLength(24);
    expect(space).toEqual({ width: 1600, height: 1000, length: 8000 });
    const overflow = getTimberStorage(variant, 81, { space });
    expect(overflow.stackHeight).toBe(1000);
    expect(overflow.count).toBe(81);
    expect(overflow.piles).toBe(2);
    expect(overflow.length).toBe(8000);
    expect(overflow.outsideCount).toBe(1);
    expect(overflow.pieces.filter((p) => p.pile === 2)).toHaveLength(1);
    expect(overflow.pieces.every((p) => (p.layer + 1) * overflow.height <= space.height)).toBe(
      true,
    );
    expect(space).toEqual({ width: 1600, height: 1000, length: 8000 });
  });
  it("immediately spreads a length-only layout over complete member slots", () => {
    const short = getTimberStorage(variant, 40, { space: { length: 7999 } });
    const long = getTimberStorage(variant, 40, { space: { length: 8000 } });
    expect(short.piles).toBe(1);
    expect(long.piles).toBe(2);
    expect(long.length).toBe(8000);
    expect(long.stackHeight).toBeLessThan(short.stackHeight);
    expect(long.pieces.filter((p) => p.layer === 0)).toHaveLength(
      short.pieces.filter((p) => p.layer === 0).length * 2,
    );
    expect(long.count).toBe(40);
    expect(long.outsideCount).toBe(0);
    expect(long.volumeM3).toBe(short.volumeM3);
  });
  it("respects the height ceiling in every pile for all timber categories and quantities", () => {
    for (const category of PRODUCT_CATEGORIES.filter((c) => c.sectionId === "rezivo")) {
      const mode = category.modes?.[0]?.id;
      const timber = resolveProductVariant(
        category,
        mode,
        getDefaultTimberSelection(category, mode),
      )!;
      const height = (timber.dimensions!.heightMm ?? timber.dimensions!.thicknessMm)!;
      const space = {
        width: timber.dimensions!.widthMm! * 8,
        height: height * 5 + height / 2,
        length: timber.dimensions!.lengthMm! * 2,
      };
      for (const quantity of [40, 41, 80, 81, 100, 500]) {
        const stack = getTimberStorage(timber, quantity, { space });
        expect(stack.count).toBe(quantity);
        expect(stack.pieces.every((p) => (p.layer + 1) * height <= space.height)).toBe(true);
        expect(stack.stackWidth).toBeLessThanOrEqual(space.width);
        expect(stack.length).toBeLessThanOrEqual(space.length);
        expect(stack.outsideCount).toBe(Math.max(0, quantity - 80));
      }
    }
  });
  it("treats empty limits as automatic and a height-only limit as a single wider pile", () => {
    expect(getTimberStorage(variant, 90, { space: {} })).toEqual(getTimberStorage(variant, 90));
    const storage = getTimberStorage(variant, 90, { space: { height: 1000 } });
    expect(storage.piles).toBe(1);
    expect(storage.stackHeight).toBe(1000);
    expect(storage.stackWidth).toBe(3600);
    expect(storage.outsideCount).toBe(0);
    expect(storage.count).toBe(90);
  });
  it("allows additional piles only after an explicit length of two full members", () => {
    for (const length of [undefined, 4000, 7999]) {
      const stack = getTimberStorage(variant, 81, { space: { width: 1600, height: 1000, length } });
      expect(stack.piles).toBe(1);
      expect(stack.outsideCount).toBe(41);
      expect(stack.count).toBe(81);
    }
    const stack = getTimberStorage(variant, 81, {
      space: { width: 1600, height: 1000, length: 8000 },
    });
    expect(stack.piles).toBe(2);
    expect(stack.outsideCount).toBe(1);
  });
  it("keeps all pieces outside when even one member cannot fit a bound", () => {
    for (const space of [{ width: 199 }, { height: 199 }, { length: 3999 }, { width: 0 }]) {
      const stack = getTimberStorage(variant, 12, { space });
      expect(stack.outsideCount).toBe(12);
      expect(stack.piles).toBe(0);
      expect(stack.count).toBe(12);
    }
  });
  it("keeps exact volume and mixed full rows for unsorted boards across multiple piles", () => {
    const board = PRODUCT_CATEGORIES.find((c) => c.id === "prkna")!.variants.find(
      (v) => v.modeId === "unsorted",
    )!;
    const storage = getTimberStorage(board, 3, {
      space: { width: 1000, height: 100, length: board.dimensions!.lengthMm! * 3 },
    });
    expect(storage.piles).toBeGreaterThan(1);
    expect(storage.pieces.every((p) => (p.layer + 1) * storage.height <= 100)).toBe(true);
    expect(storage.volumeM3).toBeCloseTo(3, 8);
    expect(
      storage.pieces.reduce(
        (sum, p) => sum + (p.width * storage.height * storage.pieceLength) / 1e9,
        0,
      ),
    ).toBeCloseTo(3, 8);
  });
});
