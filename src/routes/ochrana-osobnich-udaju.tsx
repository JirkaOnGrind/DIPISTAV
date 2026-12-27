import { createFileRoute } from "@tanstack/react-router";
import { CookieSettingsButton } from "@/components/cookie-consent";
import { SiteShell } from "@/components/site-shell";
import { COMPANY_EMAIL, COMPANY_EMAIL_HREF } from "@/lib/site";

import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/ochrana-osobnich-udaju")({
  head: () =>
    pageSeo(
      "/ochrana-osobnich-udaju",
      "Ochrana osobních údajů | DIPISTAV",
      "Jak DIPISTAV zpracovává osobní údaje při objednávce, poptávce a odběru newsletteru a jaká máte práva.",
    ),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <SiteShell>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-8 leading-relaxed sm:px-6 sm:py-12">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Ochrana osobních údajů</h1>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Kdo vaše údaje zpracovává</h2>
          <p>
            Správcem je Michal Diepold (DIPISTAV), IČO 21348146, Všesulov 4, 270 34 Všesulov. S
            dotazy a žádostmi ohledně osobních údajů nám napište na{" "}
            <a href={COMPANY_EMAIL_HREF} className="underline underline-offset-2">
              {COMPANY_EMAIL}
            </a>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Objednávky, doprava a poptávky</h2>
          <p>
            Pro vyřízení objednávky nebo poptávky zpracováváme jméno, e-mail, telefon, údaje o zboží
            nebo požadované službě a zvolený způsob převzetí. U objednávky evidujeme i způsob
            platby. Při doručení zpracováváme adresu a údaje potřebné pro výpočet ceny dopravy. Při
            nákupu na firmu zpracováváme také fakturační údaje. Kontaktní formulář nám předává
            jméno, e-mail, případně telefon a text zprávy.
          </p>
          <p>
            Údaje zpracováváme pro plnění smlouvy a kroky před jejím uzavřením na vaši žádost (čl. 6
            odst. 1 písm. b GDPR). Na obecné dotazy odpovídáme na základě oprávněného zájmu na
            vyřízení komunikace (písm. f). Povinné účetní a daňové záznamy vedeme podle zákona
            (písm. c). Potřebné podklady můžeme uchovat i pro ochranu právních nároků (písm. f). Bez
            povinných údajů nemůžeme objednávku přijmout, spočítat zvolenou dopravu nebo odpovědět
            na zprávu.
          </p>
          <p>
            Údaje o objednávce držíme po dobu potřebnou k jejímu vyřízení a dále v potřebném rozsahu
            po dobu zákonné archivace, vyřizování reklamace nebo ochrany právních nároků. Neuzavřené
            poptávky a běžné dotazy kontrolujeme k výmazu po 12 měsících od poslední komunikace.
            Pokud je jednotlivý případ stále otevřený nebo údaje musíme uchovat z jiného
            doložitelného důvodu, použijeme dobu odpovídající tomuto důvodu.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Odběr newsletteru</h2>
          <p>
            Pokud v objednávce dobrovolně zaškrtnete souhlas, evidujeme váš e-mail, čas a znění
            souhlasu pro zasílání novinek a nabídek DIPISTAV (čl. 6 odst. 1 písm. a GDPR). Objednat
            můžete i bez odběru. E-mail pro rozesílku používáme, dokud souhlas trvá a newsletter
            provozujeme.
          </p>
          <p>
            Souhlas můžete kdykoli zdarma odvolat způsobem uvedeným v každém newsletteru nebo nám
            napsat na{" "}
            <a href={COMPANY_EMAIL_HREF} className="underline underline-offset-2">
              {COMPANY_EMAIL}
            </a>
            . Po odhlášení rozesílku zastavíme. Záznam o souhlasu a odhlášení můžeme v nezbytném
            rozsahu uchovat pro doložení souhlasu, respektování odhlášení a případnou obhajobu
            právních nároků (čl. 6 odst. 1 písm. f GDPR).
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Komu údaje zpřístupňujeme</h2>
          <p>
            Databázi objednávek a poptávek provozujeme přes Supabase. Poskytovatel webhostingu a
            e-mailu zajišťuje běh webu a doručování zpráv. Zadanou adresu předáváme službě Mapy.com
            při ověření adresy a výpočtu trasy už v průběhu objednávky. Při nákupu na firmu
            ověřujeme IČO v registru ARES. Potřebné údaje můžeme zpřístupnit také osobám
            zajišťujícím dodání, účetnictví nebo správu systému a orgánům veřejné moci, pokud to
            stanoví zákon.
          </p>
          <p>
            U poskytovatelů s přístupem ze zemí mimo Evropský hospodářský prostor lze o informaci o
            konkrétním předání a použitých zárukách požádat na našem kontaktním e-mailu.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Cookies a měření webu</h2>
          <p>
            Pro košík, rozpracovanou konfiguraci a zapamatování volby cookies používáme úložiště
            prohlížeče. Volbu cookies uchováváme 180 dní. Košík se uchovává do vyprázdnění nebo
            smazání uložených dat.
          </p>
          <p>
            Pokud jsou služby zapnuté, Google Analytics 4 používáme k měření návštěvnosti a Google
            Ads k měření a přizpůsobení reklamy. Každou službu načítáme až po souhlasu s příslušnou
            kategorií v cookie liště. Při měření mohou být zpracovány identifikátory prohlížeče či
            zařízení, údaje o návštěvě a interakcích s webem a reklamou. Volbu lze kdykoliv změnit
            pomocí tlačítka Nastavení cookies.
          </p>
          <div>
            <CookieSettingsButton />
          </div>
          <a
            href="https://business.safety.google/privacy/"
            className="inline-block underline underline-offset-2"
          >
            Jak Google používá údaje ze služeb partnerů
          </a>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Vaše práva</h2>
          <p>
            Můžete požádat o přístup k údajům, jejich opravu, výmaz nebo omezení zpracování. V
            případech stanovených GDPR máte také právo na přenositelnost a právo vznést námitku
            proti zpracování na základě oprávněného zájmu. Souhlas můžete kdykoliv odvolat. Odvolání
            nemění zákonnost zpracování před odvoláním. Můžete také podat stížnost u{" "}
            <a href="https://uoou.gov.cz/" className="underline underline-offset-2">
              Úřadu pro ochranu osobních údajů
            </a>
            .
          </p>
        </section>
      </article>
    </SiteShell>
  );
}
