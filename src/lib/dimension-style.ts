/** Shared annotation palette for SVG previews and the 3D pergola. */
export const DIMENSION_STYLE = {
  line: "#694321",
  background: "rgba(255,253,248,0.97)",
  border: "rgba(92,57,28,0.7)",
  text: "#51351f",
} as const;

export function dimensionBadgeWidth(text: string) {
  return Math.max(56, text.length * 7.4 + 20);
}
