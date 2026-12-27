# Nasazení DIPISTAV na Český hosting

Aktuální PHP odesílání s přílohami a automatickým potvrzením popisuje
[Pošta na PHP hostingu](php-mail-deployment.md). Níže zůstává původní přehled nasazení.

Ověřeno proti veřejné dokumentaci poskytovatele 12. 10. 2026.
Tento postup odděluje databázi a šablony, statický web a skutečné odesílání.
Konkrétní hostingový tarif ani nastavení domény nebyly z klientské sekce ověřeny.

Uživatel následně potvrdil **VPS / vlastní server**. Pro tuto variantu použít
[návod pro VPS](vps-deployment.md); níže zůstává společná diagnostika šablon
a přehled rozdílů proti běžnému webhostingu.

## 1. Nejdříve zprovoznit šablony v Supabase

Šablony a historie jsou v Supabase, nikoli v poštovní schránce. SMTP není
potřeba pro načtení, úpravy ani doplňování šablon. Pravděpodobná příčina chyby
je chybějící migrace, ale vzdálenou databázi se z této relace nepodařilo ověřit.

V Supabase Dashboard otevřít správný projekt a jeho SQL Editor. Spustit pouze
tento čtecí dotaz:

```sql
select
  to_regclass('public.entries') as objednavky,
  to_regclass('public.admin_users') as administratori,
  to_regclass('public.email_templates') as sablony,
  to_regclass('public.entry_messages') as historie;
```

`null` ve sloupci `sablony` nebo `historie` znamená chybějící tabulku.
Pro standardní nasazení migrací spustit na počítači v adresáři projektu:

```powershell
npm ci
npm run supabase:login
npm run supabase:link
npx supabase migration list --linked
npx supabase db push --dry-run
npm run supabase:db:push
```

Před skutečným push zkontrolovat dry-run: musí obsahovat očekávané migrace,
zejména `202610110001_admin_mail.sql`. Tento projekt také obsahuje základní
migraci `202610050001_order_system.sql`; tu potřebují nové prázdné projekty.
Pro produkční databázi mít k dispozici aktuální zálohu před migrací.

Pokud CLI nefunguje, je možné příslušnou migraci spustit přes SQL Editor:

1. Ověřit, že základní tabulky `entries` a `admin_users` už existují.
2. Pokud obě nové tabulky chybí, otevřít lokální soubor
   `supabase/migrations/202610110001_admin_mail.sql`.
3. Spustit celý jeho obsah jako jednu transakci: vložit `BEGIN;` před obsah
   souboru a `COMMIT;` za něj. Při chybě transakci vrátit přes `ROLLBACK;`,
   opravit konkrétní problém a teprve potom opakovat.
4. Zopakovat čtecí dotaz výše a v Table Editoru ověřit tři výchozí šablony.

Migrace není určená k opakovanému ručnímu spouštění nad existujícími tabulkami.
Pokud existuje jen část tabulek, nepřeskakovat chyby a tabulky nemažte;
nejdříve zjistit stav částečného nasazení.

Ruční SQL Editor nezapisuje stav Supabase CLI migrací. Před dalším CLI deployem
sjednotit historii až po ověření celého schématu:

```powershell
npx supabase migration repair 202610110001 --status applied
```

Tento příkaz použít pouze tehdy, když byla právě tato migrace skutečně celá
provedena ručně. Není náhradou jejího provedení.

Pokud tabulky existují, ale šablony nefungují:

- Přihlášený účet musí být vedený v `public.admin_users`. Práva se neřeší
  vypnutím RLS ani zpřístupněním tabulek veřejnosti.
- V administraci otevřít Šablony e-mailů → Obnovit šablony.
- Při psaní vybrat šablonu a stisknout **Použít**. Samotný výběr text
  nepřepíše, aby nezahodil rozepsanou odpověď.
- Při chybě otevřít v prohlížeči F12 → Network, najít požadavek
  `email_templates` a zkontrolovat stav a odpověď. U chyby ukládání zkontrolovat
  také POST/PATCH požadavek. Nikam nekopírovat Authorization header ani tokeny.
- Chyba změny souběžně upravované šablony se řeší obnovením a opakováním
  úpravy nad aktuální verzí.

## 2. Sestavit frontend na počítači

V `.env.local` před sestavením nastavit veřejné údaje správného projektu:

```dotenv
VITE_SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
VITE_SUPABASE_ANON_KEY=VEREJNY_PUBLISHABLE_NEBO_ANON_KLIC
VITE_ENABLE_MOCKS=false
```

Použít skutečný veřejný klíč ze svého Supabase projektu. Service-role klíč ani
heslo SMTP do tohoto souboru pro frontend nepatří. Hodnoty `VITE_*` se zapékají
do buildu; po jejich změně je nutné sestavit a nahrát frontend znovu.

```powershell
npm ci
npm run build
```

Výsledný statický web je v `dist/client`. Na webhosting nahrávat **obsah této
složky**, nikoli celý repozitář. `index.html` má ležet přímo v kořeni webu,
společně se složkami `assets`, `images`, `administrace`, `category` atd.

## 3. Běžný webhosting: nahrát statický web

Veřejná nabídka Českého hostingu uvádí PHP a Apache. Neověřuje tím podporu
dlouhodobě běžící Node.js služby. Tato varianta zprovozní web a správu šablon
v Supabase, ale současný Node.js mail server se pouhým nahráním přes FTP nespustí.

1. V klientské sekci najít SFTP přístup a adresář webové prezentace domény.
   Podle dokumentace se veřejné adresáře jmenují podle domény/subdomény,
   např. `dipistav.cz`; použít skutečnou cestu svého hostingu.
