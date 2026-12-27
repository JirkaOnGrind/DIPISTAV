import { describe, expect, it } from "vitest";
import { priceOrderItem } from "../../supabase/functions/order-api/order-items.ts";
import { calculateVariantQuote } from "./pricing";
import { getEffectiveQuantityPolicy, PRODUCT_CATEGORIES } from "./product-catalog";

describe("server-side order item pricing", () => {
  it("uses the current price and availability for every catalog variant and mode", () => {
    for (const category of PRODUCT_CATEGORIES) {
      for (const variant of category.variants) {
        const quantity = getEffectiveQuantityPolicy(category, variant).min;
        const expected = calculateVariantQuote(variant, quantity);
        const result = priceOrderItem({
          kind: "catalog",
          productId: category.id,
          modeId: variant.modeId,
          variantId: variant.id,
          quantity,
          totalPrice: 1,
        });
        if (expected) expect(result?.totalPrice).toBe(expected.totalPrice);
        else expect(result).toBeNull();
      }
    }
  });

  it("calculates custom timber with the length and oversize surcharges", () => {
    const item = {
      kind: "custom",
      widthMm: 200,
      heightMm: 100,
      lengthM: 6,
      species: "Smrk",
      quantity: 2,
      totalPrice: 1,
    };
    expect(priceOrderItem(item)?.totalPrice).toBe(3898);
    expect(priceOrderItem({ ...item, species: "unknown" })).toBeNull();
    expect(priceOrderItem({ ...item, widthMm: 20 })).toBeNull();
    expect(priceOrderItem({ ...item, quantity: 0.5 })).toBeNull();
  });
});
