# DIPISTAV: přesné spuštění na VPS krok za krokem

Tento postup je pro **Ubuntu 22.04/24.04, nginx a systemd**, hlavní doménu
**https://dipistav.cz** a přihlášení k VPS účtem se sudo oprávněním.
Skutečný systém, IP, firewall ani existující konfigurace VPS zatím nebyly
ověřeny. Krok 1 ověří, zda tento postup odpovídá serveru.

Každý příkaz má označeno, kde ho spustit. `IP_VPS` a `UZIVATEL` nahraď
údaji ze svého VPS. Hesla a soukromé klíče vyplňuj pouze do určených souborů.
Při chybě nepokračuj dalším krokem, nejprve vyřeš uvedenou kontrolu.

## 1. VPS: přihlášení a ověření systému

Na svém počítači otevři PowerShell:

```powershell
ssh UZIVATEL@IP_VPS
```

Po přihlášení spouštíš Linux příkazy na VPS. Zadej:

```sh
cat /etc/os-release
sudo -v
sudo ss -ltnp
```

Kontrola: systém je Ubuntu 22.04 nebo 24.04 a sudo funguje. Pokud porty 80/443
obsluhuje Apache nebo hostingový panel, tento nginx postup nepoužívej beze změny.
Pokud je na serveru již web, vytvoř před změnou zálohu jeho souborů a konfigurace.

## 2. Český hosting: schránka a aplikací povolený transport

V prohlížeči otevři klientskou sekci Českého hostingu:

1. Správa domény `dipistav.cz` → E-maily: založ/ověř `objednavka@dipistav.cz`.
2. Přihlas se do webmailu a ověř, že schránka přijímá zprávy.
3. Správa domény → Webserver → WebSMTP: aktivuj jej a nastav samostatné heslo.
4. U poskytovatele potvrď, že WebSMTP lze používat z **IP tvého VPS** a že
   podporuje STARTTLS s ověřitelným certifikátem. Veřejný návod jej popisuje
   pro PHP aplikace, nikoli univerzálně pro každý VPS.

Dokumentované údaje jsou host `websmtp.cesky-hosting.cz`, port `25`, uživatel
`dipistav.cz` a samostatné heslo WebSMTP. Pokud poskytovatel pro VPS určí jiný
aplikační SMTP relay, použij jeho hodnoty v kroku 10. Běžný klientský
`smtp.cesky-hosting.cz` není podle poskytovatele určen pro webové aplikace.

Nemáš-li SMTP ještě schválené, můžeš pokračovat v nasazení webu a šablon;
odesílání ponech nenastavené až do potvrzení transportu.

## 3. Počítač: otevření projektu a instalace závislostí

Otevři **nové lokální okno PowerShellu**. První okno s SSH si nech otevřené.

```powershell
Set-Location 'C:\Users\Utrh\Documents\Codex\dipistav-woodworks-hub'
node --version
npm ci
```

Kontrola: Node.js 22 nebo novější a `npm ci` dokončí instalaci bez chyby.

## 4. Počítač: nastavení veřejných klíčů a Mapy API

V Supabase Dashboard otevři projekt `vhroaqyystfajeeqpnlu`. Z nastavení API
zkopíruj veřejný publishable/anon klíč. Soukromý serverový klíč zkopíruješ
později přímo do konfigurace služby na VPS.

V lokálním PowerShellu:

```powershell
notepad .env.local
```

Soubor uprav tak, aby obsahoval tyto hodnoty. Další potřebné existující
proměnné zachovej:

```dotenv
VITE_SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
VITE_SUPABASE_ANON_KEY=SEM_VLOZ_VEREJNY_KLIC
VITE_ENABLE_MOCKS=false
MAPY_API_KEY=SEM_VLOZ_MAPY_REST_API_KLIC
```

