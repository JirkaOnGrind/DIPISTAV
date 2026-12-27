export type GalleryPhoto = { src: string; alt: string };

export const GALLERY_THUMBNAIL_WIDTH = 224;
export const GALLERY_MOBILE_WIDTH = 768;

export function galleryImageSource(src: string, width: number) {
  return src.replace(/\.webp$/, `-${width}w.webp`);
}

export const PRODUCT_GALLERY: Record<string, readonly GalleryPhoto[]> = {
  "drivi-na-paletach": [
    {
      src: "/images/products/drivi-palety-15.webp",
      alt: "Palety štípaného dřeva na nákladním autě s hydraulickou rukou",
    },
    {
      src: "/images/products/drivi-palety-detail.webp",
      alt: "Detail štípaného dřeva v paletách zabalených do fólie na nákladním autě",
    },
  ],
  fosny: [
    { src: "/images/products/fosny-detail.webp", alt: "Detail čel a struktury stavebních fošen" },
    {
      src: "/images/products/fosny-sklad.webp",
      alt: "Stavební fošny svázané v balících a uložené na prokladech ve skladu",
    },
  ],
  prkna: [
    { src: "/images/products/prkna-detail.webp", alt: "Detail naskládaných stavebních prken" },
  ],
  krajinky: [
    {
      src: "/images/products/krajinky-detail.webp",
      alt: "Detail krajinek s kůrou a přiloženým svinovacím metrem",
    },
  ],
  "stipane-drevo": [
    { src: "/images/products/stipane-volne-19.webp", alt: "Detail volně loženého štípaného dřeva" },
    {
      src: "/images/products/stipane-volne-3.webp",
      alt: "Hromada volně loženého štípaného dřeva v areálu",
    },
    {
      src: "/images/products/stipane-volne-5.webp",
      alt: "Volně ložené štípané dřevo připravené k odběru",
    },
    { src: "/images/products/stipane-volne-7.webp", alt: "Štípaná polena volně ložená na přívěsu" },
  ],
  tramy: [
    { src: "/images/products/tramy-18.webp", alt: "Stavební trámy připravené v proložené hranici" },
    { src: "/images/products/tramy-0.webp", alt: "Balíky stavebních trámů ve skladu" },
    { src: "/images/products/tramy-20.webp", alt: "Detail čel a povrchu stavebních trámů" },
    { src: "/images/products/late-1.webp", alt: "Stavební trámy svázané v proložených balících" },
    { src: "/images/products/late-21.webp", alt: "Balík stavebních trámů připravený k odběru" },
  ],
  late: [
    { src: "/images/products/late-17.webp", alt: "Detail čel střešních latí" },
    { src: "/images/products/fosny-14.webp", alt: "Střešní latě uložené na prokladech" },
    { src: "/images/products/fosny-13.webp", alt: "Hranice střešních latí v areálu pily" },
  ],
};
