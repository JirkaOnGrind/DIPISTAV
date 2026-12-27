# DIPISTAV: nasazení na VPS a pošta Českého hostingu

Pro kompletní první spuštění včetně instalace, účtu, přenosu souborů a HTTPS
použít [přesný návod krok za krokem](vps-spusteni-krok-za-krokem.md).

Uživatel potvrdil VPS / vlastní server. Příklad níže předpokládá Linux,
systemd, nginx a dostupný Node.js 22+. Pokud VPS používá Apache nebo jinou
správu procesů, převzít stejné cesty API a přizpůsobit konfiguraci serveru.
Konfigurace je připravená jako návod; na VPS zatím nebyla provedena.

## 1. Šablony a historie v databázi

Na počítači v projektu spustit:

```powershell
npm ci
npm run supabase:login
npm run supabase:link
npx supabase db push --dry-run
npm run supabase:db:push
```

Dry-run zkontrolovat před skutečným push. Nové tabulky přidává migrace
`202610110001_admin_mail.sql`. Kontrolní SQL a postup při chybách jsou v
`docs/cesky-hosting-deployment.md`. Bez této migrace nebudou fungovat šablony
ani historie. Nasazení této migrace nebylo z aktuální relace vzdáleně ověřeno.

## 2. Sestavení webu na počítači

Ve frontendovém `.env.local` nastavit správný Supabase projekt a veřejný klíč:

```dotenv
VITE_SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
VITE_SUPABASE_ANON_KEY=SKUTECNY_VEREJNY_KLIC
VITE_ENABLE_MOCKS=false
```

```powershell
npm run build
```

Přes SFTP nahrát obsah `dist/client` do `/var/www/dipistav` na VPS. Tato cesta
je zvolená pro příklad; pokud má VPS existující document root, použít jeho
cestu a změnit níže nginx `root`. Zálohovat dosavadní web. Při aktualizaci
nahrát nejdříve assety a až potom HTML.

Samostatně do neveřejné složky `/srv/dipistav` nahrát:

- `package.json` a `package-lock.json`;
- složku `server`, včetně `admin-mail.mjs` a `.env.example`.

Použít aktuální lokální soubory; jejich přítomnost na vzdálené Git větvi nebyla
ověřena. Node server ani tajné konfigurační soubory nepatří do veřejného
document root.

## 3. Nastavení soukromé služby

Následující příkazy jsou určené pro SSH shell na VPS, nikoli pro lokální
PowerShell. Zvolený neprivilegovaný účet `dipistav` musí na serveru existovat
a mít potřebný přístup k `/srv/dipistav`. Použít stávající aplikační účet,
pokud je už zavedený; názvy níže potom upravit.

Pod aplikačním účtem:

```sh
cd /srv/dipistav
node --version
npm ci --omit=dev
cp server/.env.example server/.env
chmod 600 server/.env
```

V `server/.env` na VPS nastavit:

```dotenv
SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SKUTECNY_NEVEŘEJNY_SERVEROVY_KLIC
ADMIN_MAIL_ORIGIN=https://dipistav.cz
ADMIN_MAIL_PORT=3101

SMTP_HOST=websmtp.cesky-hosting.cz
SMTP_PORT=25
SMTP_USER=dipistav.cz
SMTP_PASSWORD=SAMOSTATNE_HESLO_WEBSMTP
```

`ADMIN_MAIL_ORIGIN` nastavit přesně podle skutečné adresy webu. Pokud je hlavní
adresa `https://www.dipistav.cz`, uvést ji i zde a druhou adresu přesměrovat.
Service-role klíč se získá z nastavení Supabase projektu; je soukromý a slouží
jen této serverové službě. Nikdy ho nevkládat do frontendového `VITE_*` klíče.

WebSMTP aktivovat v klientské sekci Českého hostingu ve správě domény →
Webserver a nastavit samostatné heslo. Schránku `objednavka@dipistav.cz`
založit/ověřit v části E-maily.