Mapy klíč potřebuje serverové API pro výpočet dopravy. Má záměrně jméno bez
`VITE_` a neposílá se do frontendu. Ulož soubor. Nepoužij service-role klíč
jako `VITE_SUPABASE_ANON_KEY`.

## 5. Počítač: databáze, šablony a veřejné API

Příkazy spouštěj postupně v lokálním PowerShellu:

```powershell
npm run supabase:login
npm run supabase:link
npx supabase migration list --linked
npx supabase db push --dry-run
```

Před skutečným push zkontroluj dry-run. Chybějící tabulky šablon a historie
přidává `202610110001_admin_mail.sql`. Základní tabulky objednávek přidává
`202610050001_order_system.sql`. Měj aktuální zálohu produkční databáze.

```powershell
npm run supabase:db:push
npm run supabase:secrets
npm run supabase:functions:deploy
```

`supabase:secrets` nahraje Mapy klíč z předchozího kroku; ne SMTP heslo.
`supabase:functions:deploy` nasadí funkci `order-api` pro zákaznické objednávky,
poptávky a dopravu. Mail server pro administrátory se nasazuje zvlášť na VPS.

Pokud některý krok selže, nepovažuj ho za dokončený. Zejména chyba připojení
k Supabase znamená, že migrace nebyla tímto příkazem ověřena ani nasazena.
Alternativní SQL Editor postup je v `docs/cesky-hosting-deployment.md`.

V Supabase SQL Editoru ověř:

```sql
select
  to_regclass('public.entries') as objednavky,
  to_regclass('public.admin_users') as administratori,
  to_regclass('public.email_templates') as sablony,
  to_regclass('public.entry_messages') as historie;

select name from public.email_templates order by name;
```

Kontrola: žádný sloupec prvního výsledku není `null` a druhý dotaz vrací
výchozí šablony. Skutečný přihlášený administrátor musí být vedený v
`public.admin_users`; vypnutí RLS není řešení chybějících práv.

## 6. Počítač: sestavení produkčního webu

```powershell
npm run build
```

Kontrola: příkaz skončí bez chyby a existuje `dist/client/index.html`.
Na VPS se nahrává statická složka `dist/client`, nikoli frontendový server
z `dist/server`. Veřejné hodnoty `.env.local` jsou již součástí buildu.

## 7. VPS: instalace nginx a Node.js

Vrať se do okna SSH a spusť:

```sh
sudo apt-get update
sudo apt-get install -y nginx curl ca-certificates nano
node --version
command -v node
```

Pokud již existuje systémový Node.js 22+ v `/usr/bin/node`, instalaci Node
níže přeskoč. Pokud má VPS jiné aplikace závislé na jiné verzi Node, neměň
jejich runtime tímto postupem; vyžaduje to oddělené nastavení runtime.

Pro server bez vhodného Node.js použij dokumentovaný postup NodeSource:

```sh
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/dipistav-nodesource-setup.sh
sudo -E bash /tmp/dipistav-nodesource-setup.sh
sudo apt-get install -y nodejs
node --version
npm --version
command -v node
```

Kontrola: Node 22+ a cesta `/usr/bin/node`. Pokud je systémová cesta jiná,
v kroku 11 použij skutečnou systémovou cestu; Node pod `/home` přes nvm
neodpovídá níže uvedené systemd jednotce s `ProtectHome=true`.

## 8. VPS: účet a adresáře

V SSH:

```sh
if ! id dipistav >/dev/null 2>&1; then
  sudo useradd --system --create-home --home-dir /var/lib/dipistav --shell /usr/sbin/nologin dipistav
fi

sudo install -d -o dipistav -g dipistav -m 750 /srv/dipistav /srv/dipistav/server
sudo install -d -m 755 /var/www/dipistav
mkdir -p /tmp/dipistav-upload/web /tmp/dipistav-upload/app/server
```

`/srv/dipistav` je neveřejná služba. `/var/www/dipistav` jsou veřejné HTML,
JS, CSS a obrázky. `/tmp/dipistav-upload` je pracovní místo pro přenos.

