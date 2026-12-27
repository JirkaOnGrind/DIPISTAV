import type { ProductVariant } from "@/lib/product-catalog";

export const TIMBER_DEFAULT_QUANTITIES: Record<string, number> = {
  tramy: 1,
  fosny: 1,
  prkna: 1,
  late: 1,
};
export type TimberLayout =
  | number
  | { rows: number }
  | { space: { width?: number; height?: number; length?: number } }
  | {
      axis: "width" | "height";
      limitMm: number;
      otherLimitMm?: number;
      adjustments?: { axis: "width" | "height"; fromMm: number; toMm: number }[];
    };

function getLimitArrangement(
  variant: ProductVariant,
  quantity: number,
  limit: Extract<TimberLayout, { limitMm: number }>,
) {
  // With two bounds, width determines the lowest possible stack; height is a ceiling.
  return limit.otherLimitMm === undefined
    ? getTimberLayoutForDimension(variant, quantity, limit.axis, limit.limitMm)
    : getTimberLayoutForDimension(
        variant,
        quantity,
        "width",
        limit.axis === "width" ? limit.limitMm : limit.otherLimitMm,
      );
}
export const isUnsortedTimber = (variant: ProductVariant) => variant.modeId === "unsorted";

function getAutomaticPieces(variant: ProductVariant, count: number) {
  const d = variant.dimensions!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  const aspect = variant.illustrationVariant === "lath" ? 2.4 : 1.6;
  let columns = Math.ceil(Math.sqrt((40 * aspect * height) / d.widthMm!));
  let layers = 1;
  const positions: { column: number; layer: number }[] = [];
  for (let column = 0; column < columns && positions.length < count; column++)
    positions.push({ column, layer: 0 });
  while (positions.length < count) {
    if ((layers + 1) * height * aspect > columns * d.widthMm!) {
      const column = columns++;
      for (let layer = 0; layer < layers && positions.length < count; layer++)
        positions.push({ column, layer });
    } else {
      const layer = layers++;
      for (let column = 0; column < columns && positions.length < count; column++)
        positions.push({ column, layer });
    }
  }
  return positions;
}

function tileWidths(width: number, members: readonly number[], seed: number) {
  const reachable = new Set([0]);
  for (let mm = 20; mm <= width; mm += 20) {
    if (members.some((member) => reachable.has(mm - member))) reachable.add(mm);
  }
  if (!reachable.has(width)) return [];
  const result: number[] = [];
  let remaining = width;
  while (remaining > 0) {
    const candidates = members.filter((member) => reachable.has(remaining - member));
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const member = candidates[seed % candidates.length];
    result.push(member);
    remaining -= member;
  }
  return result;
}

export function getStorageOptions(variant: ProductVariant, quantity: number) {
  if (!isUnsortedTimber(variant)) {
    const count = Math.max(1, Math.min(500, Math.trunc(quantity)));
    return Array.from({ length: count }, (_, i) => i + 1);
  }
  const d = variant.dimensions!;
  const sumWidth = Math.round((quantity * 1e9) / (d.lengthMm! * d.thicknessMm!));
  const members = variant.volumeCalculation!.memberWidthsCm.map((cm) => cm * 10);
  return [
    200, 240, 280, 300, 400, 500, 800, 1000, 1200, 1600, 2000, 2500, 3000, 4000, 5000, 6000, 8000,
    10000, 12000,
  ].filter((width) => sumWidth % width === 0 && tileWidths(width, members, 1).length > 0);
}

export function getDefaultStorageOption(
  variant: ProductVariant,
  quantity: number,
  requested?: TimberLayout,
) {
  if (typeof requested === "object" && "space" in requested)
    return getTimberStorage(variant, quantity, requested).option;
  if (typeof requested === "object" && "limitMm" in requested)
    requested = getLimitArrangement(variant, quantity, requested);
  const options = getStorageOptions(variant, quantity);
  const d = variant.dimensions!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  const unsorted = isUnsortedTimber(variant);
  const count = Math.max(1, Math.min(500, Math.trunc(quantity)));
  if (requested === undefined) {
    if (!unsorted) {
      return Math.max(...getAutomaticPieces(variant, count).map((p) => p.column)) + 1;
    }
    const sizes = (option: number) => ({
      width: unsorted ? option : option * d.widthMm!,
      height: unsorted
        ? (quantity * 1e9) / (d.lengthMm! * option)
        : Math.ceil(count / option) * height,
    });
    const wide = options.filter((option) => {
      const size = sizes(option);
      return size.width >= size.height;
    });
    const candidates = wide.length ? wide : options;
    return candidates.reduce((best, option) => {
      const a = sizes(option),
        b = sizes(best);
      return Math.abs(Math.log(a.width / a.height)) < Math.abs(Math.log(b.width / b.height))
        ? option
        : best;
    }, candidates[0]);
  }
  const preferred =
    typeof requested === "number"
      ? requested
      : unsorted
        ? (quantity * 1e9) / (d.lengthMm! * height * Math.max(1, requested.rows))
        : Math.ceil(count / Math.min(count, Math.max(1, Math.round(requested.rows))));
  return options.reduce(
    (best, value) => (Math.abs(value - preferred) < Math.abs(best - preferred) ? value : best),
    options[0],
  );
}

