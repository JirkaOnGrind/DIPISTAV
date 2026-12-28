import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, Phone, ShoppingCart, X } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useCart } from "@/lib/cart";
import { preloadCartSheet } from "@/components/cart-sheet-loader";
import {
  COMPANY_ADDRESS,
  COMPANY_EMAIL,
  COMPANY_EMAIL_HREF,
  COMPANY_NAME,
  COMPANY_PHONE_DISPLAY,
  COMPANY_PHONE_HREF,
  OPENING_HOURS,
  SITE_NAVIGATION,
} from "@/lib/site";

function SiteNavLink({
  href,
  label,
  currentPath,
  activeSectionHref,
  route,
  onClick,
  mobile = false,
}: {
  href: string;
  label: string;
  currentPath: string;
  activeSectionHref: string;
  route: string;
  onClick?: () => void;
  mobile?: boolean;
}) {
  const isActive = currentPath === "/" ? activeSectionHref === href : route === currentPath;

  return (
    <a
      href={href}
      onClick={onClick}
      aria-current={isActive ? (currentPath === "/" ? "location" : "page") : undefined}
      className={
        mobile
          ? `block rounded-2xl px-4 py-3 text-base transition ${
              isActive
                ? "font-bold text-[#234A33]"
                : "font-semibold text-[#1E293B] hover:bg-[#F5F2E9] hover:text-[#234A33]"
            }`
          : `rounded-xl px-3 py-2 text-sm transition-colors ${
              isActive
                ? "font-bold text-[#234A33]"
                : "font-semibold text-[#1E293B]/80 hover:bg-[#F5F2E9] hover:text-[#A86D38]"
            }`
      }
    >
      {label}
    </a>
  );
}

function CartButton() {
  const { itemCount, openCart } = useCart();

  return (
    <button
      aria-label="Otevřít košík"
      onClick={openCart}
      onPointerEnter={preloadCartSheet}
      onPointerDown={preloadCartSheet}
      onFocus={preloadCartSheet}
      className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#A86D38] text-white shadow-sm transition hover:bg-[#8a5528]"
    >
      <ShoppingCart className="h-5 w-5" />
      {itemCount > 0 && (
        <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#234A33] px-1 text-[10px] font-black text-white">
          {itemCount}
        </span>
      )}
    </button>
  );
}