## 9. Počítač: nahrání souborů; potom VPS: instalace služby

V lokálním PowerShellu, stále v adresáři projektu, nastav skutečný SSH login:

```powershell
$vpsLogin = 'UZIVATEL@IP_VPS'
scp -r .\dist\client\* "${vpsLogin}:/tmp/dipistav-upload/web/"
scp .\package.json .\package-lock.json "${vpsLogin}:/tmp/dipistav-upload/app/"
scp .\server\admin-mail.mjs .\server\.env.example "${vpsLogin}:/tmp/dipistav-upload/app/server/"
```

Pokud SSH používá jiný port než 22, použij pro ssh `-p PORT` a pro scp
`-P PORT`. Používá-li přihlášení SSH klíč, použij stejný klíč i při přenosu.

V okně SSH nejprve ověř, že nahrané soubory existují:

```sh
test -f /tmp/dipistav-upload/web/index.html
test -f /tmp/dipistav-upload/app/server/admin-mail.mjs
```

Kontrola: oba příkazy skončí s návratovým kódem 0. Pokud web již existoval
v `/var/www/dipistav`, vytvoř zálohu:

```sh
sudo tar -czf "/root/dipistav-web-before-$(date +%Y%m%d-%H%M%S).tar.gz" -C /var/www dipistav
```

Potom na VPS:

```sh
sudo cp -a /tmp/dipistav-upload/web/. /var/www/dipistav/
sudo find /var/www/dipistav -type d -exec chmod 755 {} \;
sudo find /var/www/dipistav -type f -exec chmod 644 {} \;
sudo install -o dipistav -g dipistav -m 640 /tmp/dipistav-upload/app/package.json /srv/dipistav/package.json
sudo install -o dipistav -g dipistav -m 640 /tmp/dipistav-upload/app/package-lock.json /srv/dipistav/package-lock.json
sudo install -o dipistav -g dipistav -m 640 /tmp/dipistav-upload/app/server/admin-mail.mjs /srv/dipistav/server/admin-mail.mjs
sudo install -o dipistav -g dipistav -m 640 /tmp/dipistav-upload/app/server/.env.example /srv/dipistav/server/.env.example
cd /srv/dipistav
sudo -u dipistav npm ci --omit=dev
```

Kontrola: npm instalace proběhne bez chyby. Kopírování nezahrnuje soukromý
server `.env` a nemaže staré hashované frontendové assety.

## 10. VPS: vytvoření soukromé konfigurace

Pokud soubor `server/.env` ještě neexistuje:

```sh
sudo -u dipistav cp -n /srv/dipistav/server/.env.example /srv/dipistav/server/.env
sudo chmod 600 /srv/dipistav/server/.env
sudo nano /srv/dipistav/server/.env
```

Existující `.env` nepřepisuj příkladem; uprav ho pomocí posledního příkazu.
Pro schválené WebSMTP vyplň:

```dotenv
SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SEM_VLOZ_SOUKROMY_SERVEROVY_KLIC
ADMIN_MAIL_ORIGIN=https://dipistav.cz
ADMIN_MAIL_PORT=3101
SMTP_HOST=websmtp.cesky-hosting.cz
SMTP_PORT=25
SMTP_USER=dipistav.cz
SMTP_PASSWORD="SEM_VLOZ_SAMOSTATNE_HESLO_WEBSMTP"
```

Hodnoty jsou zástupné; vyplň skutečné klíče a heslo. Dvojité uvozovky kolem
hesla zachovávají také znak `#` uvnitř hodnoty. Pro heslo obsahující dvojité
uvozovky použij odpovídající jiné uvozovky dle dotenv formátu.
V nano ulož přes Ctrl+O → Enter a zavři Ctrl+X.

SMTP potvrzené zatím nemáš? Ponech SMTP host, uživatele a heslo prázdné.
Web a šablony budou fungovat; služba přizná nenastavené odesílání.