export function getTimberStorage(
  variant: ProductVariant,
  quantity: number,
  requested?: TimberLayout,
): {
  pieces: {
    column: number;
    layer: number;
    width: number;
    offset: number;
    pile: number;
    outside?: boolean;
  }[];
  outsideCount: number;
  outsideVolumeM3: number;
  option: number;
  layers: number;
  stackWidth: number;
  stackHeight: number;
  length: number;
  pieceLength: number;
  piles: number;
  height: number;
  count: number;
  unsorted: boolean;
  volumeM3: number;
} {
  if (typeof requested === "object" && "space" in requested) {
    const space = requested.space;
    if (Object.values(space).every((value) => value === undefined))
      return getTimberStorage(variant, quantity);
    const arrangement =
      space.width !== undefined
        ? getTimberLayoutForDimension(variant, quantity, "width", space.width)
        : space.height !== undefined
          ? getTimberLayoutForDimension(variant, quantity, "height", space.height)
          : undefined;
    const base = getTimberStorage(variant, quantity, arrangement);
    const rowsPerPile =
      space.height === undefined
        ? base.layers
        : Math.max(1, Math.floor((space.height + 0.001) / base.height));
    const slots =
      space.length === undefined
        ? 1
        : Math.max(0, Math.floor((space.length + 0.001) / base.pieceLength));
    const crossSectionFits =
      (space.width === undefined || base.stackWidth <= space.width + 0.001) &&
      (space.height === undefined || base.height <= space.height + 0.001);
    const groundSlots = Math.max(1, slots);
    const pieces = base.pieces.map((piece) => {
      // Fill every available length slot before adding another layer.
      const layer = Math.floor(piece.layer / groundSlots);
      const pile = (piece.layer % groundSlots) + Math.floor(layer / rowsPerPile) * groundSlots;
      return {
        ...piece,
        pile,
        layer: layer % rowsPerPile,
        outside: !crossSectionFits || pile >= slots,
      };
    });
    const inside = pieces.filter((p) => !p.outside);
    const outside = pieces.filter((p) => p.outside);
    const piles = inside.length ? Math.max(...inside.map((p) => p.pile)) + 1 : 0;
    const layers = inside.length ? Math.max(...inside.map((p) => p.layer)) + 1 : 0;
    return {
      ...base,
      pieces,
      outsideCount: outside.length,
      outsideVolumeM3: outside.reduce(
        (sum, p) => sum + (p.width * base.height * base.pieceLength) / 1e9,
        0,
      ),
      layers,
      stackHeight: layers * base.height,
      length: base.length * piles,
      pieceLength: base.length,
      piles,
    };
  }
  if (typeof requested === "object" && "limitMm" in requested)
    requested = getLimitArrangement(variant, quantity, requested);
  const d = variant.dimensions!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  const length = d.lengthMm!;
  const unsorted = isUnsortedTimber(variant);
  const automatic =
    requested === undefined && !unsorted
      ? getAutomaticPieces(variant, Math.max(1, Math.min(500, Math.trunc(quantity))))
      : null;
  const option = automatic
    ? Math.max(...automatic.map((p) => p.column)) + 1
    : getDefaultStorageOption(variant, quantity, requested);
  const stackWidth = unsorted ? option : option * d.widthMm!;
  const layers = automatic
    ? Math.max(...automatic.map((p) => p.layer)) + 1
    : unsorted
      ? Math.round((quantity * 1e9) / (length * height * stackWidth))
      : typeof requested === "object"
        ? Math.min(
            Math.max(1, Math.min(500, Math.trunc(quantity))),
            Math.max(1, Math.round(requested.rows)),
          )
        : Math.ceil(Math.max(1, Math.min(500, Math.trunc(quantity))) / option);
  const members = variant.volumeCalculation?.memberWidthsCm.map((cm) => cm * 10) ?? [];
  const pieces: { column: number; layer: number; width: number; offset: number; pile: number }[] =
    automatic?.map((p) => ({ ...p, pile: 0, width: d.widthMm!, offset: p.column * d.widthMm! })) ??
    [];
  for (let layer = 0; !automatic && layer < layers; layer++) {
    const widths = unsorted
      ? tileWidths(stackWidth, members, layer + Math.round(length))
      : Array<number>(
          typeof requested === "object"
            ? Math.floor(Math.max(1, Math.min(500, Math.trunc(quantity))) / layers) +
                (layer < Math.max(1, Math.min(500, Math.trunc(quantity))) % layers ? 1 : 0)
            : Math.min(option, Math.max(1, Math.min(500, Math.trunc(quantity))) - layer * option),
        ).fill(d.widthMm!);
    let offset = 0;
    widths.forEach((width, column) => {
      pieces.push({ column, layer, width, offset, pile: 0 });
      offset += width;
    });
  }
  return {
    pieces,
    outsideCount: 0,
    outsideVolumeM3: 0,
    pieceLength: length,
    piles: 1,
    option,
    layers,
    stackWidth,
    stackHeight: layers * height,
    length,
    height,
    count: pieces.length,
    unsorted,
    volumeM3: pieces.reduce((sum, p) => sum + (p.width * height * length) / 1e9, 0),
  };
}

