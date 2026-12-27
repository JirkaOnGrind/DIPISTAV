# Doručená pošta v administraci

Samostatná záložka **E-maily** čte INBOX schránky `info@dipistav.cz` a umožňuje
odpovídat na kontaktní formuláře i přímo doručené zprávy. Objednávky, poptávky,
jejich stavy, šablony a stávající komunikace zůstávají beze změny.

## Postup zapojení

1. Pro potvrzené **PHP 8.4** se používá knihovna [Webklex/php-imap](https://github.com/Webklex/php-imap),
   která nepotřebuje `ext-imap`. Závislosti instalovat v adresáři `hosting` podle
   přiloženého `composer.lock` příkazem `composer install --no-dev --no-scripts --no-plugins`.
   Před sestavením musí existovat `hosting/vendor/autoload.php`; příprava assetů
   zkopíruje závislosti do `dist/client/api/vendor`. Pokud nejsou dostupné,
   sestavení varuje a stav pošty zobrazí chybějící knihovnu.
   Český hosting uvádí [Composer v shellu](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/#composer)
   pro PHP 8.2 a vyšší. Připojení z konkrétního hostingu k
   `mail.cesky-hosting.cz:993` je nutné vyzkoušet. Heslo nepatří do veřejných
   souborů; ověřování TLS certifikátu musí zůstat zapnuté.
2. Zkontrolovat historii migrací a nasadit
   `supabase/migrations/202610270001_mailbox_replies.sql` obvyklým postupem
   `npx supabase migration list --linked`, následně `npm run supabase:db:push`.
   Migrace přidává pouze novou historii odpovědí a serverovou rezervační funkci.
   Neimportuje ani neoslovuje zákazníky ze starých poptávek.
3. Do **existujícího neveřejného** `mail-config.php` doplnit:

   ```php
   'mailbox_enabled' => true,
   'imap_password' => 'HESLO_KE_SCHRANCE_INFO',
   ```

   Zachovat dosavadní klíče a hodnotu `enabled`; ta samostatně ovládá odesílání.
   Pro odesílání odpovědí musí být `enabled => true`. Heslo vložit bezpečně
   přes správu serveru, ne do chatu, Gitu, `.env` s prefixem VITE ani veřejného webu.
   V PHP řetězci ošetřit případné apostrofy a zpětná lomítka. Konfiguraci
   znovu negenerovat přípravným skriptem, který ji přepisuje.
   Veřejný endpoint používá stejnou cestu ke konfiguraci jako současná pošta:
   `dirname(DocumentRoot) / data / dipistav-private / mail-config.php`.
   Skutečnou cestu ověřit podle fungujícího nasazení a omezení open_basedir.

4. Spustit `npm run build` a nasadit obsah `dist/client`, včetně nových
   `api/mailbox/index.php`, `api/mailbox-lib.php`, `api/mailbox-imap.php`,
   celý adresář `api/vendor` a změny `api/.htaccess`.
   Zachovat vlastní pravidla hostingu. Neveřejná konfigurace se nekopíruje do dist.
5. Přihlásit se do administrace, otevřít **E-maily**, ověřit načtení existující
   pošty, hledání, další stránku a čtení diakritiky/příloh. Nic se automaticky
   neodesílá při načtení schránky. Nové zprávy se kontrolují každou minutu,
   pouze při otevřené záložce; seznam lze obnovit také ručně.
6. Odeslat z vlastní adresy běžný e-mail na info a druhou zprávu kontaktním
   formulářem. V obou případech zkontrolovat pole **Komu** v odpovědi, poslat
   odpověď na tuto vlastní adresu a ověřit příjem, diakritiku, přílohy a historii.
   U kontaktního formuláře se používá zákazníkovo `Reply-To`, nikoli vlastní info.
7. Ověřit, že anonymní i přihlášený neadministrátorský účet nemůže číst
   seznam, obsah, přílohy ani historii a nemůže odpovídat. Přímé načtení
   `api/mailbox-lib.php`, `api/mailbox-imap.php` a soubory v `api/vendor/` musí
   vracet 403. Zkontrolovat také dosavadní poptávky.

## Chování a omezení

- Čte se celá doručená složka INBOX včetně starších zpráv, po 25 na stránku.
  Jiné složky (Spam, Archiv, Odeslané) nejsou součástí této záložky.
- Zprávy zůstávají na poštovním serveru. Připojení je pouze pro čtení a používá
  PEEK: nemění příznak přečtení, nic nemaže ani nepřesouvá.
- HTML zprávy do 200 kB se zobrazují v izolovaném rámci po odstranění aktivního
  obsahu. Zachovávají tabulky, základní vložené styly a odkazy HTTP(S)/mailto,
  které se otevírají v nové kartě. Skripty a vzdálené obrázky jsou blokované.
  Lze přepnout na prostý text s klikacími adresami; HTML fallback zachovává
  cíle odkazů a slučuje prázdné řádky. Větší HTML používá textovou verzi.
  Přílohy se stahují jako soubor, bez vloženého náhledu.
- Zprávy nad 25 MB a přílohy nad 10 MB se otevírají ve webmailu; text nad
  200 kB se zkracuje s upozorněním. Složité nebo poškozené zprávy mohou vyžadovat webmail.
- Odpovědi odcházejí současným PHP transportem z info@dipistav.cz. Ukládá se
  jejich text, autor, stav a metadata příloh v nové tabulce s RLS; obsah příloh
  se neukládá. Kopie odpovědi se **neukládá do složky Odeslané ve webmailu**;
  historie je v administraci. Zprávy odeslané přímo z webmailu se do historie neimportují.
- Příjemce se získává na serveru z Reply-To nebo From zdrojové zprávy. Bez
  jednoznačné platné adresy nelze odpověď odeslat. Běžná vlákna podporují
  In-Reply-To a References; název/adresa odesílatele nejsou důkazem jeho identity.
- UIDVALIDITY a UID chrání proti záměně zpráv po obnově schránky. Zmizí-li
  zdrojová zpráva, nelze na ni z administrace nově odpovědět.
- Rezervace request ID brání dvojímu odeslání. Při nejistém výsledku se zpráva
  neopakuje automaticky; ověřit historii a skutečné doručení. `accepted` znamená
  předání transportu, nikoli potvrzení doručení. Historie ukazuje posledních 100 odpovědí ke zprávě.
- Samostatný limit mailboxu je 10 pokusů/hodinu a 3/minutu na administrátora.
  Stávající limity poptávek ani kontaktního formuláře se nemění.
- Koncepty jsou v paměti po dobu otevření administrace, včetně přepínání záložek
  a zpráv. Obnovení/odhlášení vyžaduje potvrzení zahození rozepsané odpovědi.
- Vývojový náhled obsahuje ukázku kontaktního i přímého e-mailu a simuluje odpověď.
  Nečte schránku a neposílá skutečné zprávy. V produkci ponechat mock režim vypnutý.

## Lokální kontroly

```powershell
npm run test -- src/lib/mailbox.test.ts src/lib/admin-mail.test.ts src/lib/admin-mail-api.test.ts
php hosting/tests/mailbox-test.php
php hosting/tests/mailbox-imap-test.php
node hosting/tests/mailbox-wire-test.mjs
php hosting/tests/mail-test.php
node hosting/tests/mailbox-database-test.mjs
```

IMAP a skutečné doručení musí být ověřeny na hostingu. PHP test používá
skutečnou knihovnu pro rozbor zpráv a náhradní IMAP/databázi/transport;
wire test spustí lokální testovací IMAP server a skutečného klienta knihovny.
PostgreSQL test používá stejný dočasný runtime
jako `hosting/tests/database-test.mjs`; příprava je uvedena v jeho první řádce.

Podklady: [Český hosting – nastavení pošty](https://www.cesky-hosting.cz/napoveda/e-maily/nastaveni-postovniho-klienta/),
[PHP IMAP](https://www.php.net/manual/en/imap.installation.php).

## Ověření implementace 27. 10. 2026

- Produkční `npm run build`: prošlo, včetně PHP souborů v `dist/client/api`.
- Vitest: 15 testů pošty, API a příloh prošlo. ESLint změněných React/TS souborů prošel.
- Nové PHP kontroly: 21 kontrol autentizace, odpovědí a duplicit; 14 kontrol IMAP
  adaptéru a skutečného MIME parseru. Wire test ověřuje skutečný klientský protokol
  oproti místnímu testovacímu serveru, včetně EXAMINE a BODY.PEEK bez změn příznaků.
- Stávající PHP testy: 41 kontrol pošty a 20 kontrol kontaktního formuláře prošlo.
- PostgreSQL: prošly RLS, oprávnění, souběžná rezervace, konfliktní opakování,
  nejisté výsledky, limity a oddělení od poptávek.
- UI na `http://127.0.0.1:5174/administrace`, Playwright/Chrome, 1366×768,
  1024×600 a 390×844: správná stránka a neprázdné rozhraní, bez frameworkového
  překryvu a chyb konzole; přečtení obou typů zpráv, správný příjemce, zachování
  konceptu při přepnutí do poptávek, simulovaná odpověď, historie, hledání bez
  výsledků a návrat na mobilní seznam. Bez vodorovného přetékání. Browser plugin
  není dostupný, proto byl použit Playwright.
- Samostatný celoprojektový `tsc --noEmit` neprochází kvůli chybám mimo tuto
  změnu v `product-artwork-v12-candidates.ts`, `timber-dynamic-artwork.ts`
  a `routes/category.$id.tsx`. V nových souborech pošty nehlásí chyby.
- Živý IMAP, skutečné doručení, Apache rewrite a produkční oprávnění zbývá
  ověřit při nasazení podle postupu výše. Žádný test neposílal skutečný e-mail.

## Smazané v administraci (2026-11-03)

- Před nasazením aktualizované administrace aplikovat migraci
  `supabase/migrations/202611030001_admin_trash.sql`.
- Nasadit frontend a aktualizované `api/.htaccess`, `api/mailbox-lib.php`
  a `api/mailbox-imap.php`; nová POST cesta je `admin-mail/mailbox/trash`.
- Objednávky i poptávky používají `entries.deleted_at`. Všechny běžné
  filtry a jejich počty vynechávají smazané záznamy; záložka Smazané je
  zobrazí a umožní obnovení při zachování původního stavu i komunikace.
- E-maily používají sdílené databázové příznaky podle UIDVALIDITY:UID.
  Smazání ani obnovení nemění INBOX, obsah, přílohy, historii odpovědí
  ani IMAP příznaky. Filtrování probíhá před stránkováním a hledání
  funguje i ve Smazaných. Přístup k příznakům má pouze server po
  ověření administrátora. Rozpracované odpovědi zůstávají v otevřené relaci.
- Ověřit přesun a obnovení v obou částech, zachování po novém přihlášení
  a sdílení stavu mezi administrátory. V rozhraní není trvalé mazání.

## Počty nepřečtených položek (2026-11-03)

- Před nasazením frontendu aplikovat také migraci
  `supabase/migrations/202611030003_admin_unread.sql` (navazuje na migraci koše).
- Nasadit frontend, `api/.htaccess`, `api/mailbox-lib.php` a `api/mailbox-imap.php`.
  Přibyly cesty GET `admin-mail/mailbox/unread` a POST `admin-mail/mailbox/read`.
- Horní záložky zobrazují červené kulaté odznaky s celkovými počty nepřečtených
  položek nezávisle na hledání, filtrech a stránkování. Při nule odznak zmizí.
  Počty se obnovují každých 30 sekund a při návratu do okna.
- Objednávky i poptávky mají sdílené `entries.read_at`. Záznam se označí až po
  výslovném otevření ze seznamu; změna přečtení nemění obchodní stav záznamu.
  Dosavadní záznamy začínají jako nepřečtené, protože historie otevření neexistuje.
- U e-mailů se kombinuje IMAP UNSEEN s uloženým stavem přečtení v administraci.
  Otevření úspěšně načtené zprávy uloží sdílený příznak do databáze. IMAP
  příznaky se nemění. Přečtení ve webmailu se projeví také v počtu administrace.
- Smazané položky se nepočítají; obnovení zachovává jejich přečtení. Příznak
  e-mailu zahrnuje UIDVALIDITY, aby se po změně schránky nezaměnily identity.
- Produkčně ověřit nové položky, otevření, obnovení stránky, druhého
  administrátora a skrytí odznaku při nule. Lokální náhled stav pouze simuluje.

### Když chybí mailbox_message_state

Chyba `42P01: relation "public.mailbox_message_state" does not exist` znamená,
že nebyla aplikována předchozí migrace koše. V Supabase SQL Editoru spusťte
celý `docs/sql/admin-notifications-setup.sql`. Spojuje migraci koše a přečtení
v jedné transakci, lze jej opakovat a zachovává existující příznaky. Funguje i
při částečně přidaném `entries.read_at`. Tento SQL soubor se nenahrává na FTP.