2. Před nahrazením webu stáhnout zálohu jeho současných veřejných souborů.
3. Přes SFTP nahrát obsah `dist/client` do veřejného adresáře. Nahrát nejdříve
   nové assety, až potom HTML. Při aktualizaci hned nemazat staré hashované
   assety, aby fungovaly i stránky otevřené z předchozího buildu.
4. Aktivovat HTTPS v klientské sekci pro `dipistav.cz` i `www.dipistav.cz`.
   Hlavní adresa webu je `https://dipistav.cz`.
5. Nahrát i skrytý soubor `.htaccess` z `dist/client` a soubor `404.html`.
   Ověřit, že `/administrace/` vrací 200, neznámá adresa vrací 404 a všechny
   adresy v `/sitemap.xml` vracejí 200 přímo.

Schránky, DNS a Supabase databáze se samotným nahráním statického webu
nemigrují. Veřejně nenahrávat `.env*`, `server`, `node_modules`, `.git` ani
databázové přístupové údaje.

## 4. Schránka a WebSMTP Českého hostingu

1. Založit nebo ověřit schránku `objednavka@dipistav.cz` v klientské sekci
   v části E-maily. Ověřit příjem a odpověď přes webmail.
2. Ve správě domény → **Webserver → WebSMTP** aktivovat WebSMTP a nastavit
   jeho samostatné heslo.
3. Podle dokumentace je konfigurace:

| Údaj                        | Hodnota                              |
| --------------------------- | ------------------------------------ |
| Server                      | `websmtp.cesky-hosting.cz`           |
| Port                        | `25`                                 |
| Uživatel                    | `dipistav.cz`                        |
| Heslo                       | Heslo nastavené při aktivaci WebSMTP |
| Zabezpečení pro naši službu | STARTTLS s ověřením certifikátu      |
| Od / Reply-To               | `objednavka@dipistav.cz`             |

WebSMTP je dokumentované pro PHP aplikace. Dostupnost ze svého VPS nebo jiné
služby je nutné potvrdit s poskytovatelem, včetně podpory ověřeného STARTTLS.
Pokud dostupné není, vyžádat jiný povolený transport; nevypínat TLS v naší službě.

Standardní `smtp.cesky-hosting.cz` je podle poskytovatele určen poštovním
klientům a není určen pro webové aplikace. Heslo schránky není automaticky
heslem WebSMTP.

Ověřit DKIM a stávající SPF přes nástroje klientské sekce. Pro poštu Českého
hostingu dokumentace uvádí `include:spf.cesky-hosting.cz`; nevytvářet druhý SPF
záznam a nepřepisovat bez kontroly další povolené odesílatele.

## 5. Jak nasadit skutečné odesílání

### Pokud máš VPS s Node.js

Současný server `server/admin-mail.mjs` tuto variantu podporuje.
Na VPS s Node.js 22+ umístit checkout mimo veřejný adresář webu, nainstalovat
balíčky a podle `server/.env.example` vytvořit neveřejný `server/.env`.

Po potvrzení přístupu k WebSMTP mohou SMTP hodnoty být:

```dotenv
SMTP_HOST=websmtp.cesky-hosting.cz
SMTP_PORT=25
SMTP_USER=dipistav.cz
SMTP_PASSWORD=SAMOSTATNE_HESLO_WEBSMTP
```

Doplnit také `SUPABASE_URL`, soukromý `SUPABASE_SERVICE_ROLE_KEY` a
`ADMIN_MAIL_ORIGIN` přesně podle hlavní HTTPS adresy administrace.

```sh
npm ci
npm run admin-mail:start
```

Pro produkci provozovat pod systemd a přesměrovat `/api/admin-mail/` na
`127.0.0.1:3101`. Kompletní systemd a nginx příklady jsou v
`docs/admin-mail-deployment.md`. WebSMTP heslo do frontendu nepatří.

### Pokud máš pouze běžný webhosting

**PHP endpoint pro odesílání v současném projektu není implementovaný.**
Po nasazení kroků 1–4 bude fungovat frontend a databázová správa šablon,
ale tlačítko pro skutečné odeslání zůstane nedostupné.

Pro tuto variantu je potřeba doplnit PHP backend, například s PHPMailer a
WebSMTP, zachovávající stejné endpointy `/api/admin-mail/status` a
`/api/admin-mail/send`, serverové ověření Supabase identity, allowlist
administrátorů, databázovou rezervaci, limity i historii. Samotný jednoduchý
PHP formulář bez těchto kontrol není ekvivalent připravené služby.

## 6. Závěrečné ověření

1. Otevřít přímo `/administrace` a přihlásit se skutečným administrátorským
   účtem. Vývojový náhled se v produkci nemá nabízet.
2. Otevřít Šablony e-mailů, upravit jednu šablonu, uložit a obnovit stránku.
   Změna musí zůstat uložená.
3. Vybrat zákazníka, vybrat šablonu a stisknout Použít. Zkontrolovat jeho
   číslo záznamu, položky a podpis.
4. Teprve po nasazení mail backendu odeslat schválený test na kontrolovanou
   adresu a ověřit příjem, diakritiku a odpověď do firemní schránky.
5. Zkontrolovat historii, autora a čas. Stav „Předáno poštovnímu serveru“
   není potvrzením doručení příjemci.

## Zdroje

- [Parametry a runtime běžného webhostingu](https://www.cesky-hosting.cz/webhosting/parametry-webhostingu/)
- [Adresáře a nahrávání webu](https://www.cesky-hosting.cz/napoveda/webserver-ftp-subdomeny/prace-se-soubory-a-adresari-na-serveru/)
- [WebSMTP a odesílání z aplikací](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/#websmtp)
- [Omezení SMTP pro poštovní klienty](https://www.cesky-hosting.cz/napoveda/e-maily/nastaveni-postovniho-klienta/)
