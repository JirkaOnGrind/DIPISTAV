import type { PergolaModel } from "./pergola";

type PergolaPricePoint = {
  area: number;
  structure: number;
  paint: number;
  assembly: number;
};

// Approved prices from the 4 November 2026 comparison PDF, in CZK.
// The three components reproduce its structure, painted and assembled packages.
const PRICE_POINTS: Record<PergolaModel, readonly PergolaPricePoint[]> = {
  "wall-pent": [
    { area: 16, structure: 20241, paint: 7632, assembly: 13689 },
    { area: 20, structure: 22482, paint: 7767, assembly: 13878 },
    { area: 24, structure: 23994, paint: 8073, assembly: 13878 },
    { area: 30, structure: 27405, paint: 8721, assembly: 13788 },
  ],
  "freestanding-pent": [
    { area: 16, structure: 23724, paint: 8505, assembly: 13401 },
    { area: 20, structure: 28638, paint: 8721, assembly: 13689 },
    { area: 24, structure: 30258, paint: 8937, assembly: 13878 },
    { area: 30, structure: 32823, paint: 9171, assembly: 14058 },
  ],
  "gable-freestanding": [{ area: 36, structure: 79200, paint: 15228, assembly: 14940 }],
};

export function getPergolaConstructionPrices({
  model,
  width,
  depth,
}: {
  model: PergolaModel;
  width: number;
  depth: number;
}) {
  const area = width * depth;
  const points = PRICE_POINTS[model];
  const upperIndex = points.findIndex((point) => point.area >= area);
  const last = points.length - 1;
  const lower = points[Math.max(0, upperIndex === -1 ? last - 1 : upperIndex - 1)];
  const upper = points[upperIndex === -1 ? last : upperIndex];

  function price(component: "structure" | "paint" | "assembly") {
    const value =
      lower.area === upper.area
        ? (upper[component] * area) / upper.area
        : lower[component] +
          ((area - lower.area) / (upper.area - lower.area)) * (upper[component] - lower[component]);
    return Math.max(0, Math.round(value));
  }

  return { structure: price("structure"), paint: price("paint"), assembly: price("assembly") };
}
