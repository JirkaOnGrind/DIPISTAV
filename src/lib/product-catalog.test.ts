import { describe, expect, it } from "vitest";
import {
  BEAM_PRICE_MAP,
  getEffectiveQuantityPolicy,
  getSelectionOptions,
  getVariantDetails,
  getVariantTitle,
  getProductCategory,
  normalizeSelection,
  resolveProductVariant,
  UNSORTED_BOARD_GROUPS,
} from "@/lib/product-catalog";
import { calculateVariantQuote } from "@/lib/pricing";

describe("produktový katalog", () => {
  it("obsahuje úplnou schválenou matici variant", () => {
    const beamCount = Object.values(BEAM_PRICE_MAP).reduce(
      (total, prices) => total + Object.keys(prices).length,
      0,
    );
    const boards = getProductCategory("prkna");
    expect(beamCount).toBe(59);
    expect(getProductCategory("late")?.variants).toHaveLength(6);
    expect(getProductCategory("fosny")?.variants).toHaveLength(40);
    expect(boards?.variants.filter((variant) => variant.modeId === "sorted")).toHaveLength(13);
    expect(boards?.variants.filter((variant) => variant.modeId === "unsorted")).toHaveLength(4);
  });

  it("účtuje široká netříděná prkna podle průměrné šířky 18 cm", () => {
    const boards = getProductCategory("prkna")!;
    const wideBoard = resolveProductVariant(boards, "unsorted", {
      width: "16-20",
      length: "500",
    })!;

    expect(wideBoard.pricing).toMatchObject({
      basis: "cubic-meter",
      rate: 8900,
      quantityMode: "volume",
    });
    expect(wideBoard.volumeCalculation).toEqual({
      basis: "group-average-width",
      averageWidthMm: 180,
      memberWidthsCm: [16, 18, 20],
    });
    expect(calculateVariantQuote(wideBoard, 1)?.totalVolumeM3).toBe(1);
    expect(calculateVariantQuote(wideBoard, 1)?.totalPrice).toBe(8900);
  });

  it("účtuje užší skupinu podle průměrné šířky 11 cm", () => {
    const boards = getProductCategory("prkna")!;
    const narrowBoard = resolveProductVariant(boards, "unsorted", {
      width: "8-14",
      length: "500",
    })!;

    expect(narrowBoard.pricing).toMatchObject({ basis: "cubic-meter", rate: 7200 });
    expect(calculateVariantQuote(narrowBoard, 10)?.totalVolumeM3).toBe(10);
    expect(calculateVariantQuote(narrowBoard, 10)?.totalPrice).toBe(72000);
  });

  it("definuje skupiny netříděných prken bez překryvu", () => {
    expect(UNSORTED_BOARD_GROUPS.map((group) => group.memberWidthsCm)).toEqual([
      [8, 10, 12, 14],
      [16, 18, 20],
    ]);
    expect(UNSORTED_BOARD_GROUPS.map((group) => group.averageWidthMm)).toEqual([110, 180]);
  });

  it("při normalizaci přeskočí nenaskladněnou kombinaci", () => {
    const boards = getProductCategory("prkna")!;
    expect(normalizeSelection(boards, "sorted", { width: "18", length: "400" })).toEqual({
      width: "8",
      length: "400",
    });
  });

  it("eviduje 18 × 400 cm jako jedinou nedostupnou variantu prken", () => {
    const boards = getProductCategory("prkna");
    expect(boards).toBeDefined();
    const unavailable = boards!.variants.filter(
      (variant) => variant.availability === "out-of-stock",
    );
    expect(unavailable).toHaveLength(1);
    expect(unavailable[0]).toMatchObject({
      modeId: "sorted",
      selection: { width: "18", length: "400" },
      pricing: null,
    });
  });

  it("normalizuje závislou délku po změně profilu", () => {
    const beams = getProductCategory("tramy")!;
    const selection = normalizeSelection(beams, undefined, { profile: "8x12", length: "700" });
    expect(selection).toEqual({ profile: "8x12", length: "400" });
    expect(resolveProductVariant(beams, undefined, selection)?.pricing?.rate).toBe(453);
  });

  it("počítá referenční ceny přímo z katalogových variant", () => {
    const laths = getProductCategory("late")!;
    const lath = resolveProductVariant(laths, undefined, {
      profile: "50x30",
      length: "5000",
    })!;
    expect(calculateVariantQuote(lath, 2)?.totalPrice).toBe(160);

    const planks = getProductCategory("fosny")!;
    const plank = resolveProductVariant(planks, undefined, {
      profile: "4x14",
      length: "400",
    })!;
    expect(calculateVariantQuote(plank, 2)?.totalPrice).toBe(510);

    const beams = getProductCategory("tramy")!;
    const beam = resolveProductVariant(beams, undefined, {
      profile: "10x16",
      length: "700",
    })!;
    expect(calculateVariantQuote(beam, 2)?.totalPrice).toBe(3136);
  });

  it("má každá kategorie explicitní množstevní politiku", () => {
    for (const categoryId of [
      "tramy",
      "fosny",
      "prkna",
      "late",
      "stipane-drevo",
      "pelety",
      "krajinky",
    ]) {
      expect(getProductCategory(categoryId)?.quantityPolicy).toEqual({
        min: 1,
        max: 500,
        step: 1,
        sliderMax: 20,
      });
    }
    expect(getProductCategory("drivi-na-paletach")?.quantityPolicy).toEqual({
      min: 1,
      max: 500,
      step: 1,
      sliderMax: 12,
    });
  });

  it("omezuje na 12 jen ovládání skutečných paletových variant", () => {
    const firewood = getProductCategory("stipane-drevo")!;
    const pellets = getProductCategory("pelety")!;
    const loose = firewood.variants.find(
      (variant) => variant.illustrationVariant === "firewood-loose",
    );
    const pallets = getProductCategory("drivi-na-paletach")!;
    const firewoodPallet = pallets.variants[0];
    const pelletPallet = pellets.variants.find(
      (variant) => variant.illustrationVariant === "pellets-pallet",
    );

    expect(getEffectiveQuantityPolicy(firewood, loose).max).toBe(500);
    expect(getEffectiveQuantityPolicy(pallets, firewoodPallet)).toMatchObject({
      max: 500,
      sliderMax: 12,
    });
    expect(getEffectiveQuantityPolicy(pellets, pelletPallet)).toMatchObject({
      max: 500,
      sliderMax: 12,
    });
  });

  it("používá pro netříděná prkna množství přímo v m³", () => {
    const boards = getProductCategory("prkna")!;
    const unsorted = boards.variants.find((variant) => variant.modeId === "unsorted");

    expect(getEffectiveQuantityPolicy(boards, unsorted)).toEqual({
      min: 1,
      max: 20,
      step: 1,
      sliderMax: 10,
    });
    expect(unsorted?.pricing).toMatchObject({
      basis: "cubic-meter",
      displayUnit: "m³",
      quantityMode: "volume",
    });
  });

  it("modeluje druh, délku a objem palet jako nezávislou cenovou matici", () => {
    const pallets = getProductCategory("drivi-na-paletach")!;
    expect(pallets.selectors).toEqual([
      { key: "woodType", label: "Druh dřeva" },
      { key: "logLength", label: "Délka polen" },
      { key: "volume", label: "Objem palety" },
    ]);
    expect(normalizeSelection(pallets, undefined)).toEqual({
      woodType: "soft",
      logLength: "25",
      volume: "1",
    });
    expect(pallets.variants).toHaveLength(12);
    expect(new Set(pallets.variants.map((variant) => variant.id)).size).toBe(12);
    expect(new Set(pallets.variants.map((variant) => getVariantTitle(pallets, variant))).size).toBe(
      12,
    );

    const expectedRates = {
      "soft-33-1": 2190,
      "soft-33-1.6": 3190,
      "soft-25-1": 2290,
      "soft-25-1.6": 3290,
      "soft-50-1": 2190,
      "soft-50-1.6": 3190,
      "hard-33-1": 2690,
      "hard-33-1.6": 4590,
      "hard-25-1": 2790,
      "hard-25-1.6": 4690,
      "hard-50-1": 2690,
      "hard-50-1.6": 4590,
    };

    for (const [combination, rate] of Object.entries(expectedRates)) {
      const [woodType, logLength, volume] = combination.split("-");
      const selection = normalizeSelection(pallets, undefined, { woodType, logLength, volume });
      const variant = resolveProductVariant(pallets, undefined, selection);
      expect(selection).toEqual({ woodType, logLength, volume });
      expect(variant?.pricing).toMatchObject({ basis: "piece", rate, displayUnit: "paleta" });
      for (const quantity of [1, 2, 3, 12, 500]) {
        expect(calculateVariantQuote(variant!, quantity)).toMatchObject({
          quantity,
          billableAmount: quantity,
          billableUnit: "paleta",
          totalPrice: rate * quantity,
        });
      }
      const woodLabel = woodType === "soft" ? "Měkké" : "Tvrdé";
      const volumeLabel = `${volume === "1.6" ? "1,6" : volume} prmr`;
      expect(getVariantTitle(pallets, variant!)).toBe(
        `Dříví na paletách / ${woodLabel} / ${logLength} cm / ${volumeLabel}`,
      );
      expect(getVariantDetails(pallets, variant!)).toEqual([
        `Druh dřeva: ${woodLabel}`,
        `Délka polen: ${logLength} cm`,
        `Objem palety: ${volumeLabel}`,
      ]);
    }
  });

  it("maps the four timber homepage icons to cropped single pieces", () => {
    const expectedIcons = {
      tramy: "tramy.svg",
      fosny: "fosny.svg",
      prkna: "prkna.svg",
      late: "late.svg",
    } as const;
    for (const [categoryId, filename] of Object.entries(expectedIcons)) {
      expect(getProductCategory(categoryId)?.imageSrc).toBe(
        `/images/illustrations/timber-storage/${filename}`,
      );
    }
    for (const categoryId of ["stipane-drevo", "pelety", "krajinky", "drivi-na-paletach"]) {
      expect(getProductCategory(categoryId)?.imageSrc).not.toContain("homepage-v11");
    }
  });
});