**Před použitím těchto SMTP hodnot z VPS potvrdit u poskytovatele přístup
z konkrétního VPS a podporu STARTTLS s ověřitelným certifikátem.** WebSMTP
je v jeho veřejné dokumentaci popsané pro PHP aplikace. V naší službě se
STARTTLS vyžaduje; při nepodporovaném transportu vyžádat jiný schválený relay,
nikoli vypínat ověřování TLS. Běžný `smtp.cesky-hosting.cz` není podle
poskytovatele určen webovým aplikacím.

Při prvním ověření lze pod aplikačním účtem spustit:

```sh
npm run admin-mail:start
```

Služba musí oznámit poslouchání na loopbacku a nastavené SMTP. Samotná hláška
potvrzuje přítomnost konfigurace, ne spojení s SMTP ani doručení. Ukončit přes
Ctrl+C před spuštěním trvalé systemd jednotky.

## 4. Trvalý běh pod systemd

Zjistit cestu k Node pomocí `command -v node`. Příklad počítá s `/usr/bin/node`.
V `/etc/systemd/system/dipistav-mail.service` vytvořit pod správcovským účtem:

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

Příklad předpokládá systémovou instalaci Node a soubory pod `/srv`, nikoli
Node instalovaný v soukromém `/home` přes nvm. K tomu by bylo nutné jednotku
přizpůsobit, protože `ProtectHome=true` přístup do home adresářů omezuje.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now dipistav-mail
sudo systemctl status dipistav-mail
```

Při chybě:

```sh
sudo journalctl -u dipistav-mail -n 50 --no-pager
```

## 5. nginx: statický web a API na stejné doméně

V existujícím HTTPS `server` bloku pro doménu zachovat funkční certifikát,
doménu a ostatní nastavení. Sloučit následující konfiguraci, nepřidávat druhý
konkurenční `location /`:

```nginx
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
```

`proxy_pass` je záměrně bez koncového lomítka, aby služba dostala celou cestu
`/api/admin-mail/status` nebo `/api/admin-mail/send`. Port 3101 zůstává
neveřejný; služba naslouchá jen na `127.0.0.1`.

```sh
sudo nginx -t
sudo systemctl reload nginx
```

Reload provést jen tehdy, když `nginx -t` projde. Pokud HTTPS ještě není
nastavené, aktivovat certifikát pro skutečnou doménu podle konfigurace svého
VPS. Pokud doména míří jinam, změnit pouze potřebné webové A/AAAA záznamy
podle skutečné IP VPS; MX pro poštu Českého hostingu zachovat.

## 6. Ověření

1. Otevřít přímo HTTPS `/administrace`. Přihlásit skutečný admin účet;
   vývojový náhled se v produkci nemá nabízet.
2. Zkontrolovat načtení šablon, uložit změnu a obnovit stránku.
3. U záznamu vybrat šablonu a stisknout Použít. Ověřit správné doplnění údajů.
4. Schválený test odeslat pouze k záznamu s kontrolovanou e-mailovou adresou;
   příjemce není volitelný a server ho načítá z databáze.
5. Ověřit přijetí zprávy, českou diakritiku, odpověď do schránky a autora/čas
   v historii. SMTP `accepted` neznamená potvrzené doručení.
6. Zkontrolovat DKIM/SPF/DMARC pro skutečný transport. SPF nevytvářet podruhé.

Přímá návštěva `/api/admin-mail/status` v nepřihlášeném prohlížeči má vrátit
JSON s chybou 401. Je to očekávaná ochrana endpointu. HTML místo JSON znamená
chybné proxy směrování; 502 znamená, že proxy nemůže dosáhnout služby.

## Zdroje a související návody

- [WebSMTP Českého hostingu](https://www.cesky-hosting.cz/napoveda/skripty-na-serveru/php-skripty/#websmtp)
- [Určení běžného SMTP](https://www.cesky-hosting.cz/napoveda/e-maily/nastaveni-postovniho-klienta/)
- `docs/cesky-hosting-deployment.md`: diagnostika šablon a varianty hostingu.
- `docs/admin-mail-deployment.md`: kontrakt API, limity a nejisté výsledky.
