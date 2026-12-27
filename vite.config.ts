// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { PRODUCT_CATEGORIES } from "./src/lib/product-catalog.ts";

const productionAssets = process.env.npm_lifecycle_event === "build";

export default defineConfig({
  nitro: false,
  vite: {
    publicDir: productionAssets ? ".production-public" : "public",
    define: {
      "import.meta.env.VITE_RESPONSIVE_PRODUCT_GALLERY": JSON.stringify(String(productionAssets)),
    },
  },
  tanstackStart: {
    pages: [
      { path: "/" },
      { path: "/category/pergoly/" },
      ...PRODUCT_CATEGORIES.filter((category) => category.sectionId === "rezivo").map(
        (category) => ({
          path: `/category/${category.id}/`,
        }),
      ),
    ],
    prerender: {
      enabled: true,
      // The three pergola configurations share the overview's static HTML.
      filter: ({ path }: { path: string }) => !/[?#]/.test(path),
    },
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
