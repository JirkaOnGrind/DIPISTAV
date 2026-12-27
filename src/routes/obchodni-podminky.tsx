import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteShell } from "@/components/site-shell";

import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/obchodni-podminky")({
  head: () =>
    pageSeo(
      "/obchodni-podminky",
      "Obchodní podmínky | DIPISTAV",
      "Obchodní podmínky pro objednávky, platbu, dodání, odstoupení od smlouvy a reklamace.",
    ),
  component: TermsPage,
});

function TermsPage() {
  return (
    <SiteShell>
      <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          Všeobecné obchodní podmínky
        </h1>
        <p className="mt-3 text-muted-foreground">
          internetového obchodu https://palivadipi.com/index.html podle § 1751 zákona č. 89/2012
          Sb., občanského zákoníku
        </p>

        {sections.map(({ heading, paragraphs }) => (
          <section key={heading} className="mt-8 space-y-3">
            <h2 className="text-xl font-black">{heading}</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </article>
    </SiteShell>
  );
}

const sections = [
  {
    heading: "I. Úvodní ustanovení",
    paragraphs: [
      "Tyto všeobecné obchodní podmínky (dále jen „obchodní podmínky“) vydává Michal Diepold, IČO: 21348146, se sídlem Všesulov 4, 270 34 Všesulov (dále jen „prodávající“). Upravují vzájemná práva a povinnosti prodávajícího a kupujícího z kupních smluv uzavíraných prostřednictvím internetového obchodu na adrese https://palivadipi.com/index.html (dále jen „e-shop“). Obchodní podmínky jsou součástí každé kupní smlouvy uzavřené prostřednictvím e-shopu.",
      "DIČ prodávajícího: CZ0603095504",
      "Kontaktní údaje prodávajícího: e-mail palivadipi.gmail.com, telefon 736 697 476.",
      "E-shop je určen spotřebitelům i podnikatelům. Spotřebitelem je každý člověk, který mimo rámec své podnikatelské činnosti nebo mimo rámec samostatného výkonu svého povolání uzavírá smlouvu s podnikatelem nebo s ním jinak jedná (§ 419 občanského zákoníku). Ustanovení, která se týkají kupujícího, který je spotřebitelem, se použijí jen na spotřebitele. Ustanovení, která se týkají kupujícího-podnikatele, se použijí jen na kupujícího, který smlouvu uzavírá v rámci své podnikatelské činnosti nebo samostatného výkonu svého povolání. Na kupujícího-podnikatele se nepoužijí ustanovení čl. V o odstoupení od smlouvy ani ustanovení čl. VI o právech z vadného plnění a vyřizování reklamací; výjimkou jsou jen odstavce, které se výslovně týkají kupujícího-podnikatele, a odstavec o záruce za jakost (§ 2158 odst. 1 občanského zákoníku). Ostatní ustanovení platí pro všechny kupující.",
      "Ujednání v kupní smlouvě, která se odchylují od obchodních podmínek, mají před zněním obchodních podmínek přednost (§ 1751 odst. 1 občanského zákoníku). Kupní smlouvu lze uzavřít v českém jazyce.",
    ],
  },
  {
    heading: "II. Uzavření kupní smlouvy",
    paragraphs: [
      "Kupující vybere zboží a vloží je do nákupního košíku, zvolí způsob dopravy a platby a vyplní kontaktní a doručovací údaje. Před odesláním objednávky se kupujícímu zobrazí rekapitulace objednávky s hlavními vlastnostmi zboží a celkovou cenou včetně nákladů na dodání (§ 1826a odst. 1 občanského zákoníku). Kupující může vložené údaje zkontrolovat a opravit, případně se vrátit do košíku a objednávku změnit (§ 1826 odst. 1 písm. c) a d) a odst. 2 občanského zákoníku).",
      "Prodávající kupujícímu neprodleně potvrdí obdržení objednávky e-mailem na adresu uvedenou v objednávce (§ 1827 odst. 1 občanského zákoníku).",
      "Objednávku kupující odešle tlačítkem s nápisem „Objednávka zavazující k platbě“ (§ 1826a odst. 2 občanského zákoníku).",
      "Odeslaná objednávka je návrhem kupujícího na uzavření kupní smlouvy. Kupní smlouva je uzavřena okamžikem, kdy prodávající kupujícímu e-mailem oznámí, že objednávku přijímá. Automatické potvrzení o obdržení objednávky přijetím objednávky není.",
      "Prodávající zašle kupujícímu potvrzení o uzavřené smlouvě v textové podobě, a to v přiměřené době po jejím uzavření, nejpozději při dodání zboží; spolu s ním zašle i znění těchto obchodních podmínek, například jako přílohu e-mailu ve formátu PDF (§ 1824a odst. 1 a § 1827 odst. 2 občanského zákoníku).",
      "Prodávající uzavřenou smlouvu neukládá. Kupující si ji uchová v podobě, v jaké ji obdrží e-mailem.",
      "Náklady vzniklé kupujícímu při použití prostředků komunikace na dálku (internetové připojení, telefonní hovory) nese kupující sám. Prodávající pro komunikaci s kupujícím nepoužívá telefonní čísla, jejichž využití by znamenalo vyšší než běžnou cenu hovoru (§ 3a zákona č. 634/1992 Sb., o ochraně spotřebitele).",
    ],
  },
  {
    heading: "III. Cena, doprava a platba",
    paragraphs: [
      "Ceny zboží jsou v e-shopu uvedeny včetně daně z přidané hodnoty a všech poplatků. Celková cena objednávky včetně nákladů na dodání se kupujícímu zobrazí v rekapitulaci před odesláním objednávky.",
      "Způsoby dopravy a náklady na dodání: Doprava do 20 km zdarma od 20 km 35 Kč za kilometr",
      "Způsoby platby: Hotově nebo převodem",
      "Za zvolený způsob platby nepožaduje prodávající po kupujícím, který je spotřebitelem, poplatek převyšující přímé náklady, které mu s tímto způsobem placení vznikají (§ 3 odst. 2 zákona o ochraně spotřebitele). Za dodatečnou placenou službu (například pojištění zásilky) zaplatí kupující jen tehdy, pokud ji před uzavřením smlouvy výslovně zvolil; prodávající ji v objednávce předem nezaškrtává (§ 1817 občanského zákoníku).",
    ],
  },
  {
    heading: "IV. Dodání zboží, vlastnické právo a nebezpečí škody",
    paragraphs: [
      "Není-li čas dodání ujednán, odevzdá prodávající zboží kupujícímu, který je spotřebitelem, bez zbytečného odkladu po uzavření smlouvy, nejpozději však do 30 dnů (§ 2159 odst. 1 občanského zákoníku). Má-li prodávající zboží odeslat, je zboží kupujícímu odevzdáno okamžikem, kdy je jemu nebo jím určené osobě předá dopravce; určil-li dopravce kupující, aniž mu jej prodávající nabídl, je zboží odevzdáno předáním tomuto dopravci (§ 2159 odst. 2). Kupující, který je spotřebitelem, nabývá vlastnické právo ke zboží jeho převzetím (§ 2160 odst. 1).",
      "Není-li čas dodání ujednán, odevzdá prodávající zboží kupujícímu-podnikateli bez zbytečného odkladu po uzavření smlouvy, nejpozději do 30 dnů. Kupující-podnikatel nabývá vlastnické právo ke zboží jeho převzetím, nejdříve však úplným zaplacením kupní ceny.",
      "Nebezpečí škody na zboží přechází na kupujícího převzetím zboží. Kupující při převzetí zkontroluje neporušenost obalu zásilky a zjevné poškození zásilky by měl zapsat u dopravce. Nezapsání poškození nijak neomezuje práva kupujícího z vadného plnění.",
    ],
  },
  {
    heading: "V. Odstoupení od smlouvy",
    paragraphs: [
      "Kupující, který je spotřebitelem, má právo odstoupit od kupní smlouvy bez udání důvodu ve lhůtě 14 dnů. Lhůta běží ode dne, kdy kupující nebo jím určená třetí osoba odlišná od dopravce převezme zboží; objedná-li kupující v jedné objednávce více kusů zboží dodávaných samostatně nebo zboží sestávající z několika položek či částí, běží lhůta od převzetí posledního kusu, položky nebo části dodávky (§ 1829 odst. 1 a 2 občanského zákoníku).",
      "Odstoupení lze učinit jakýmkoli jednoznačným prohlášením vůči prodávajícímu, například e-mailem na adresu palivadipi.gmail.com nebo dopisem na adresu Všesulov 4, 270 34 Všesulov. Kupující může použít vzorový formulář pro odstoupení od smlouvy, který je přílohou těchto obchodních podmínek (§ 1830 odst. 1). Umožní-li prodávající odstoupit vyplněním formuláře na svých internetových stránkách, potvrdí kupujícímu bez zbytečného odkladu v textové podobě jeho přijetí (§ 1830 odst. 2). Lhůta je zachována, pokud kupující v jejím průběhu odešle oznámení, že od smlouvy odstupuje; s odstoupením není spojen žádný postih (§ 1818).",
      "Kupující zašle nebo předá zboží prodávajícímu bez zbytečného odkladu, nejpozději do 14 dnů od odstoupení, na adresu Všesulov 4, 270 34 Všesulov. Lhůta je zachována, odešle-li kupující zboží před jejím uplynutím (§ 1831 odst. 1).",
      "Náklady spojené s vrácením zboží nese prodávající.",
      "Prodávající vrátí kupujícímu bez zbytečného odkladu, nejpozději do 14 dnů od odstoupení, všechny peněžní prostředky včetně nákladů na dodání, které od něho na základě smlouvy přijal, a to stejným způsobem; jiným způsobem jen tehdy, pokud s tím kupující souhlasí a nevzniknou mu tím další náklady (§ 1832 odst. 1). Zvolil-li kupující jiný než nejlevnější nabízený způsob dodání, vrátí mu prodávající náklady na dodání ve výši odpovídající nejlevnějšímu nabízenému způsobu (§ 1832 odst. 2). Prodávající není povinen vrátit peněžní prostředky dříve, než obdrží zboží, nebo než mu kupující prokáže, že zboží odeslal zpět, podle toho, co nastane dříve (§ 1832 odst. 4).",
      "Kupující odpovídá prodávajícímu jen za snížení hodnoty zboží, které vzniklo v důsledku nakládání se zbožím jinak, než je nutné k seznámení s jeho povahou, vlastnostmi a funkčností (§ 1833). Odstoupením zanikají i závazky z vedlejších smluv souvisejících s kupní smlouvou, a to bez nákladů pro kupujícího s výjimkou úhrad podle § 1832 odst. 2 a § 1833 (§ 1836a).",
      "Kupující nemůže odstoupit od smlouvy o dodávce zboží vyrobeného podle jeho požadavků nebo přizpůsobeného jeho osobním potřebám (§ 1837 písm. d) občanského zákoníku). Takové zboží je v e-shopu výslovně označeno.",
      "Kupující-podnikatel nemá právo odstoupit od smlouvy bez udání důvodu ve lhůtě 14 dnů; toto právo náleží jen spotřebiteli (§ 1829 občanského zákoníku). Vrácení zboží bez udání důvodu může prodávající kupujícímu-podnikateli umožnit po individuální dohodě.",
    ],
  },
  {
    heading: "VI. Práva z vadného plnění (reklamační řád)",
    paragraphs: [
      "Následující ustanovení tohoto článku až po odstavec o kupujícím-podnikateli, včetně ustanovení o použitém zboží a digitálním obsahu, se použijí jen na kupujícího, který je spotřebitelem.",
      "Prodávající odpovídá kupujícímu, který je spotřebitelem, že zboží při převzetí nemá vady, zejména že odpovídá ujednanému popisu, druhu a množství, jakož i jakosti, funkčnosti a jiným ujednaným vlastnostem, je vhodné k účelu, k němuž se zboží tohoto druhu obvykle používá, a je dodáno s ujednaným příslušenstvím a pokyny k použití (§ 2161 odst. 1 a 2 občanského zákoníku).",
      "Kupující může vytknout vadu, která se na zboží projeví v době dvou let od převzetí (§ 2165 odst. 1). Projeví-li se vada v průběhu jednoho roku od převzetí, má se za to, že zboží bylo vadné již při převzetí, ledaže to povaha zboží nebo vady vylučuje (§ 2161 odst. 5). Vytkl-li kupující vadu oprávněně, neběží dvouletá doba pro vytknutí vady ani roční doba, v níž se má za to, že vada existovala již při převzetí, a to po dobu, po kterou kupující nemůže zboží užívat (§ 2165 odst. 4 a § 2161 odst. 5). Vadou není opotřebení zboží způsobené jeho obvyklým užíváním; právo z vadného plnění kupujícímu nenáleží, pokud vadu sám způsobil (§ 2167).",
      "Má-li zboží vadu, může kupující požadovat její odstranění, a to podle své volby dodáním nového zboží bez vady nebo opravou, ledaže je zvolený způsob nemožný nebo ve srovnání s druhým nepřiměřeně nákladný (§ 2169 odst. 1). Prodávající může odmítnout vadu odstranit, je-li to nemožné nebo nepřiměřeně nákladné (§ 2169 odst. 2). Kupující může požadovat přiměřenou slevu nebo odstoupit od smlouvy, pokud prodávající vadu odmítl odstranit nebo ji neodstranil v přiměřené době a bez značných obtíží pro kupujícího, vada se projeví opakovaně, vada je podstatným porušením smlouvy, nebo je zjevné, že vada nebude odstraněna v přiměřené době nebo bez značných obtíží pro kupujícího (§ 2171 odst. 1). Pro nevýznamnou vadu kupující od smlouvy odstoupit nemůže (§ 2171 odst. 3).",
      "Vadu kupující vytkne prodávajícímu e-mailem na adresu palivadipi.gmail.com nebo zasláním či předáním zboží na adresu Všesulov 4, 270 34 Všesulov. Prodávající přijme reklamaci také v kterékoli své provozovně, v níž je to s ohledem na sortiment možné, případně ve svém sídle (§ 19 odst. 1 zákona o ochraně spotřebitele). K odstranění vady převezme prodávající zboží na vlastní náklady (§ 2170 odst. 2 občanského zákoníku).",
      "Při uplatnění reklamace vydá prodávající kupujícímu písemné potvrzení, ve kterém uvede datum uplatnění reklamace, její obsah, požadovaný způsob vyřízení a kontaktní údaje kupujícího (§ 19 odst. 2 zákona o ochraně spotřebitele). Reklamaci včetně odstranění vady prodávající vyřídí a kupujícího o tom informuje nejpozději do 30 dnů ode dne jejího uplatnění, nedohodne-li se s ním na delší lhůtě; po marném uplynutí této lhůty může kupující od smlouvy odstoupit nebo požadovat přiměřenou slevu (§ 19 odst. 3 a 4). O datu a způsobu vyřízení reklamace vydá prodávající kupujícímu potvrzení, včetně potvrzení o provedení opravy a době jejího trvání, případně písemné odůvodnění zamítnutí reklamace (§ 19 odst. 5).",
      "Dokud prodávající nesplní své povinnosti z vadného plnění, nemusí kupující platit dosud neuhrazenou kupní cenu nebo její část (§ 2173 občanského zákoníku).",
      "Práva kupujícího-podnikatele z vadného plnění se řídí obecnou úpravou kupní smlouvy v občanském zákoníku. Zvláštní ustanovení o prodeji zboží spotřebiteli (§ 2158 a násl. občanského zákoníku) ani ustanovení zákona o ochraně spotřebitele o vyřizování reklamací se na kupujícího-podnikatele nepoužijí. Kupující-podnikatel zboží prohlédne co nejdříve po jeho převzetí a zjištěné vady oznámí prodávajícímu bez zbytečného odkladu na adresu palivadipi.gmail.com.",
    ],
  },
  {
    heading: "VII. Ochrana osobních údajů",
    paragraphs: [
      <>
        Prodávající zpracovává osobní údaje kupujících v souladu s právními předpisy. Další
        informace jsou uvedeny na stránce{" "}
        <Link
          to="/ochrana-osobnich-udaju/"
          className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
        >
          Ochrana osobních údajů
        </Link>
        .
      </>,
    ],
  },
  {
    heading: "VIII. Stížnosti a mimosoudní řešení sporů",
    paragraphs: [
      "Stížnosti a dotazy kupujících vyřizuje prodávající na adrese elektronické pošty palivadipi.gmail.com.",
      "Kupující, který je spotřebitelem, má právo na mimosoudní řešení sporu z kupní smlouvy, který se nepodařilo s prodávajícím urovnat přímo (§ 20d zákona o ochraně spotřebitele).",
      <>
        Věcně příslušným subjektem mimosoudního řešení spotřebitelských sporů je Česká obchodní
        inspekce. Informace o postupu a formulář pro podání návrhu jsou dostupné na{" "}
        <a
          href="https://coi.gov.cz/informace-o-adr/"
          className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
        >
          webu České obchodní inspekce
        </a>
        .
      </>,
    ],
  },
  {
    heading: "IX. Závěrečná ustanovení",
    paragraphs: [
      "Právní vztahy mezi prodávajícím a kupujícím se řídí právním řádem České republiky, zejména zákonem č. 89/2012 Sb., občanským zákoníkem, a je-li kupujícím spotřebitel, též zákonem č. 634/1992 Sb., o ochraně spotřebitele.",
      "Na kupní smlouvu se použije znění obchodních podmínek účinné v okamžiku odeslání objednávky. Pozdější změny obchodních podmínek se na již uzavřené kupní smlouvy nevztahují.",
      "Přílohou obchodních podmínek je vzorový formulář pro odstoupení od smlouvy.",
      "Tyto obchodní podmínky nabývají účinnosti dne 11. 12. 2026.",
      "Michal Diepold, prodávající",
    ],
  },
  {
    heading: "Příloha - Vzorový formulář pro odstoupení od smlouvy",
    paragraphs: [
      "(vyplňte tento formulář a odešlete jej zpět pouze v případě, že chcete odstoupit od smlouvy)",
      "Adresát: Michal Diepold, adresa pro vrácení zboží: Všesulov 4, 270 34 Všesulov, e-mail: palivadipi.gmail.com",
      "Oznamuji/oznamujeme (*), že tímto odstupuji/odstupujeme (*) od smlouvy o nákupu tohoto zboží (*):",
      "........................................",
      "Datum objednání (*)/datum obdržení (*): ........................................",
      "Číslo objednávky: ........................................",
      "Jméno a příjmení spotřebitele/spotřebitelů: ........................................",
      "Adresa spotřebitele/spotřebitelů: ........................................",
      "Podpis spotřebitele/spotřebitelů (pouze pokud je tento formulář zasílán v listinné podobě): ........................................",
      "Datum: ........................................",
      "(*) Nehodící se škrtněte nebo údaje doplňte.",
    ],
  },
];
