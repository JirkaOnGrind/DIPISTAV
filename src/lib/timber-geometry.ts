import type { ProductVariant } from "@/lib/product-catalog";
import { getTimberStorage, type TimberLayout } from "@/lib/timber-storage";

export type TimberPoint = readonly [number, number];
type Face = readonly [TimberPoint, TimberPoint, TimberPoint, TimberPoint];

// Corners of the original engraved artwork, ordered back-left, back-right,
// front-right, front-left, then the two lower front corners.
const TEXTURES = {
  beam: {
    source: "/images/illustrations/timber-dynamic-v35/beam-1-master-v35.webp",
    corners: [
      [115, 158],
      [369, 105],
      [1421, 624],
      [1167, 675],
      [1421, 863],
      [1167, 915],
    ],
  },
  plank: {
    source: "/images/illustrations/plank-v39/plank-1-master-v39.webp",
    corners: [
      [115, 267],
      [676, 151],
      [1421, 518],
      [861, 634],
      [1421, 756],
      [861, 871],
    ],
  },
  "board-sorted": {
    source: "/images/illustrations/timber-dynamic-v35/board-sorted-1-master-v35.webp",
    corners: [
      [162, 324],
      [612, 263],
      [1375, 605],
      [923, 729],
      [1375, 701],
      [923, 824],
    ],
  },
  lath: {
    source: "/images/illustrations/timber-dynamic-v35/lath-1-master-v35.webp",
    corners: [
      [247, 254],
      [428, 217],
      [1288, 637],
      [1108, 674],
      [1288, 768],
      [1108, 807],
    ],
  },
} as const;

export function hasPhysicalTimberGeometry(variant?: ProductVariant) {
  const d = variant?.dimensions;
  return Boolean(
    variant &&
    (variant.illustrationVariant in TEXTURES || variant.modeId === "unsorted") &&
    d?.widthMm &&
    d.lengthMm &&
    (d.heightMm || d.thicknessMm),
  );
}

export function getTimberTexture(variant: ProductVariant) {
  return TEXTURES[
    (variant.modeId === "unsorted"
      ? "board-sorted"
      : variant.illustrationVariant) as keyof typeof TEXTURES
  ];
}

// One orthographic camera per category, with a more frontal view for thin laths.
// Every axis uses millimetres rather than independent artwork scales.
export function projectTimberPoint(
  width: number,
  length: number,
  height: number,
  variant?: ProductVariant,
): TimberPoint {
  const azimuth = ((variant?.illustrationVariant === "lath" ? 20 : 40) * Math.PI) / 180;
  const elevation = ((variant?.illustrationVariant === "lath" ? 12 : 23) * Math.PI) / 180;
  return [
    width * Math.cos(azimuth) - length * Math.sin(azimuth),
    -width * Math.sin(azimuth) * Math.sin(elevation) -
      length * Math.cos(azimuth) * Math.sin(elevation) -
      height * Math.cos(elevation),
  ];
}

