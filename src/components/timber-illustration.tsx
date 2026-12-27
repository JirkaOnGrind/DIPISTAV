import { DimensionBadge } from "@/components/dimension-badge";
import * as React from "react";
import type { ProductVariant } from "@/lib/product-catalog";
import {
  getTimberGeometry,
  getTimberSourceFaces,
  getTimberTexture,
  projectTimberPoint,
  timberFaceMatrix,
  type TimberPoint,
} from "@/lib/timber-geometry";
import { formatTimberDimension, type TimberLayout } from "@/lib/timber-storage";
import { DIMENSION_STYLE } from "@/lib/dimension-style";
import { formatDecimal } from "@/lib/site";
const FACES = ["side", "top", "end"] as const;
const pointsAttribute = (points: readonly TimberPoint[]) =>
  points.map((p) => p.join(",")).join(" ");
export function TimberIllustration({
  variant,
  quantity,
  title,
  storageOption,
  dimensions = false,
  thumbnail = false,
}: {
  variant: ProductVariant;
  quantity: number;
  title: string;
  storageOption?: TimberLayout;
  dimensions?: boolean;
  thumbnail?: boolean;
}) {
  const id = React.useId().replace(/:/g, "");
  const geometry = React.useMemo(
    () => getTimberGeometry(variant, quantity, storageOption),
    [variant, quantity, storageOption],
  );
  const sourceFaces = getTimberSourceFaces(variant),
    texture = getTimberTexture(variant);
  const { storage, bounds } = geometry;
  const baseline = getTimberGeometry(
    variant,
    storage.unsorted
      ? 1
      : variant.illustrationVariant === "lath"
        ? 20
        : variant.illustrationVariant === "plank"
          ? 6
          : variant.illustrationVariant === "beam"
            ? 1
            : 12,
  );
  const rangeX = Math.max(bounds.maxX - bounds.minX, baseline.bounds.maxX - baseline.bounds.minX),
    rangeY = Math.max(bounds.maxY - bounds.minY, baseline.bounds.maxY - baseline.bounds.minY);
  const scale = Math.min(800 / rangeX, 370 / rangeY),
    tx = 500 - ((bounds.minX + bounds.maxX) / 2) * scale,
    ty = 250 - ((bounds.minY + bounds.maxY) / 2) * scale;
  const project = (w: number, l: number, h: number): TimberPoint => {
    const p = projectTimberPoint(w, l, h, variant);
    return [p[0] * scale + tx, p[1] * scale + ty];
  };
  const dimensionLine = (a: TimberPoint, b: TimberPoint, label: string, offset: TimberPoint) => {
    const x1 = a[0] + offset[0],
      y1 = a[1] + offset[1],
      x2 = b[0] + offset[0],
      y2 = b[1] + offset[1];
    const labelX = (x1 + x2) / 2,
      labelY = (y1 + y2) / 2;
    // Match the configurator's 480-unit canvas at this 1000-unit viewBox.
    const annotationScale = 1000 / 480;
    return (
      <g data-timber-dimension fill="none">
        <path
          d={`M${a.join(",")} L${x1},${y1} M${b.join(",")} L${x2},${y2} M${x1},${y1} L${x2},${y2}`}
          stroke={DIMENSION_STYLE.line}
          strokeWidth={annotationScale}
          strokeDasharray={`${3 * annotationScale} ${3 * annotationScale}`}
          strokeLinecap="round"
        />
        <DimensionBadge x={labelX} y={labelY} text={label} scale={1.4} />
      </g>
    );
  };
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox={thumbnail ? "50 40 920 450" : "0 0 1000 560"}
      preserveAspectRatio="xMidYMid meet"
      className="timber-storage-art h-full w-full"
      data-product-artwork
      data-artwork-render-mode="physical-timber"
      data-timber-width-mm={geometry.width}
      data-timber-height-mm={geometry.height}
      data-timber-length-mm={geometry.length}
      data-selling-unit-count={geometry.count}
      data-stack-width-mm={storage.stackWidth}
      data-stack-height-mm={storage.stackHeight}
      data-volume-m3={storage.volumeM3}
    >
      <defs>
        <image id={`${id}-texture`} href={texture.source} width="1536" height="1024" />
        {FACES.map((face) => (
          <g key={face}>
            <clipPath id={`${id}-${face}-source`}>
              <polygon points={pointsAttribute(sourceFaces[face])} />
            </clipPath>
            <g id={`${id}-${face}`} clipPath={`url(#${id}-${face}-source)`}>
              <use href={`#${id}-texture`} />
            </g>
          </g>
        ))}
      </defs>
      <g
        style={{
          transform: `matrix(${scale},0,0,${scale},${tx},${ty})`,
          transition: "transform 280ms ease-out",
        }}
      >
        {geometry.pieces.map((piece) => (
          <g
            key={`${piece.pile}-${piece.pile}-${piece.layer}-${piece.column}`}
            data-timber-piece
            data-outside-space={piece.outside || undefined}
            className="timber-piece"
          >
            {FACES.filter(
              (face) =>
                face === "end" ||
                (face === "top" && piece.topExposed) ||
                (face === "side" && piece.column === 0),
            ).map((face) => {
              const clip = `${id}-${piece.pile}-${piece.pile}-${piece.layer}-${piece.column}-${face}`;
              return (
                <g key={face}>
                  <defs>
                    <clipPath id={clip}>
                      <polygon points={pointsAttribute(piece[face])} />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#${clip})`}>
                    <polygon points={pointsAttribute(piece[face])} fill="#F4A847" />
                    <use
                      href={`#${id}-${face}`}
                      transform={timberFaceMatrix(sourceFaces[face], piece[face])}
                    />
                  </g>
                  <polygon
                    points={pointsAttribute(piece[face])}
                    fill="none"
                    stroke="#501801"
                    strokeWidth={variant.illustrationVariant === "lath" ? ".65" : ".9"}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </g>
        ))}
      </g>
      {dimensions && storage.piles > 0 && (
        <g>
          {dimensionLine(
            project(0, geometry.length, 0),
            project(0, 0, 0),
            formatTimberDimension(geometry.length),
            [-25, 35],
          )}
          {dimensionLine(
            project(0, 0, 0),
            project(storage.stackWidth, 0, 0),
            formatTimberDimension(storage.stackWidth),
            [0, 55],
          )}
          {dimensionLine(
            project(storage.stackWidth, 0, 0),
            project(storage.stackWidth, 0, storage.stackHeight),
            formatTimberDimension(storage.stackHeight),
            [35, 0],
          )}
        </g>
      )}
      {dimensions && storage.outsideCount > 0 && (
        <g data-outside-label>
          <rect
            x="660"
            y="495"
            width="280"
            height="40"
            rx="9"
            fill={DIMENSION_STYLE.background}
            stroke={DIMENSION_STYLE.border}
          />
          <text
            x="800"
            y="515"
            textAnchor="middle"
            dominantBaseline="central"
            fill={DIMENSION_STYLE.text}
            fontSize="21"
            fontWeight="700"
          >
            Mimo prostor ·{" "}
            {formatDecimal(
              storage.unsorted ? storage.outsideVolumeM3 : storage.outsideCount,
              storage.unsorted ? 2 : 0,
            )}{" "}
            {storage.unsorted ? "m³" : "ks"}
          </text>
        </g>
      )}
    </svg>
  );
}