## 11. VPS: spouštění po restartu přes systemd

```sh
sudo nano /etc/systemd/system/dipistav-mail.service
```

Vlož celý tento obsah, ulož Ctrl+O → Enter a zavři Ctrl+X:

```ini
[Unit]
Description=DIPISTAV administrator mail service
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=dipistav
WorkingDirectory=/srv/dipistav
ExecStart=/usr/bin/node --env-file=/srv/dipistav/server/.env /srv/dipistav/server/admin-mail.mjs
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

Tato jednotka záměrně načítá `.env` přímo přes Node, stejně jako projektový
startovací příkaz. `.env` tak má jediný způsob parsování včetně hesel.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now dipistav-mail
sudo systemctl restart dipistav-mail
sudo systemctl is-active dipistav-mail
curl -i http://127.0.0.1:3101/api/admin-mail/status
```

Kontrola: `active` a HTTP **401** s JSON zprávou „Přihlaste se do administrace.“
401 je zde správně: curl se nepřihlásil. Connection refused znamená neběžící
službu. Chybu přečti pomocí:

```sh
sudo journalctl -u dipistav-mail -n 50 --no-pager
```

## 12. Doména a porty

V DNS Českého hostingu nastav webové A záznamy pro `dipistav.cz` a `www`
na skutečnou IPv4 VPS. Pokud už existují, uprav je; nepřidávej soupeřící IP.
Pokud máš AAAA, musí odpovídat funkční IPv6 stejného webu; jinak starý AAAA
oprav nebo odeber podle skutečného zapojení. MX pro poštu neměň.

V lokálním PowerShellu ověř:

```powershell
Resolve-DnsName dipistav.cz -Type A
Resolve-DnsName www.dipistav.cz -Type A
```

Kontrola: obě jména míří na IP VPS. V poskytovatelově firewallu povol příchozí
TCP 80 a 443. Port 3101 neotvírej do internetu.

Pokud na Ubuntu používáš aktivní UFW, v SSH:

```sh
sudo ufw status
sudo ufw allow 'Nginx Full'
```

Tento návod UFW nově nezapíná a nemění pravidla SSH.

## 13. VPS: nginx pro web a poštovní API

Nejprve zjisti, zda už existuje konfigurace pro doménu:

```sh
sudo nginx -T
```

Pokud již některý `server_name` obsluhuje `dipistav.cz` nebo `www.dipistav.cz`,
uprav právě jeho konfiguraci a slouč nastavení níže. Nezakládej další blok
pro stejnou doménu. Zachovej existující TLS certifikáty a další aplikace.

Pro první nasazení této domény na nginx:

```sh
sudo nano /etc/nginx/sites-available/dipistav
```