export function getTimberGeometry(
  variant: ProductVariant,
  quantity: number,
  requestedColumns?: TimberLayout,
) {
  const d = variant.dimensions!;
  const width = d.widthMm!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  const pieceLength = d.lengthMm!;
  const storage = getTimberStorage(variant, quantity, requestedColumns);
  const length = storage.length;
  const count = storage.count;
  const occupied = new Set(storage.pieces.map((p) => `${p.pile}:${p.layer}:${p.column}`));
  const project = (w: number, l: number, h: number) => projectTimberPoint(w, l, h, variant);
  const outsidePiles = storage.pieces.filter((p) => p.outside).map((p) => p.pile);
  const firstOutsidePile = outsidePiles.length ? Math.min(...outsidePiles) : 0;
  let pieces = storage.pieces.map(({ column, layer, pile, width: pieceWidth, offset, outside }) => {
    const w = offset + (outside ? storage.stackWidth + Math.max(600, pieceLength * 0.2) : 0);
    const h = layer * height;
    const front = (outside ? pile - firstOutsidePile : pile) * pieceLength;
    const back = front + pieceLength;
    const frontLeft = project(w, front, h + height);
    const frontRight = project(w + pieceWidth, front, h + height);
    const lowerLeft = project(w, front, h);
    const lowerRight = project(w + pieceWidth, front, h);
    const backLeft = project(w, back, h + height);
    const backRight = project(w + pieceWidth, back, h + height);
    return {
      column,
      layer,
      pile,
      outside,
      topExposed: !occupied.has(`${pile}:${layer + 1}:${column}`),
      top: [backLeft, backRight, frontRight, frontLeft] as Face,
      side: [backLeft, frontLeft, lowerLeft, project(w, back, h)] as Face,
      end: [frontLeft, frontRight, lowerRight, lowerLeft] as Face,
    };
  });
  const insidePoints = pieces
    .filter((p) => !p.outside)
    .flatMap((p) => [...p.top, ...p.side, ...p.end]);
  const outsidePoints = pieces
    .filter((p) => p.outside)
    .flatMap((p) => [...p.top, ...p.side, ...p.end]);
  if (insidePoints.length && outsidePoints.length) {
    // A physical gap can be hidden by perspective; keep both groups visually separate too.
    const dx =
      Math.max(...insidePoints.map((p) => p[0])) -
      Math.min(...outsidePoints.map((p) => p[0])) +
      pieceLength * 0.15;
    const dy =
      Math.max(...insidePoints.map((p) => p[1])) - Math.max(...outsidePoints.map((p) => p[1]));
    const translate = (face: Face): Face => {
      const point = (p: TimberPoint): TimberPoint => [p[0] + dx, p[1] + dy];
      return [point(face[0]), point(face[1]), point(face[2]), point(face[3])];
    };
    pieces = pieces.map((p) =>
      p.outside
        ? { ...p, top: translate(p.top), side: translate(p.side), end: translate(p.end) }
        : p,
    );
  }
  const points = pieces.flatMap((piece) => [...piece.top, ...piece.side, ...piece.end]);
  const minX = Math.min(...points.map((p) => p[0]));
  const minY = Math.min(...points.map((p) => p[1]));
  const maxX = Math.max(...points.map((p) => p[0]));
  const maxY = Math.max(...points.map((p) => p[1]));
  const padding = Math.max(maxX - minX, maxY - minY) * 0.07;
  // Higher layers and left-hand pieces cover the faces behind them.
  pieces.sort((a, b) => b.pile - a.pile || a.layer - b.layer || b.column - a.column);
  return {
    pieces,
    width,
    height,
    length,
    count,
    storage,
    bounds: { minX, minY, maxX, maxY },
    viewBox: `${minX - padding} ${minY - padding} ${maxX - minX + padding * 2} ${maxY - minY + padding * 2}`,
  };
}

export function timberFaceMatrix(source: Face, target: Face) {
  const [s0, s1, , s3] = source;
  const [t0, t1, , t3] = target;
  const ux = s1[0] - s0[0],
    uy = s1[1] - s0[1];
  const vx = s3[0] - s0[0],
    vy = s3[1] - s0[1];
  const determinant = ux * vy - uy * vx;
  const tx = t1[0] - t0[0],
    ty = t1[1] - t0[1];
  const wx = t3[0] - t0[0],
    wy = t3[1] - t0[1];
  const a = (tx * vy - wx * uy) / determinant;
  const b = (ty * vy - wy * uy) / determinant;
  const c = (wx * ux - tx * vx) / determinant;
  const d = (wy * ux - ty * vx) / determinant;
  return `matrix(${a} ${b} ${c} ${d} ${t0[0] - a * s0[0] - c * s0[1]} ${t0[1] - b * s0[0] - d * s0[1]})`;
}

export function getTimberSourceFaces(variant: ProductVariant) {
  const [a, b, c, d, e, f] = getTimberTexture(variant).corners;
  const inset = (origin: TimberPoint, u: TimberPoint, v: TimberPoint): Face => {
    const point = (s: number, t: number): TimberPoint => [
      origin[0] + (u[0] - origin[0]) * s + (v[0] - origin[0]) * t,
      origin[1] + (u[1] - origin[1]) * s + (v[1] - origin[1]) * t,
    ];
    return [point(0.15, 0.15), point(0.85, 0.15), point(0.85, 0.8), point(0.15, 0.8)];
  };
  return {
    top: inset(a, b, d),
    side: inset(a, d, [a[0] + f[0] - d[0], a[1] + f[1] - d[1]]),
    end: [d, c, e, f] as Face,
  };
}
