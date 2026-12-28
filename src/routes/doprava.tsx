import { createFileRoute } from "@tanstack/react-router";
import { Clock3, MapPin, Truck, Wallet } from "lucide-react";
import "./doprava.css";
import { ShippingCalculator } from "@/components/shipping-calculator";
import { SiteShell } from "@/components/site-shell";
import {
  COMPANY_ADDRESS_LINES,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_PHONE_HREF,
} from "@/lib/site";

import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/doprava")({
  head: () =>
    pageSeo(
      "/doprava",
      "Doprava řeziva 35 Kč/km a osobní odběr | DIPISTAV",
      "Doprava stavebního řeziva autem s hydraulickou rukou za 35 Kč/km. Osobní odběr ve Všesulově zdarma včetně nakládky VZV. Dodání cca 15 dní, bez zálohy předem.",
      "/images/doprava.webp",
    ),
  component: DopravaPage,
});

function DopravaPage() {
  return (
    <SiteShell>
      <div className="shipping-first-screen">
        <section className="border-b border-[#234A33]/10 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
            <div>
              <h1 className="text-[1.75rem] font-black tracking-tight text-[#1E293B] sm:text-[2.5rem]">
                Možnosti dopravy a osobního odběru
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-[#1E293B]/75">
                Řezivo vám přivezeme až na místo autem s hydraulickou rukou, nebo si ho vyzvednete
                na pile ve Všesulově. Zálohy předem nevybíráme.
              </p>
            </div>

            <dl className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "Doprava",
                  value: "35 Kč/km",
                  detail: "Auto s hydraulickou rukou, cena podle trasy tam i zpět.",
                },
                {
                  label: "Osobní odběr",
                  value: "Zdarma",
                  detail: "Všesulov, Po–Pá 7:00–16:00, nakládka VZV zdarma.",
                },
                {
                  label: "Dodací lhůta",
                  value: "Cca 15 dní",
                  detail: "Přesný termín potvrdíme po přijetí objednávky.",
                },
                {
                  label: "Platba",
                  value: "Bez zálohy",
                  detail: "Platíte při převzetí hotově, nebo převodem podle faktury.",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#A86D38]/15 bg-[#FBF8F1] px-4 py-4"
                >
                  <dt className="text-xs font-bold uppercase tracking-[0.16em] text-[#A86D38]">
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-xl font-black tracking-tight text-[#1E293B]">
                    {item.value}
                  </dd>
                  <dd className="mt-1 text-sm leading-6 text-[#1E293B]/70">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section
          aria-labelledby="delivery-heading"
          className="shipping-delivery mx-auto max-w-7xl px-4 py-6 sm:py-8"
        >
          <div className="shipping-delivery-box rounded-[2rem] border border-[#A86D38]/20 bg-white p-5 shadow-sm sm:p-6">
            <div className="shipping-delivery-heading mb-5">
              <h2
                id="delivery-heading"
                className="text-xl font-black tracking-tight text-[#1E293B] sm:text-2xl"
              >
                Doprava s hydraulickou rukou
              </h2>
            </div>

            <div className="shipping-delivery-grid grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
              <div className="shipping-delivery-details space-y-4 lg:order-2">
                <div className="shipping-delivery-benefits">
                  <p className="text-sm leading-6 text-[#1E293B]/78">
                    Dovezeme stavební řezivo přímo na stavbu a hydraulickou rukou ho složíme i tam,
                    kde je potřeba přesná manipulace. Cena dopravy je 35 Kč/km.
                  </p>

                  <ul className="mt-3 grid list-disc gap-2 pl-5 marker:text-[#234A33]">
                    {[
                      "Složení materiálu hydraulickou rukou bez nutnosti zajišťovat další techniku.",
                      "Vhodné pro trámy, fošny, prkna i objemnější zakázky na míru.",
                      "Orientační dodací lhůta je cca 15 dní. Termín potvrdíme po přijetí objednávky.",
                    ].map((item) => (
                      <li key={item} className="text-sm leading-6 text-[#1E293B]/85">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <ShippingCalculator />
              </div>

              <div className="shipping-delivery-photo lg:order-1">
                <div className="shipping-delivery-photo-frame">
                  <img
                    src="/images/doprava.webp"
                    width="1200"
                    height="1600"
                    alt="Nákladní vůz DIPISTAV s hydraulickou rukou při rozvozu řeziva"
                    decoding="async"
                    fetchPriority="high"
                    className="block h-auto w-full rounded-2xl"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section
        id="osobni-odber"
        aria-labelledby="pickup-heading"
        className="shipping-pickup mx-auto max-w-7xl scroll-mt-24 px-4 pb-8 sm:pb-10"
      >
        <div className="grid gap-6 rounded-[2rem] bg-[#234A33] p-5 text-white shadow-sm sm:p-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h2 id="pickup-heading" className="text-xl font-black tracking-tight sm:text-2xl">
              Osobní odběr na pile (Zdarma)
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80">
              Přijeďte si pro dřevo osobně. Materiál vám nachystáme předem a naložení vysokozdvižným
              vozíkem máte bez příplatku.
            </p>

            <div className="mt-6 grid gap-3">
              <div className="flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3 text-sm font-semibold">
                <MapPin className="h-4 w-4 shrink-0 text-[#D9B48A]" />
                {COMPANY_ADDRESS_LINES.join(", ")}
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3 text-sm font-semibold">
                <Clock3 className="h-4 w-4 shrink-0 text-[#D9B48A]" />
                Po–Pá: 7:00 – 16:00
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3 text-sm font-semibold">
                <Truck className="h-4 w-4 shrink-0 text-[#D9B48A]" />
                Nakládka vysokozdvižným vozíkem zdarma
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3 text-sm font-semibold">
                <Wallet className="h-4 w-4 shrink-0 text-[#D9B48A]" />
                Zálohy předem nevybíráme
              </div>
            </div>
          </div>

          <div className="rounded-[1.75rem] bg-white p-5 text-[#1E293B] sm:p-6">
            <h3 className="text-xl font-black tracking-tight">Specifikace odběru</h3>
            <div className="mt-5 space-y-4 text-sm leading-7 text-[#1E293B]/78">
              <p>
                Při dokončení objednávky v košíku zvolte osobní odběr na pile. Materiál vám
                připravíme podle objednaných rozměrů a množství. Orientační lhůta přípravy je cca 15
                dní.
              </p>
              <p>
                Platba probíhá při převzetí. Zálohy předem nevybíráme. Pokud máte k odběru dotaz,
                rádi vám poradíme.
              </p>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <a
                href={COMPANY_MAPS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center rounded-2xl bg-[#A86D38] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#8a5528]"
              >
                Otevřít v Google Maps
              </a>
              <a
                href={COMPANY_PHONE_HREF}
                className="inline-flex items-center justify-center rounded-2xl border border-[#234A33]/15 px-5 py-3 text-sm font-bold text-[#234A33] transition hover:bg-[#F1F5EE]"
              >
                Mám dotaz k odběru
              </a>
            </div>
          </div>
        </div>
      </section>
      <section aria-labelledby="oversized-heading" className="mx-auto max-w-7xl px-4 pb-8 sm:pb-10">
        <div className="rounded-[2rem] border border-[#A86D38]/20 bg-[#FBF8F1] p-5 shadow-sm sm:p-6">
          <h2
            id="oversized-heading"
            className="text-xl font-black tracking-tight text-[#1E293B] sm:text-2xl"
          >
            Nadrozměrná doprava
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-[#1E293B]/78">
            Pro trámy nad 8 metrů nebo kompletní krovy na míru domluvíme individuální dopravu.
            Zavolejte nám a společně probereme rozměry materiálu, místo vykládky i termín dodání.
          </p>
          <a
            href={COMPANY_PHONE_HREF}
            className="mt-5 inline-flex items-center justify-center rounded-2xl bg-[#A86D38] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#8a5528]"
          >
            <span>
              Domluvit nadrozměrnou dopravu:{" "}
              <span className="whitespace-nowrap">{COMPANY_PHONE}</span>
            </span>
          </a>
        </div>
      </section>
    </SiteShell>
  );
}
