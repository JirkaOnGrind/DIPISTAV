# E-mailové odpovědi a šablony v administraci

Pro potvrzený PHP hosting a odesílatele info@dipistav.cz použít aktuální
[PHP poštovní nasazení](php-mail-deployment.md), včetně příloh a automatických potvrzení.
Níže je původní postup pro samostatnou Node.js službu.

Pro nasazení webu a pošty u Českého hostingu začít návodem
[Nasazení na Český hosting](cesky-hosting-deployment.md). Rozlišuje běžný PHP
webhosting a VPS; tato stránka dále popisuje připravenou Node.js službu pro VPS.

## Co je připravené

Administrace zachovává desktopový grid se seznamem a detailem. Na mobilu se
detail otevírá samostatně s návratem na seznam. Zákazníka lze kontaktovat
tlačítkem „Odepsat“ u záznamu nebo „Odepsat e-mailem“ v detailu.

Záložka Komunikace obsahuje upravitelný předmět a text, výběr šablony a historii
odchozích zpráv. Koncepty zůstávají v paměti při přepínání zákazníků a záložek;
neukládají se do databáze ani mezi obnoveními stránky. Před odhlášením a
obnovením stránky s rozepsaným textem se zobrazí upozornění.

Šablony jsou společné pro všechny administrátory, uložené v Supabase pod RLS.
Lze je přidat, upravit a smazat. Souběžnou změnu stejné šablony zachytí kontrola
`updated_at`, takže se změny jiného kolegy tiše nepřepíšou.

Podporované proměnné: `{{zakaznik}}`, `{{cislo}}`, `{{predmet}}`, `{{polozky}}`,
`{{cena}}`, `{{adresa}}`, `{{telefon}}`, `{{email}}`, `{{podpis}}`.
Při použití šablony se doplní skutečné hodnoty a text lze dále upravit. Výchozí
šablony používají „Dobrý den“, bez hádání skloňování jmen. Neobsahují slib
termínu, dostupnosti ani vymyšlenou cenu pergoly.

Odesílatel i Reply-To jsou `DIPISTAV <objednavka@dipistav.cz>`. Příjemce načítá
server z objednávky, nikoli z požadavku prohlížeče. Příchozí odpovědi a přílohy
se vyřizují v běžné firemní schránce; administrace není poštovní klient.

**Odesílání není aktivní, dokud není nasazená služba a připojené SMTP.**
Vývojový náhled (`VITE_ENABLE_MOCKS=true`) pouze simuluje odeslání a změny
šablon, bez kontaktování zákazníků. V produkci ponechte mock režim vypnutý.

## 1. Databáze

Nasadit migraci `supabase/migrations/202610110001_admin_mail.sql` po základní
migraci objednávek:

```powershell
npm run supabase:db:push
```

Migrace přidá `email_templates`, `entry_messages` a serverovou funkci
`reserve_admin_message`. Administrátor může pracovat se šablonami a číst
historii. Historii a výsledky odesílání zapisuje pouze server s neveřejným
service-role klíčem. Anonymní ani běžně přihlášený neadministrátor nemá přístup.

Rezervace zprávy proběhne atomicky s unikátním request ID a databázovým zámkem.
Limit je 50 pokusů za hodinu pro celou aplikaci a 3 pokusy za minutu na
administrátora; počítají se i neúspěšné pokusy. Vybráno pod limitem 100 příjemců
za hodinu z původního návrhu; aktuální limit transportu je nutné potvrdit.

## 2. Neveřejná služba na VPS

Vyžaduje Node.js 22 nebo novější a aplikační SMTP relay schválený hostingem.
Konkrétní SMTP host, port a přístup zatím nejsou potvrzené. Nepoužívat automaticky
běžný klientský SMTP a heslo schránky, pokud hosting nepovoluje odesílání z webu.

```sh
npm ci
cp server/.env.example server/.env
chmod 600 server/.env
```

