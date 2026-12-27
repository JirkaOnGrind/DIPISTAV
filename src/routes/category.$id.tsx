import { lazy, Suspense, useSyncExternalStore } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PergolaCategoryPage } from "@/components/pergola-category-page";
import { SiteShell } from "@/components/site-shell";
import { ProductDetailPage } from "@/components/product-detail-page";
import { ProductHeader } from "@/components/product-header";
import { PRODUCT_GALLERY } from "@/lib/product-gallery";
import { getProductCategory } from "@/lib/product-catalog";
import { isPergolaModel, PERGOLA_MODELS } from "@/lib/pergola";
import { noIndex, pageSeo } from "@/lib/seo";
import { FUEL_STORE_URL } from "@/lib/site";
import "@/components/pergola.css";

const PergolaConfigurator = lazy(() => import("@/components/pergola-configurator"));

const categoryDescriptions: Record<string, string> = {
  tramy:
    "Stavební trámy na krovy, stropy a pergoly v různých průřezech a délkách. Vyberte rozměr a množství a spočítejte cenu přímo od pily DIPISTAV.",
  fosny:
    "Stavební fošny na bednění a pevné podlahy. Vyberte průřez a délku a spočítejte cenu s možností dopravy nebo odběru ve Všesulově.",
  prkna:
    "Tříděná i netříděná stavební prkna na střechy, obklady a další práce. Nastavte tloušťku, délku a množství v konfigurátoru DIPISTAV.",
  late: "Střešní latě na střechy a podbití přímo z pily DIPISTAV. Vyberte profil, délku a počet kusů a zjistěte cenu online.",
};

// The static HTML for every pergola URL is the same overview. Read the
// selected model after hydration on direct visits, and immediately in the SPA.
const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export const Route = createFileRoute("/category/$id")({
  beforeLoad: ({ params }) => {
    if (params.id === "pergoly") return;
    const category = getProductCategory(params.id);
    if (!category) throw notFound();
    if (category.sectionId === "paliva") {
      throw Route.redirect({ href: FUEL_STORE_URL, statusCode: 301, search: true });
    }
  },
  validateSearch: (search: Record<string, unknown>) => ({
    model: isPergolaModel(search.model) ? search.model : undefined,
  }),
  head: ({ params }) => {
    if (params.id === "pergoly") {
      return pageSeo(
        "/category/pergoly",
        "Dřevěné pergoly na míru – konfigurátor | DIPISTAV",
        "Navrhněte si dřevěnou pergolu na míru. Vyberte samostatnou, nástěnnou nebo sedlovou konstrukci, rozměry a doplňky a zjistěte orientační cenu.",
        "/images/pergolas/freestanding-pent.webp",
      );
    }

    const category = getProductCategory(params.id);
    if (!category) {
      return { meta: [{ title: "Kategorie nebyla nalezena | DIPISTAV" }, noIndex] };
    }

    return pageSeo(
      `/category/${category.id}`,
      `${category.title} – konfigurátor a cena | DIPISTAV`,
      categoryDescriptions[category.id] ?? category.description,
      PRODUCT_GALLERY[category.id]?.[0]?.src,
    );
  },
  notFoundComponent: CategoryNotFound,
  component: CategoryRouteComponent,
});

function CategoryRouteComponent() {
  const { id } = Route.useParams();
  const { model } = Route.useSearch();
  const hydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const category = getProductCategory(id);

  if (id === "pergoly" && (!model || !hydrated)) return <PergolaCategoryPage />;

  if (id === "pergoly" && model)
    return (
      <Suspense
        fallback={
          <SiteShell productDetail>
            <div className="pergola-surface">
              <div className="pergola-surface-texture" aria-hidden />
              <section className="pergola-page" aria-label="Načítání konfigurátoru pergoly">
                <ProductHeader
                  title={
                    <>
                      Pergola <span className="pergola-title-accent">na míru.</span>
                    </>
                  }
                  description={PERGOLA_MODELS[model].label}
                />
                <div className="pergola-layout">
                  <div className="pergola-stage">
                    <div className="pergola-viewer" data-viewer-status="loading">
                      <div className="pergola-viewer-message" data-status="loading" role="status">
                        Načítáme konfigurátor pergoly…
                      </div>
                    </div>
                  </div>
                  <aside className="pergola-panel pergola-panel-skeleton" aria-hidden="true" />
                </div>
              </section>
            </div>
          </SiteShell>
        }
      >
        <PergolaConfigurator key={model} model={model} />
      </Suspense>
    );

  return category ? <ProductDetailPage category={category} /> : <CategoryNotFound />;
}

function CategoryNotFound() {
  return (
    <SiteShell>
      <section className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-[2rem] border border-border bg-white p-8 text-center shadow-sm">
          <h1 className="text-3xl font-black tracking-tight text-[#1E293B]">
            Kategorie nebyla nalezena
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Vybraná stránka produktu neexistuje. Vraťte se prosím na přehled kategorií a zvolte jiný
            typ řeziva.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#234A33] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1A3826]"
          >
            Zpět na úvod
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