Vlož:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name dipistav.cz;
    root /var/www/dipistav;
    index index.html;

    location /api/admin-mail/ {
        client_max_body_size 100k;
        proxy_pass http://127.0.0.1:3101;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 70s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name www.dipistav.cz;
    return 301 https://dipistav.cz$request_uri;
}
```

Ulož a na VPS spusť:

```sh
sudo ln -s /etc/nginx/sites-available/dipistav /etc/nginx/sites-enabled/dipistav
sudo nginx -t
```

Pokud symlink již existuje, nevytvářej ho podruhé. `nginx -t` musí oznámit
úspěšnou kontrolu, bez chyby nebo konfliktu domén. Teprve potom:

```sh
sudo systemctl reload nginx
```

`proxy_pass` je bez koncového lomítka, aby do služby dorazila celá cesta API.
Pokud VPS nepoužívá IPv6, odstraň obě `listen [::]:80;` a nepublikuj AAAA.

## 14. VPS: HTTPS certifikát

Pokud doména již má funkční HTTPS, certifikát nenahrazuj; místo prvotního
HTTP bloku použij nastavení webu a API uvnitř jejího existujícího HTTPS bloku.

Pro nové HTTPS na Ubuntu, až obě domény míří na VPS a port 80 je dostupný:

```sh
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d dipistav.cz -d www.dipistav.cz --redirect
```

Vyplň kontaktní e-mail a potvrď požadované podmínky. Certbot doplní HTTPS
a přesměrování do nginx. Potom:

```sh
sudo nginx -t
sudo certbot renew --dry-run
curl -i https://dipistav.cz/api/admin-mail/status
```

Kontrola: funkční HTTPS a opět HTTP 401 s JSON. HTML místo JSON znamená,
že požadavek neprošel do API. 502 znamená, že nginx nedosáhl mail služby.
`renew --dry-run` musí projít, aby bylo ověřené budoucí obnovování certifikátu.
Ověř také naplánované obnovování v `systemctl list-timers --all`.

## 15. Prohlížeč: konečné ověření

1. Otevři `https://dipistav.cz/administrace` a přihlas skutečný admin účet.
2. Otevři Šablony e-mailů → Obnovit šablony. Musí se načíst výchozí šablony.
3. Uprav šablonu, ulož ji a obnov stránku. Změna musí zůstat uložená.
4. U záznamu otevři Komunikace → vyber šablonu → Použít. Ověř doplněné údaje.
5. Pokud ještě není funkční SMTP, administrace to musí jasně uvést.
6. Pro první skutečný mail použij testovací objednávku se svou kontrolovanou
   e-mailovou adresou. Příjemce se načítá z databáze, nelze ho libovolně změnit.
7. Odešli test, ověř přijetí a odpověz. Odpověď musí přijít do
   `objednavka@dipistav.cz`. Ověř také českou diakritiku a historii v administraci.
8. V klientské sekci Českého hostingu zkontroluj DKIM a stávající SPF pro
   skutečný transport. Nevytvářej druhý SPF záznam.
9. Odešli test zákaznického formuláře a ověř záznam v administraci i výpočet
   dopravy; tím ověříš samostatnou Supabase funkci `order-api`.

SMTP „Předáno poštovnímu serveru“ znamená převzetí SMTP, nikoli potvrzené
doručení. Při nejistém výsledku obnov historii a ověř schránku, neposílej
novou kopii automaticky.

## Co znamenají nejčastější chyby

| Příznak                              | Co ověřit                                                   |
| ------------------------------------ | ----------------------------------------------------------- |
| Šablony nelze načíst                 | Migrace, správný Supabase projekt a účet v `admin_users`    |
| Lokální API connection refused       | `systemctl status dipistav-mail` a journalctl               |
| Veřejné API vrací HTML               | nginx location `/api/admin-mail/` ve skutečném HTTPS bloku  |
| Veřejné API vrací 502                | Mail služba a lokální port 3101                             |
| Veřejné API vrací 401 bez přihlášení | Očekávaná ochrana; přihlas se přes administraci             |
| SMTP odmítá odeslání                 | Povolený transport z VPS, WebSMTP uživatel/heslo, TLS a SPF |
| Web používá mock data                | `VITE_ENABLE_MOCKS=false` před buildem a nový upload        |
| Objednávky/doprava nefungují         | Supabase `order-api`, jeho logy a Mapy klíč                 |

## Ověřené podklady

- [NodeSource: instalace systémového Node.js](https://github.com/nodesource/distributions/blob/master/DEV_README.md)
- [nginx: proxy_pass a zachování URI](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)
- [WebSMTP Českého hostingu](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/#websmtp)
- [Certbot: nginx a HTTPS](https://certbot.eff.org/instructions?os=snap&ws=nginx) — aktuální doporučená instalace upstreamu je přes snap; tento Ubuntu postup používá distribuční balíčky apt.

Příkazy jsou připravené podle současného projektu a uvedených předpokladů.
Na konkrétním VPS nebyly v této relaci vykonány.
