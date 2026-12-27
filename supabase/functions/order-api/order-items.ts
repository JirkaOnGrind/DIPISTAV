import {
  calculateCustomTimberQuote,
  CUSTOM_TIMBER_RATES,
} from "../../../src/lib/custom-timber-pricing.ts";
import { calculateVariantQuote } from "../../../src/lib/pricing.ts";
import {
  getEffectiveQuantityPolicy,
  getProductCategory,
  getVariantsForMode,
  getVariantTitle,
} from "../../../src/lib/product-catalog.ts";

export function priceOrderItem(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const quantity = item.quantity;
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0) return null;

  if (item.kind === "catalog") {
    if (typeof item.productId !== "string" || typeof item.variantId !== "string") return null;
    const category = getProductCategory(item.productId);
    if (!category) return null;
    const modeId = typeof item.modeId === "string" ? item.modeId : undefined;
    const variant = getVariantsForMode(category, modeId).find(({ id }) => id === item.variantId);
    if (!variant) return null;
    const { min, step } = getEffectiveQuantityPolicy(category, variant);
    const units = quantity / step;
    // The cart merges repeated additions, which can exceed the configurator's per-add maximum.
    if (quantity < min || Math.abs(units - Math.round(units)) > 1e-7) return null;
    const quote = calculateVariantQuote(variant, quantity);
    if (!quote) return null;
    const title = getVariantTitle(category, variant);
    const unit = variant.modeId === "unsorted" ? "m³" : category.quantityUnitLabel;
    return {
      kind: "catalog",
      productId: category.id,
      modeId: variant.modeId,
      variantId: variant.id,
      title,
      ...quote,
      summary: `${title} · ${quantity} ${unit}`,
    };
  }

  if (item.kind !== "custom" || !Number.isInteger(quantity) || quantity > 100) return null;
  const { widthMm, heightMm, lengthM, species } = item;
  if (
    typeof widthMm !== "number" ||
    !Number.isFinite(widthMm) ||
    widthMm < 30 ||
    widthMm > 400 ||
    typeof heightMm !== "number" ||
    !Number.isFinite(heightMm) ||
    heightMm < 30 ||
    heightMm > 400 ||
    typeof lengthM !== "number" ||
    !Number.isFinite(lengthM) ||
    lengthM < 0.03 ||
    lengthM > 8 ||
    typeof species !== "string" ||
    !Object.hasOwn(CUSTOM_TIMBER_RATES, species)
  )
    return null;
  const wood = species as keyof typeof CUSTOM_TIMBER_RATES;
  const title = "Řezivo na míru";
  return {
    kind: "custom",
    title,
    widthMm,
    heightMm,
    lengthM,
    species: wood,
    quantity,
    ...calculateCustomTimberQuote(
      wood,
      widthMm,
      heightMm,
      Math.round(lengthM * 10_000) / 10,
      quantity,
    ),
    summary: `${title} · ${quantity} ks · ${widthMm} × ${heightMm} mm · ${lengthM} m · ${wood}`,
  };
}
