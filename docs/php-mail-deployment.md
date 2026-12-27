# Pošta DIPISTAV na PHP hostingu

Kontaktní formulář na `/kontakt` odesílá přes `/api/contact-mail.php` na
`info@dipistav.cz`. Nasadit spolu s frontendem také soubory `contact-mail.php`,
`contact-mail-lib.php` a aktualizovaný `api/.htaccess`. Používá stejnou neveřejnou
konfiguraci `mail-config.php` s `enabled => true`. PHP musí mít právo zapisovat
do jejího adresáře soubor `contact-rate.json` (omezení 5 pokusů/IP/hodinu,
50 celkem/hodinu). Formulář zobrazí úspěch až po přijetí zprávy poštovním
transportem. Lokální kontrolu bez odesílání spustí `php hosting/tests/contact-mail-test.php`.

### reCAPTCHA pro kontaktní formulář

1. V [Google reCAPTCHA](https://www.google.com/recaptcha/admin/create) zaregistrujte
   doménu `dipistav.cz` a vyberte typ v3 (založený na skóre).
2. V PowerShellu v kořeni projektu spusťte
   `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-contact-recaptcha.ps1`
   a zadejte oba klíče.
3. Přes SFTP nahrajte `hosting/private/contact-recaptcha.php` do
   `data/dipistav-private/` vedle `mail-config.php`, mimo veřejný adresář webu.
4. Spusťte `npm run build` a nahrajte obsah `dist/client` do veřejného adresáře.
   PHP potřebuje rozšíření cURL a přístup ke službě Google reCAPTCHA.
   Po nasazení odešlete z `https://dipistav.cz/kontakt` zkušební zprávu.

Připraveno pro doménu dipistav.cz na Českém hostingu, server replikant204.thinline.cz.
Schránka info@dipistav.cz a její příjem/odesílání byly ověřeny uživatelem.
SPF a DMARC byly ověřeny ve veřejném DNS. Skutečné odesílání z PHP zatím
nebylo ověřeno na hostingu; lokální testy nepoužívají skutečné příjemce.

## Co funguje po dokončení nasazení

- U nové poptávky zákazník dostane potvrzení a slib nabídky do dvou pracovních dnů.
- U objednávky dostane potvrzení přijetí a slib kontaktování do dvou pracovních dnů.
- Oznámení s číslem záznamu a kontaktem přijde na info@dipistav.cz.
- Administrátor může poslat upravený text a přidat soubory přes sponku.
  PDF/JPG/PNG, nejvýše 20 souborů a celkem 10 MiB (v UI označeno 10 MB).
- V historii jsou text, příjemce a metadata příloh. Obsah příloh se neukládá
  na web ani do databáze; soubory zůstávají v paměti rozepsaného konceptu.
  Po obnovení stránky je nutné rozepsané přílohy vybrat znovu.

Používá se PHP `mail()`, **WebSMTP není nutné aktivovat**. PHP obsahuje pevného
odesílatele i Reply-To info@dipistav.cz. Limity jsou společné pro automatické
i administrátorské zprávy: 50 pokusů/hodinu, administrátor navíc 3/minutu.
`accepted` znamená předání poštovnímu systému, nikoli potvrzené doručení.

## 1. Připravit soubory na počítači

```powershell
node scripts/prepare-hosting-mail.mjs
npm run build
```

První příkaz vytvoří ignorovaný soubor `hosting/private/mail-config.php`
z místních neveřejných údajů a náhodného podpisového tajemství. Při opakování
zachová tajemství v `supabase/functions/.env`; hesla nikdy nevypisuje.
Odesílání je v konfiguraci záměrně `enabled => false` až do dokončení nasazení.

`dist/client` obsahuje veřejný web, PHP adresář `api` i `.htaccess`.
Soukromá konfigurace **není součástí dist/client**. Na FTP patří pouze obsah
dist/client a soukromé soubory do samostatného neveřejného adresáře níže.

## 2. Databáze a funkce Supabase

Nejdříve ověřit historii migrací a mít zálohu databáze. Nepouštět znovu původní
migrace ručně nad existujícími tabulkami. Potřebné migrace v pořadí:

1. `202610050001_order_system.sql`
2. `202610110001_admin_mail.sql`
3. `202610130001_hosting_mail.sql`

```powershell
npx supabase migration list --linked
npm run supabase:db:push
npm run supabase:secrets
npm run supabase:functions:deploy
```

Příprava Supabase secrets zachovává nastavení pošty. Nové hodnoty:
`MAIL_NOTIFICATION_URL=https://dipistav.cz/api/admin-mail/notify`
a `MAIL_WEBHOOK_SECRET` shodné s neveřejnou PHP konfigurací.
Migrace do fronty zařazuje pouze nově uložené záznamy; staré zákazníky neoslovuje.
Nasazení nové funkce a migrací se neprovádí samotným FTP uploadem.

## 3. FTP a PHP nastavení

Stáhnout zálohu původního webu včetně `.htaccess`. Nahrát obsah dist/client
do skutečného adresáře domény, kde má být index.html. Stávající vlastní pravidla
v `.htaccess` sloučit s novými; zvláště zachovat výjimku pro `api`, která musí
být před frontendovým fallbackem. Zapnout zobrazení skrytých souborů v FTP
klientu, aby se nahrál také `.htaccess` v kořeni a v adresáři api.

S frontendem nahrát také `robots.txt`, `sitemap.xml`, `llms.txt` a skrytý adresář
`.well-known` s manifestem `ard.json`. Tyto adresy mají vracet samostatné soubory,
HTML úvodní stránky k nim nepatří. Pravidla pro cache v kořenovém `.htaccess`
používají `mod_headers`.

Pokud PageSpeed stále hlásí HTTP/1.1, ověřit vyjednaný protokol přes HTTPS
například ve sloupci **Protocol** v panelu **Network** v Chrome. U spravovaného
hostingu zapíná HTTP/2 poskytovatel. Na vlastním Apache serveru se `Protocols h2 http/1.1`
nastavuje s aktivním `mod_http2` v HTTPS VirtualHostu. Nastavení serveru před
načtením ověřit příkazem `apachectl configtest`.

Vedle veřejného adresáře domény vytvořit `dipistav-private`:

```text
rodičovský adresář/
├── dipistav.cz/              ← skutečný DocumentRoot; obsah dist/client
│   ├── index.html
│   ├── .htaccess
│   └── api/
│       ├── .htaccess
│       ├── mail-lib.php
│       └── admin-mail/index.php
└── dipistav-private/         ← mimo veřejný web
    ├── mail-config.php       ← z hosting/private, neposílat do chatu
    └── process-mail.php      ← z hosting/private
```

Použít skutečný název veřejného adresáře. Pokud se nejmenuje dipistav.cz,
upravit cestu v soukromém `process-mail.php`. Veřejný endpoint hledá konfiguraci
v adresáři dipistav-private vedle DocumentRoot automaticky.

V nastavení PHP domény použít podporovanou řadu 8.3/8.4 nebo novější,
pokud je dostupná. PHP část je syntakticky kompatibilní také s 7.4.
Ověřit cURL, Fileinfo a mail(). Pro přílohy nastavit `post_max_size` alespoň
16M a `memory_limit` alespoň 128M; tělo je JSON/base64, nikoli klasický upload.
Webserver musí přijmout JSON požadavek do 14 200 000 bajtů. Nízký serverový
limit těla požadavku musí případně upravit poskytovatel.

Pokud PHP hlásí omezení `open_basedir`, v klientské sekci pro doménu posunout
restrikci o jednu adresářovou úroveň, aby PHP mohlo číst sousední neveřejnou
konfiguraci. Neumisťovat service-role klíč do veřejného adresáře jako náhradní řešení.

V nastavení DNS doplnit do existujícího **jediného SPF** také skutečný PHP
webserver podle generátoru Českého hostingu. Současné
`include:spf.cesky-hosting.cz` pokrývá jejich poštovní služby a WebSMTP,
ale samo nepotvrzuje oprávnění PHP webserveru replikant204.thinline.cz.
Pro tento potvrzený server je výchozí návrh:
`v=spf1 a:replikant204.thinline.cz include:spf.cesky-hosting.cz ~all`.
U VPS bez vlastní IPv4 může poskytovatel požadovat také
`include:spf.spolehlive-servery.cz`; konkrétní zápis ověřit generátorem nebo
podporou pro službu replikant204. DKIM pro zdroj Webserver uživatel aktivoval.

## 4. Fronta automatických potvrzení

Supabase po uložení záznamu zavolá PHP endpoint s časem a HMAC podpisem.
Příjemce a obsah se načítají ze záznamu v databázi. Endpoint nelze použít
bez podpisu jako veřejný rozesílač. Krátký výpadek hostingu nezruší uloženou
poptávku; nedotčené notifikace zůstanou `pending`.

Pro zpracování pending fronty nastavit v plánovači Českého hostingu úlohu
každých 5 minut, která spustí soukromý `dipistav-private/process-mail.php`
přes PHP CLI. Použít absolutní cestu ze skutečného FTP účtu a správný PHP
interpret podle nabídky plánovače. Není třeba spravovat Ubuntu.
Pokud plánovač neumí PHP CLI, nepublikovat soukromý soubor; s podporou hostingu
ověřit podporovaný způsob naplánování.

Pokus `sending`, `failed` nebo `unknown` se automaticky znovu neposílá.
Správce může stavy kontrolovat v Supabase tabulce `entry_notifications`.
Před ručním opakováním ověřit výsledek v poštovních logách poskytovatele;
pouhý pohled do Odeslané ve webmailu nestačí, PHP tam kopii neukládá.
Fronta počká při hodinovém limitu a následně pokračuje přes plánovač.

### Newsletter

Pro záložku Newsletter musí být na Supabase nasazená migrace
`202612110001_newsletter_subscriptions.sql`, která ukládá opt-in z objednávky,
následovaná `202612180001_newsletter_delivery.sql`. Funkce `order-api` musí
obsahovat podporu `newsletterConsentVersion` z checkoutu.

S frontendem nahrajte celý adresář `api` včetně `.htaccess`, zejména
`newsletter-lib.php`, `newsletter-unsubscribe.php` a aktualizovaný `mail-lib.php`.
V soukromém adresáři aktualizujte `process-mail.php` používaný stávající úlohou
plánovače. První zpráva se zkusí odeslat ihned a další zpracuje plánovač.
Newsletter sdílí hodinový limit s objednávkovou poštou a nechává jí pět volných
míst. V administraci se zobrazuje stav poslední rozesílky daného správce.

Po nasazení zadejte objednávku s vlastní kontrolovanou adresou a potvrďte
odběr. V Newsletteru adresu vyberte, pošlete jí zkušební zprávu a ověřte
schránku i odhlašovací odkaz. Po potvrzení odhlášení adresa po obnovení
seznamu zmizí.

## 5. Aktivace a zkouška

Po migracích, FTP uploadu a nastavení fronty přepnout v neveřejném
mail-config.php `'enabled' => true`. V administraci stisknout „Ověřit znovu“.
Testovat na vlastním zákaznickém e-mailu, nikoli na starých zákaznících:

1. Nová poptávka: uložený záznam, jedno potvrzení zákazníkovi a jedno oznámení
   na info@dipistav.cz. Text má dva pracovní dny, českou diakritiku a číslo záznamu.
2. Nabídka z administrace s PDF/JPG/PNG: obsah, názvy souborů, odpověď do info,
   historie, u příjemce SPF/DKIM/DMARC pass. Dvojklik neodešle kopii.
3. Zkouška nedostupného webhooku se zachováním uloženého záznamu; po obnovení
   scheduler zpracuje jen pending, nejisté pokusy neopakuje.
4. Zkontrolovat https://dipistav.cz/api/mail-lib.php (403) a že neveřejný adresář
   není dostupný přes doménu. Vyžadovat přihlášení na status/send.

## Lokální ověření

```powershell
npm run test -- src/lib/admin-mail.test.ts src/lib/mail-attachments.test.ts src/lib/mail-notification.test.ts
node --test server/admin-mail.node-test.mjs
php hosting/tests/mail-test.php
```

PHP test potřebuje Fileinfo. Používá falešný transport a databázi.
PostgreSQL migrace lze ověřit v dočasné databázi přes
`hosting/tests/database-test.mjs` (příprava runtime je uvedena v souboru).

Podklady: [PHP a WebSMTP](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/),
[SPF](https://www.cesky-hosting.cz/napoveda/e-maily/spf/),
[open_basedir](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/#open_basedir).
