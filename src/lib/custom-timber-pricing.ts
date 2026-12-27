export const CUSTOM_TIMBER_RATES = {
  Smrk: 10_500,
  Borovice: 9_900,
  Modřín: 12_500,
} as const;

export function calculateCustomTimberQuote(
  species: keyof typeof CUSTOM_TIMBER_RATES,
  widthMm: number,
  heightMm: number,
  lengthMm: number,
  quantity: number,
) {
  const volumeM3 = (widthMm / 1000) * (heightMm / 1000) * (lengthMm / 1000) * quantity;
  const lengthMultiplier = lengthMm >= 6000 ? 1.15 : 1;
  const oversizeSurcharge = widthMm >= 200 || heightMm >= 200 ? 500 * quantity : 0;
  return {
    volumeM3,
    totalPrice: Math.round(
      volumeM3 * CUSTOM_TIMBER_RATES[species] * lengthMultiplier + oversizeSurcharge,
    ),
  };
}
