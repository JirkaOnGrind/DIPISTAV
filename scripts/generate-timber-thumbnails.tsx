import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  PRODUCT_CATEGORIES,
  getDefaultTimberSelection,
  resolveProductVariant,
} from "../src/lib/product-catalog";
import { getTimberTexture } from "../src/lib/timber-geometry";

const root = path.resolve(import.meta.dirname, "../public");
await fs.mkdir(path.join(root, "images/illustrations/timber-storage"), { recursive: true });
for (const category of PRODUCT_CATEGORIES.filter((c) => c.sectionId === "rezivo")) {
  const mode = category.modes?.[0]?.id;
  const variant = resolveProductVariant(category, mode, getDefaultTimberSelection(category, mode))!;
  const { source, corners } = getTimberTexture(variant);
  const texture = await sharp(path.join(root, source))
    .resize({ width: 640 })
    .webp({ quality: 85 })
    .toBuffer();
  const data = `data:image/webp;base64,${texture.toString("base64")}`;
  // Category icons show one representative piece, independently of order quantities.
  // Frame the original drawing: physical four-metre laths become needles at card size.
  const minX = Math.min(...corners.map(([x]) => x)) - 12;
  const minY = Math.min(...corners.map(([, y]) => y)) - 12;
  const width = Math.max(...corners.map(([x]) => x)) - minX + 12;
  const height = Math.max(...corners.map(([, y]) => y)) - minY + 12;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${category.thumbnailAlt}" viewBox="0 0 1000 625" data-selling-unit-count="1">
  <svg x="70" y="52.5" width="860" height="520" viewBox="${minX} ${minY} ${width} ${height}" preserveAspectRatio="xMidYMid meet">
    <image href="${data}" width="1536" height="1024" />
  </svg>
</svg>`;
  await fs.writeFile(path.join(root, category.imageSrc), svg);
}
console.log("Generated four single-piece timber thumbnails from original artwork.");