V `server/.env` na VPS nastavit:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=PRIVATE_SERVER_KEY
ADMIN_MAIL_ORIGIN=https://www.dipistav.cz
ADMIN_MAIL_PORT=3101
SMTP_HOST=HOST_APPROVED_BY_PROVIDER
SMTP_PORT=587
SMTP_USER=APPLICATION_USER
SMTP_PASSWORD=APPLICATION_PASSWORD
```

`ADMIN_MAIL_ORIGIN` musí přesně odpovídat doméně, ze které se administrace
otevírá. Klíč a SMTP údaje nepatří do `VITE_*`, Git repozitáře ani veřejného
adresáře. Příklad domény není potvrzením aktuálního produkčního hostname.

```sh
npm run admin-mail:start
```

Služba naslouchá pouze na `127.0.0.1:3101`. Pro trvalý provoz použít systemd
nebo existující správu procesů na VPS. Příklad systemd jednotky (upravit cestu
k Node, checkoutu a uživatele podle VPS):

```ini
[Unit]
Description=DIPISTAV administrator mail service
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=dipistav
WorkingDirectory=/srv/dipistav
EnvironmentFile=/srv/dipistav/server/.env
ExecStart=/usr/bin/node /srv/dipistav/server/admin-mail.mjs
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

SMTP používá ověřované TLS: port 465 s přímým TLS; ostatní porty vyžadují
STARTTLS. Server neakceptuje neověřené certifikáty. Pokud relay TLS nepodporuje,
je potřeba sjednat jiný bezpečný transport.

## 3. HTTPS reverse proxy

Pro frontend hostovaný na stejném VPS přidat do jeho HTTPS serveru např.
tento nginx location. Zbytek stávající konfigurace frontendu ponechat:

```nginx
location /api/admin-mail/ {
    client_max_body_size 100k;
    proxy_pass http://127.0.0.1:3101;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 70s;
}
```

Frontend volá `/api/admin-mail/status` a `/api/admin-mail/send` na vlastní
doméně a posílá Supabase bearer token. Pokud zůstává frontend na Vercelu,
je nutné vytvořit **same-origin rewrite** těchto cest na HTTPS endpoint služby
na VPS, nebo přemístit frontend na VPS. Pouhé spuštění služby na VPS
nezprovozní endpoint ve Vercelu. Cílovou doménu a rewrite nastavit až podle
skutečného hostingu; do projektu nebyl přidán neověřený produkční cíl.

Server vždy ověřuje token pomocí `auth.getUser(token)` a allowlist
`admin_users`. Nenabízí CORS ani cookie autentizaci. Obsah zprávy a přihlašovací
údaje nevypisuje do logů.

## 4. Výsledky a nejisté odeslání

- `accepted`: SMTP převzalo zprávu. Neznamená potvrzené doručení zákazníkovi.
- `failed`: jednoznačné odmítnutí SMTP nebo neplatný uložený příjemce.
- `unknown`: timeout nebo chyba při ukládání výsledku po SMTP pokusu.
- `sending`: rezervovaný pokus, jehož výsledek dosud není uložený. Může jít
  také o přerušený proces; ani v tomto případě se zpráva automaticky neopakuje.

Při síťové chybě zůstane koncept i původní request ID zachované. Opakování
stejného požadavku zprávu podruhé neodešle. Dokud není výsledek známý, koncept
je uzamčený; nejprve obnovit historii. U nejistého výsledku ověřit zprávu ve
firemní schránce nebo SMTP logu a teprve pak zvolit „Výsledek ověřen · nová
odpověď“. Původní nejistý pokus se z historie nemaže a jeho stav se tím nemění.

## 5. Ověření před spuštěním

```sh
npm run test:admin-mail
```

Automatické testy používají pouze falešné SMTP a databázi. Pokrývají šablony,
neoprávněné účty, dvojklik/souběh, injekci hlaviček, neplatné příjemce,
nedostupnou službu, limity, odmítnutí SMTP a nejistý timeout.

Na skutečném VPS ještě ověřit:

1. Existenci a příjem schránky `objednavka@dipistav.cz`, povolený aplikační relay,
   SPF, DKIM a DMARC pro použitý transport.
2. Nasazení RLS a přístup šablon ze dvou administrátorských účtů; běžný účet
   nesmí šablony ani historii číst či měnit.
3. HTTPS proxy a zelenou dostupnost odesílání po přihlášení.
4. Schválený test na kontrolovanou adresu: diakritika, příjem, odpověď do firemní
   schránky, autor/čas v historii. Žádný test automaticky neoslovuje zákazníky.
5. Restart služby a zachování historie; přerušené `sending` pokusy zkontrolovat
   ručně, neposílat automaticky znovu.

## Dokumentace použitých služeb

- [Supabase: ověření identity přes getUser](https://supabase.com/docs/reference/javascript/auth-getuser)
- [Supabase: RLS a serverové klíče](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Nodemailer: SMTP, TLS a časové limity](https://nodemailer.com/smtp)

Původní infrastrukturní návrh je v `docs/admin-email-replies-plan.md`.