export function SiteShell({
  children,
  productDetail = false,
}: {
  children: ReactNode;
  productDetail?: boolean;
}) {
  const currentLocation = useRouterState({ select: (state) => state.location });
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSectionHref, setActiveSectionHref] = useState("");
  const headerRef = useRef<HTMLElement>(null);
  const [productFooterVisible, setProductFooterVisible] = useState(false);
  const logoSrc = "/images/logo-dipi.webp";
  const currentPath = currentLocation.pathname.replace(/\/+$/, "") || "/";

  useEffect(() => {
    if (currentPath !== "/") return;

    const sections = SITE_NAVIGATION.flatMap((item) => {
      const element = item.sectionId ? document.getElementById(item.sectionId) : null;
      return element ? [{ href: item.href, element }] : [];
    });
    let frame: number | undefined;
    const updateActiveSection = () => {
      if (frame !== undefined) return;
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 0;
        const activationLine =
          headerHeight + Math.max(24, (window.innerHeight - headerHeight) * 0.2);
        let activeHref = "";
        let closestTop = -Infinity;
        for (const section of sections) {
          const top = section.element.getBoundingClientRect().top;
          if (top <= activationLine && top > closestTop) {
            activeHref = section.href;
            closestTop = top;
          }
        }
        setActiveSectionHref(activeHref);
      });
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("hashchange", updateActiveSection);
    const resizeObserver = new ResizeObserver(updateActiveSection);
    if (headerRef.current) resizeObserver.observe(headerRef.current);
    for (const section of sections) resizeObserver.observe(section.element);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("hashchange", updateActiveSection);
      resizeObserver.disconnect();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [currentPath, currentLocation.hash]);

  useEffect(() => {
    if (!productDetail) return;

    let frame: number | undefined;
    const updateFooterVisibility = () => {
      if (frame !== undefined) return;
      frame = window.requestAnimationFrame(() => {
        frame = undefined;
        setProductFooterVisible(window.scrollY >= 1);
      });
    };
    updateFooterVisibility();
    window.addEventListener("scroll", updateFooterVisibility, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateFooterVisibility);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [productDetail]);

  return (
    <div
      data-homepage={currentPath === "/" || undefined}
      data-product-detail-shell={productDetail || undefined}
      data-product-footer-visible={productDetail && productFooterVisible ? true : undefined}
      className="grid min-h-dvh grid-rows-[auto_1fr_auto] overflow-x-clip bg-background text-foreground"
    >
      <header
        ref={headerRef}
        className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 xl:grid xl:grid-cols-[1fr_auto_1fr]">
          <a href="/" className="flex min-w-0 items-center">
            <img
              src={logoSrc}
              alt={COMPANY_NAME}
              width="750"
              height="388"
              decoding="async"
              fetchPriority="high"
              className="h-14 w-auto shrink-0 object-contain md:h-16"
            />
          </a>

          <nav className="hidden items-center gap-1 xl:flex">
            {SITE_NAVIGATION.map((item) => (
              <SiteNavLink
                key={item.href}
                currentPath={currentPath}
                activeSectionHref={activeSectionHref}
                {...item}
              />
            ))}
          </nav>

          <div className="flex items-center gap-2 xl:justify-self-end">
            <a
              href={COMPANY_PHONE_HREF}
              aria-label={`Zavolat na ${COMPANY_PHONE_DISPLAY}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#A86D38] text-white shadow-sm transition hover:bg-[#8a5528] lg:hidden"
            >
              <Phone className="h-5 w-5" aria-hidden />
            </a>
            <CartButton />
            <button
              aria-label="Otevřít menu"
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#A86D38] text-white shadow-sm transition hover:bg-[#8a5528] xl:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute right-0 top-0 flex h-full w-[86%] max-w-sm flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <img
                src={logoSrc}
                alt={COMPANY_NAME}
                width="750"
                height="388"
                decoding="async"
                className="h-12 w-auto object-contain"
              />
              <button
                aria-label="Zavřít menu"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4">
              {SITE_NAVIGATION.map((item) => (
                <SiteNavLink
                  key={item.href}
                  currentPath={currentPath}
                  activeSectionHref={activeSectionHref}
                  mobile
                  onClick={() => setMenuOpen(false)}
                  {...item}
                />
              ))}
            </nav>

            <div className="border-t border-border p-5">
              <a
                href={COMPANY_PHONE_HREF}
                className="flex w-full items-center justify-center rounded-2xl bg-[#234A33] px-4 py-3 text-sm font-bold text-white"
              >
                Volejte {COMPANY_PHONE_DISPLAY}
              </a>
              <a
                href={COMPANY_EMAIL_HREF}
                className="mt-2 block text-center text-sm font-semibold text-[#234A33]"
              >
                {COMPANY_EMAIL}
              </a>
            </div>
          </aside>
        </div>
      )}

      <main className="min-w-0">{children}</main>

      <footer className="bg-[#1E293B] text-white/80">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <img
              src={logoSrc}
              alt="DIPISTAV"
              width="750"
              height="388"
              loading="lazy"
              decoding="async"
              className="h-12 w-auto object-contain"
            />
            <p className="mt-3 text-sm text-white/70">
              Stavební řezivo a pergoly na míru přímo z české pily. Skladové profily i řezivo na
              míru do 8 metrů.
            </p>
          </div>

          <div className="lg:text-center">
            <div className="mb-3 text-sm font-black uppercase tracking-wide text-white">
              Kontakt
            </div>
            <ul className="space-y-1.5 text-sm">
              <li>
                <a href={COMPANY_PHONE_HREF} className="hover:text-white hover:underline">
                  {COMPANY_PHONE_DISPLAY}
                </a>
              </li>
              <li>
                <a href={COMPANY_EMAIL_HREF} className="hover:text-white hover:underline">
                  {COMPANY_EMAIL}
                </a>
              </li>
              <li>{COMPANY_ADDRESS}</li>
              <li>IČO: 21348146</li>
              <li>DIČ: CZ0603095504</li>
            </ul>
          </div>

          <div className="lg:justify-self-end">
            <div className="mb-3 text-sm font-black uppercase tracking-wide text-white">
              Otevírací doba
            </div>
            <ul className="space-y-1.5 text-sm">
              {OPENING_HOURS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 text-xs">
            <p className="text-white/50">
              © {new Date().getFullYear()} DIPISTAV – stavební řezivo a pergoly. Všechna práva
              vyhrazena.
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-white/80">
              <Link
                to="/obchodni-podminky/"
                className="underline underline-offset-4 hover:text-white"
              >
                Obchodní podmínky
              </Link>
              <Link
                to="/ochrana-osobnich-udaju/"
                className="underline underline-offset-4 hover:text-white"
              >
                Ochrana osobních údajů
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
