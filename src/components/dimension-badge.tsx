import { DIMENSION_STYLE, dimensionBadgeWidth } from "@/lib/dimension-style";

export function DimensionBadge({
  x,
  y,
  text,
  rotate = 0,
  scale = 1,
}: {
  x: number;
  y: number;
  text: string;
  rotate?: number;
  scale?: number;
}) {
  const width = dimensionBadgeWidth(text);

  return (
    <g transform={`translate(${x} ${y})${rotate ? ` rotate(${rotate})` : ""} scale(${scale})`}>
      <rect
        x={-width / 2}
        y={-12}
        width={width}
        height={24}
        rx={12}
        fill={DIMENSION_STYLE.background}
        stroke={DIMENSION_STYLE.border}
      />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fill={DIMENSION_STYLE.text}
        fontSize="13"
        fontWeight="600"
      >
        {text}
      </text>
    </g>
  );
}
