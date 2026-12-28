import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteShell } from "@/components/site-shell";
import { pageSeo } from "@/lib/seo";
import { COMPANY_EMAIL, COMPANY_EMAIL_HREF, COMPANY_PHONE, COMPANY_PHONE_HREF } from "@/lib/site";

export const Route = createFileRoute("/obchodni-podminky")({
  head: () =>
    pageSeo(
      "/obchodni-podminky",
      "Obchodní podmínky | DIPISTAV",
      "Obchodní podmínky DIPISTAV pro stavební řezivo a pergoly: objednávka, platba bez zálohy, doprava, osobní odběr, odstoupení od smlouvy a reklamace.",
    ),
  component: TermsPage,
});

function TermsPage() {
  return (
    <SiteShell>
      <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Obchodní podmínky</h1>
        <p className="mt-3 text-muted-foreground">
          Tyto obchodní podmínky upravují nákup na webu{" "}
          <a
            href="https://dipistav.cz/"
            className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
          >
            https://dipistav.cz
          </a>{" "}
          podle § 1751 odst. 1 zákona č. 89/2012 Sb., občanského zákoníku. Účinné od 27. 12. 2026.
        </p>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">1. Úvodní ustanovení a identifikace prodávajícího</h2>
          <p className="leading-relaxed">
            Tyto obchodní podmínky (dále jen „obchodní podmínky“) upravují v souladu s § 1751 odst.
            1 zákona č. 89/2012 Sb., občanský zákoník (dále jen „občanský zákoník“), vzájemná práva
            a povinnosti smluvních stran vzniklé v souvislosti nebo na základě kupní smlouvy či
            smlouvy o dílo uzavírané prostřednictvím webového rozhraní https://dipistav.cz mezi
            prodávajícím a kupujícím.
          </p>
          <p className="leading-relaxed">Prodávající:</p>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            <li>
              <strong>Michal Diepold</strong> (provozovatel pily a značky <strong>DIPISTAV</strong>
              ), OSVČ, plátce DPH
            </li>
            <li>Sídlo a provozovna: Všesulov č.p. 4, 270 34 Všesulov, okres Rakovník</li>
            <li>IČO: 21348146</li>
            <li>DIČ: CZ0603095504</li>
            <li>Zapsán v živnostenském rejstříku</li>
            <li>
              E-mail:{" "}
              <a
                href={COMPANY_EMAIL_HREF}
                className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
              >
                {COMPANY_EMAIL}
              </a>
            </li>
            <li>
              Telefon:{" "}
              <a
                href={COMPANY_PHONE_HREF}
                className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
              >
                +420 {COMPANY_PHONE}
              </a>
            </li>
            <li>
              Otevírací doba provozovny: Po–Pá 7:00–16:00 (jiný čas po předchozí telefonické
              domluvě)
            </li>
          </ul>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">2. Nabídka zboží, poptávky a uzavření smlouvy</h2>
          <p className="leading-relaxed">Web dipistav.cz nabízí:</p>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            <li>standardní stavební řezivo (trámy, fošny, prkna, latě),</li>
            <li>řezivo na míru dle individuálních rozměrů zadaných v kalkulačce,</li>
            <li>dřevěné pergoly (stavebnice bez montáže, případně dle individuální dohody).</li>
          </ul>
          <p className="leading-relaxed">
            Veškerá prezentace zboží a orientační výpočty v konfigurátorech (včetně 3D konfigurátoru
            pergol a kalkulačky řeziva na míru) mají informativní charakter a nejsou závazným
            návrhem na uzavření smlouvy dle § 1732 odst. 2 občanského zákoníku.
          </p>
          <p className="leading-relaxed">
            Odesláním objednávky nebo poptávky kupující vyjadřuje zájem o nákup vybraného zboží.
            Kupní smlouva vzniká až okamžikem, kdy prodávající objednávku nebo konkrétní cenovou
            nabídku závazně potvrdí e-mailem nebo telefonicky (u zakázek na míru a pergol vždy po
            odsouhlasení přesné specifikace, ceny a termínu dodání).
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">3. Ceny a platební podmínky</h2>
          <p className="leading-relaxed">
            Ceny uvedené na webu jsou uvedeny včetně DPH (prodávající je plátcem DPH), pokud není
            výslovně uvedeno jinak.
          </p>
          <p className="leading-relaxed">
            Ceny nezahrnují dopravu ani vykládku, není-li u konkrétní nabídky výslovně uvedeno
            jinak.
          </p>
          <p className="leading-relaxed">Způsoby platby:</p>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            <li>v hotovosti při osobním odběru nebo při převzetí zboží od dopravce,</li>
            <li>bezhotovostně bankovním převodem na základě vystavené faktury.</li>
          </ul>
          <p className="leading-relaxed">
            Prodávající nevybírá zálohy předem — platba probíhá při převzetí zboží v hotovosti nebo
            bezhotovostně bankovním převodem na základě vystavené faktury.
          </p>
          <p className="leading-relaxed">
            Daňový doklad (faktura) je kupujícímu zasílán elektronicky na jeho e-mail nebo předán
            při odběru.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">4. Dodání zboží, doprava a osobní odběr</h2>
          <p className="leading-relaxed">
            <strong>Osobní odběr (0 Kč):</strong> Provozovna Všesulov 4, 270 34 Všesulov v otevírací
            době Po–Pá 7:00–16:00. Nakládka vysokozdvižným vozíkem (VZV) je zdarma.
          </p>
          <p className="leading-relaxed">
            <strong>Doprava prodávajícím</strong> (auto s hydraulickou rukou):
          </p>
          <ul className="list-disc space-y-1 pl-5 leading-relaxed">
            <li>Cena dopravy činí 35 Kč/km.</li>
            <li>Nadměrné délky (nad 8 m) se řeší individuálně po telefonické domluvě.</li>
          </ul>
          <p className="leading-relaxed">
            Kupující je povinen zajistit sjízdnou příjezdovou komunikaci a bezpečný prostor pro
            vykládku vozidlem s hydraulickou rukou (zpevněný povrch, bez překážek v dosahu ramene a
            bez nadzemního elektrického vedení).
          </p>
          <p className="leading-relaxed">
            Orientační dodací lhůta činí cca 15 dní (přesný termín dodání či odběru vždy potvrzujeme
            po přijetí objednávky dle aktuálního vytížení pily).
          </p>
          <p className="leading-relaxed">
            Při převzetí je kupující povinen zkontrolovat množství, rozměry a stav zboží. Zjevné
            vady nebo rozdíly v množství je nutné uplatnit ihned při převzetí.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">5. Vlastnosti přírodního dřeva</h2>
          <p className="leading-relaxed">
            Dřevo je přírodní materiál. Přirozené vlastnosti dřeva (suky, drobné výsušné trhliny,
            barevné odchylky, mírná rozměrová tolerance v rámci běžných pilařských norem nebo změna
            vlhkosti při sesychání) nejsou vadou zboží, pokud nebrání jeho běžnému stavebnímu užití.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">6. Odstoupení od smlouvy (spotřebitelé)</h2>
          <p className="leading-relaxed">
            Je-li kupující spotřebitelem, má právo odstoupit od kupní smlouvy uzavřené na dálku do
            14 dnů od převzetí zboží bez udání důvodu (dle § 1829 občanského zákoníku). Odstoupení
            lze zaslat na{" "}
            <a
              href={COMPANY_EMAIL_HREF}
              className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
            >
              {COMPANY_EMAIL}
            </a>
            .
          </p>
          <p className="leading-relaxed">
            <strong>Výjimka pro zboží na míru:</strong> V souladu s § 1837 písm. d) občanského
            zákoníku nelze odstoupit od smlouvy o dodávce zboží vyrobeného podle požadavků
            spotřebitele nebo přizpůsobeného jeho osobním potřebám — to se týká zejména řeziva
            nařezaného na individuální rozměry, pergol vyrobených dle konfigurace a dřeva s
            individuálním nátěrem či úpravou.
          </p>
          <p className="leading-relaxed">
            Při odstoupení od smlouvy u standardního zboží nese přímé náklady spojené s vrácením
            zboží kupující (vzhledem k povaze a hmotnosti stavebního řeziva nelze zboží vrátit
            běžnou poštovní cestou).
          </p>
          <p className="leading-relaxed">
            Peněžní prostředky vrátí prodávající do 14 dnů od odstoupení, nejdříve však po vrácení
            zboží v nepoškozeném stavu.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">7. Práva z vadného plnění a reklamace</h2>
          <p className="leading-relaxed">
            Práva z vadného plnění se řídí příslušnými ustanoveními občanského zákoníku (§ 2099 a
            násl., u spotřebitelů § 2161 a násl.).
          </p>
          <p className="leading-relaxed">
            Reklamaci lze uplatnit e-mailem na {COMPANY_EMAIL} nebo telefonicky na +420{" "}
            {COMPANY_PHONE} s popisem vady, fotografií a číslem objednávky / faktury.
          </p>
          <p className="leading-relaxed">
            U spotřebitelů vyřídí prodávající reklamaci bez zbytečného odkladu, nejpozději do 30 dnů
            od jejího uplatnění, nedohodnou-li se strany na lhůtě delší.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">8. Mimosoudní řešení sporů (ADR)</h2>
          <p className="leading-relaxed">
            K mimosoudnímu řešení spotřebitelských sporů z kupní smlouvy je příslušná Česká obchodní
            inspekce (ČOI), se sídlem Gorazdova 1969/24, 120 00 Praha 2, IČO: 00020869, internetová
            adresa:{" "}
            <a
              href="https://adr.coi.cz"
              className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
            >
              https://adr.coi.cz
            </a>
            .
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">9. Ochrana osobních údajů</h2>
          <p className="leading-relaxed">
            Zpracování osobních údajů kupujících se řídí samostatným dokumentem{" "}
            <Link
              to="/ochrana-osobnich-udaju/"
              className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
            >
              Ochrana osobních údajů
            </Link>
            .
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">10. Závěrečná ustanovení</h2>
          <p className="leading-relaxed">
            Tyto obchodní podmínky nabývají účinnosti dnem 27. 12. 2026. Prodávající si vyhrazuje
            právo obchodní podmínky přiměřeně měnit; na již uzavřené smlouvy se vždy použije znění
            účinné v den jejich uzavření.
          </p>
          <p className="leading-relaxed">Michal Diepold, prodávající</p>
        </section>
      </article>
    </SiteShell>
  );
}
