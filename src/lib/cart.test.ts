import { describe, expect, it } from "vitest";
import { getProductCategory, getVariantDetails, getVariantTitle } from "@/lib/product-catalog";
import { cartItemsForOrder } from "@/lib/order-system";
import {
  uniqueCartDetails,
  upsertCatalogItem,
  visibleVariantDetails,
  type CatalogCartInput,
} from "@/lib/cart";

const lathInput: CatalogCartInput = {
  productId: "late",
  variantId: "lath-60x40-4000",
  title: "Lať 60 × 40 mm / 4 m",
  quantity: 1,
  quantityUnitLabel: "ks",
  details: ["Profil: 60 × 40 mm", "Délka: 4 m"],
  availability: "in-stock",
  pricing: { basis: "linear-meter", rate: 22, displayUnit: "bm" },
  dimensions: { widthMm: 60, heightMm: 40, lengthMm: 4000 },
};

describe("upsertCatalogItem", () => {
  it("rozliší všech 12 paletových variant a zachová je i počty v objednávce", () => {
    const category = getProductCategory("drivi-na-paletach")!;
    const inputs = category.variants.map((variant): CatalogCartInput => ({
      productId: category.id,
      variantId: variant.id,
      title: getVariantTitle(category, variant),
      quantity: 2,
      quantityUnitLabel: "palety",
      details: getVariantDetails(category, variant),
      availability: variant.availability,
      pricing: variant.pricing,
    }));
    const cart = inputs.reduce(
      (items, input) => upsertCatalogItem(items, input),
      [] as ReturnType<typeof upsertCatalogItem>,
    );
    expect(cart).toHaveLength(12);
    const merged = upsertCatalogItem(cart, inputs[0]);
    expect(merged).toHaveLength(12);
    const order = cartItemsForOrder(merged);
    expect(order).toHaveLength(12);
    order.forEach((item, index) => {
      const quantity = index === 0 ? 4 : 2;
      expect(item).toMatchObject({
        variantId: inputs[index].variantId,
        title: inputs[index].title,
        details: inputs[index].details,
        quantity,
        totalPrice: inputs[index].pricing!.rate * quantity,
      });
      expect(item.title).toContain("prmr");
      expect(item.title).not.toMatch(/\bprm\b/);
    });
  });
  it("zachová šest konfigurací dřeva a sloučí pouze stejný druh a délku", () => {
    const category = getProductCategory("stipane-drevo")!;
    const inputs = category.variants
      .filter((variant) => variant.illustrationVariant === "firewood-loose")
      .map((variant) => ({
        productId: category.id,
        variantId: variant.id,
        title: getVariantTitle(category, variant),
        details: getVariantDetails(category, variant),
        quantity: 3,
        quantityUnitLabel: "prms",
        availability: variant.availability,
        pricing: variant.pricing,
      }));
    const items = inputs.reduce(
      (cart, input) => upsertCatalogItem(cart, input),
      [] as ReturnType<typeof upsertCatalogItem>,
    );
    expect(items).toHaveLength(6);
    for (const [index, item] of items.entries()) {
      expect(item).toMatchObject({ ...inputs[index], totalPrice: inputs[index].pricing!.rate * 3 });
    }
    const merged = upsertCatalogItem(items, { ...inputs[0], quantity: 14 });
    expect(merged).toHaveLength(6);
    expect(merged[0]).toMatchObject({ quantity: 17, totalPrice: inputs[0].pricing!.rate * 17 });
  });
  it("sloučí stejnou konfiguraci a znovu vypočítá cenu i bm", () => {
    const first = upsertCatalogItem([], lathInput, () => "test-id");
    const merged = upsertCatalogItem(first, { ...lathInput, quantity: 2 }, () => "unused");
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ quantity: 3, totalPrice: 264 });
    expect(merged[0].kind === "catalog" && merged[0].totalLinearMeters).toBe(12);
  });
});

describe("uniqueCartDetails", () => {
  it("skryje variantu a počet, pokud už jsou uvedené v kartě", () => {
    expect(
      uniqueCartDetails(
        "Pelety / Pytel 15 kg",
        ["Varianta: Pytel 15 kg", "Počet: 2 balení", "Hmotnost: 15 kg"],
        2,
      ),
    ).toEqual(["Hmotnost: 15 kg"]);
  });

  it("skryje profil a délku obsažené v názvu produktu", () => {
    expect(
      uniqueCartDetails(
        "Fošna 4 × 14 cm × 400 cm",
        ["Profil: 4 × 14 cm", "Délka: 400 cm", "Dřevina: Smrk"],
        3,
      ),
    ).toEqual(["Dřevina: Smrk"]);
  });

  it("skryje typ prken, pokud už je součástí názvu", () => {
    expect(
      uniqueCartDetails(
        "Tříděná prkna 8 cm × 400 cm",
        ["Typ: Tříděná prkna", "Tloušťka: 25 mm", "Délka: 400 cm"],
        13,
      ),
    ).toEqual(["Tloušťka: 25 mm"]);
  });
});

describe("visibleVariantDetails", () => {
  it("propustí pouze veřejné rozměrové štítky a skryje výpočtová metadata", () => {
    expect(
      visibleVariantDetails(
        "Prkna",
        [
          "Typ: Tříděná",
          "Tloušťka: 25 mm",
          "Délka: 4 m",
          "Profil: 4 × 14 cm",
          "Šířka: 14–18 cm",
          "Výpočtová šířka: 16 cm (průměr skupiny)",
          "Interní koeficient: 0,16",
        ],
        1,
      ),
    ).toEqual(["Typ: Tříděná", "Tloušťka: 25 mm", "Délka: 4 m", "Profil: 4 × 14 cm"]);
  });
});