export function getTimberLayoutForDimension(
  variant: ProductVariant,
  quantity: number,
  axis: "width" | "height",
  mm: number,
): number | { rows: number } {
  const d = variant.dimensions!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  if (isUnsortedTimber(variant)) {
    const options = getStorageOptions(variant, quantity);
    if (axis === "width")
      return Math.max(...options.filter((width) => width <= mm + 0.001), options[0]);
    const rows = Math.max(1, Math.floor((mm + 0.001) / height));
    const requiredWidth = (quantity * 1e9) / (d.lengthMm! * rows * height);
    return options.find((width) => width >= requiredWidth - 0.001) ?? options[options.length - 1];
  }
  if (axis === "height") return { rows: Math.max(1, Math.floor((mm + 0.001) / height)) };
  return Math.max(1, Math.floor((mm + 0.001) / d.widthMm!));
}

export function getTimberLayoutForSpace(
  variant: ProductVariant,
  quantity: number,
  axis: "width" | "height",
  limitMm: number,
  otherLimitMm: number,
) {
  const requestedWidth = axis === "width" ? limitMm : otherLimitMm;
  const requestedHeight = axis === "height" ? limitMm : otherLimitMm;
  const d = variant.dimensions!;
  const minimumWidth = isUnsortedTimber(variant)
    ? getStorageOptions(variant, quantity)[0]
    : d.widthMm!;
  let width = Math.max(requestedWidth, minimumWidth);
  let height = Math.max(requestedHeight, (d.heightMm ?? d.thicknessMm)!);
  const wide = getTimberStorage(
    variant,
    quantity,
    getTimberLayoutForDimension(variant, quantity, "width", width),
  );
  if (wide.stackHeight > height + 0.001) {
    const tall = getTimberStorage(
      variant,
      quantity,
      getTimberLayoutForDimension(variant, quantity, "height", height),
    );
    const widthGrowth = Math.max(0, tall.stackWidth - width);
    const heightGrowth = wide.stackHeight - height;
    if (
      tall.stackHeight <= height + 0.001 &&
      (widthGrowth < heightGrowth || (widthGrowth === heightGrowth && axis === "height"))
    )
      width = Math.max(width, tall.stackWidth);
    else height = wide.stackHeight;
  }
  const adjustments: NonNullable<Extract<TimberLayout, { limitMm: number }>["adjustments"]> = [];
  if (width > requestedWidth + 0.001)
    adjustments.push({ axis: "width", fromMm: requestedWidth, toMm: width });
  if (height > requestedHeight + 0.001)
    adjustments.push({ axis: "height", fromMm: requestedHeight, toMm: height });
  return {
    axis,
    limitMm: axis === "width" ? width : height,
    otherLimitMm: axis === "width" ? height : width,
    adjustments,
  };
}

export function getTimberCapacity(
  variant: ProductVariant,
  widthMm: number,
  heightMm: number,
  lengthMm: number,
  maxQuantity = isUnsortedTimber(variant) ? 20 : 500,
) {
  const d = variant.dimensions!;
  const height = (d.heightMm ?? d.thicknessMm)!;
  const rows = Math.max(0, Math.floor((heightMm + 0.001) / height));
  if (lengthMm < d.lengthMm! || widthMm <= 0 || rows === 0)
    return { capacity: 0, quantity: 0, option: 1 };
  if (!isUnsortedTimber(variant)) {
    const columns = Math.max(0, Math.floor((widthMm + 0.001) / d.widthMm!));
    const capacity = columns * rows * Math.floor((lengthMm + 0.001) / d.lengthMm!);
    return {
      capacity,
      quantity: Math.min(maxQuantity, capacity),
      option: Math.max(1, Math.min(columns, maxQuantity)),
    };
  }
  const capacity =
    (widthMm * rows * height * d.lengthMm! * Math.floor((lengthMm + 0.001) / d.lengthMm!)) / 1e9;
  for (
    let quantity = Math.min(maxQuantity, Math.floor(capacity + 1e-9));
    quantity >= 1;
    quantity--
  ) {
    const options = getStorageOptions(variant, quantity).filter(
      (width) =>
        width <= widthMm && (quantity * 1e9) / (d.lengthMm! * width) <= rows * height + 0.001,
    );
    if (options.length) return { capacity, quantity, option: Math.max(...options) };
  }
  return { capacity, quantity: 0, option: 1 };
}

export const formatTimberDimension = (mm: number) =>
  mm >= 1000
    ? `${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 }).format(mm / 1000)} m`
    : `${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 }).format(mm / 10)} cm`;