describe("volně ložené štípané dřevo", () => {
  const category = getProductCategory("stipane-drevo")!;

  it.each([
    ["soft", "25", 1290],
    ["soft", "33", 1190],
    ["soft", "50", 1190],
    ["hard", "25", 1690],
    ["hard", "33", 1590],
    ["hard", "50", 1590],
  ])("účtuje %s / %s cm správně za 1 i 17 prms", (woodType, logLength, rate) => {
    const selection = { option: "volne-1prm", woodType, logLength };
    expect(normalizeSelection(category, undefined, selection)).toEqual(selection);
    const variant = resolveProductVariant(category, undefined, selection)!;
    expect(variant.illustrationVariant).toBe("firewood-loose");
    expect(calculateVariantQuote(variant, 1)).toMatchObject({
      rate,
      totalPrice: rate,
      billableUnit: "prms",
    });
    expect(calculateVariantQuote(variant, 17)).toMatchObject({
      quantity: 17,
      totalPrice: rate * 17,
    });
    expect(getVariantDetails(category, variant)).toEqual([
      "Balení: Volně ložené 1 prms",
      `Druh dřeva: ${woodType === "soft" ? "Měkké" : "Tvrdé"}`,
      `Délka polen: ${logLength} cm`,
    ]);
    expect(getVariantTitle(category, variant)).toContain(
      `${woodType === "soft" ? "Měkké" : "Tvrdé"} / ${logLength} cm`,
    );
  });

  it("při změně balení zachovává druh dřeva a délku, ale přepočítá cenu", () => {
    const loose = { option: "volne-1prm", woodType: "hard", logLength: "25" };
    const bag = normalizeSelection(category, undefined, { ...loose, option: "big-bag-1prm" });
    expect(bag).toEqual({ ...loose, option: "big-bag-1prm" });
    expect(getSelectionOptions(category, "woodType", undefined, bag)).toHaveLength(2);
    expect(getSelectionOptions(category, "logLength", undefined, bag)).toHaveLength(3);
    const variant = resolveProductVariant(category, undefined, bag)!;
    expect(variant.id).toBe("stipane-drevo-big-bag-1prm-hard-25");
    expect(getVariantDetails(category, variant)).toEqual([
      "Balení: Big bag 1 PRMS",
      "Druh dřeva: Tvrdé",
      "Délka polen: 25 cm",
    ]);
    expect(calculateVariantQuote(variant, 3)).toMatchObject({
      rate: 1690,
      totalPrice: 5070,
      billableUnit: "prms",
    });
    const restored = normalizeSelection(category, undefined, { ...bag, option: "volne-1prm" });
    expect(restored).toEqual(loose);
    expect(
      calculateVariantQuote(resolveProductVariant(category, undefined, restored)!, 3)?.totalPrice,
    ).toBe(5070);
    const oldBag = normalizeSelection(category, undefined, { option: "big-bag-1prm" });
    expect(resolveProductVariant(category, undefined, oldBag)?.id).toBe("stipane-drevo-big-bag-1prm");
  });

  it("nenabízí paletu a normalizuje staré konfigurace na platnou variantu", () => {
    expect(category.variants).toHaveLength(12);
    expect(
      getSelectionOptions(category, "option", undefined, {}).map((option) => option.value),
    ).toEqual(["volne-1prm", "big-bag-1prm"]);
    expect(category.description).not.toMatch(/palet/i);
    const normalized = normalizeSelection(category, undefined, { option: "paleta-16prm" });
    expect(resolveProductVariant(category, undefined, normalized)?.pricing?.rate).toBe(1190);
  });
});
