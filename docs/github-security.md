# Kontroly před nahráním na GitHub

Workflow [Gitleaks](../.github/workflows/gitleaks.yml) kontroluje historii i obsah
checkoutu při pushi a u pull requestů. Ke spuštění stačí oprávnění pro čtení
repozitáře. Výstup maskuje nalezené hodnoty. Jediná projektová výjimka v
[konfiguraci](../.gitleaks.toml) odpovídá přesné hodnotě klíče pro rozepsanou
poptávku a cestě k souboru, který ho definuje.

Lokálně spusť po výběru souborů ke commitu:

```powershell
git diff --cached --name-status
gitleaks git --staged --config .gitleaks.toml --redact=100 --ignore-gitleaks-allow .
gitleaks git --log-opts="--all" --config .gitleaks.toml --redact=100 --ignore-gitleaks-allow .
npm audit
composer --working-dir=hosting audit --locked
```

Lokální konfiguraci udržuj v ignorovaných souborech. Pro předání konfigurace
slouží soubory `.env.example`. Produkční klíče patří do nastavení Supabase nebo
do soukromé složky hostingu mimo webový kořen.

Před produkčním nasazením aplikuj migraci oprávnění, ověř seznam
`public.admin_users` a nasaď objednávkovou Edge Function. Postup je v
[dokumentaci k nasazení](production-deployment.md).

Veřejné objednávkové API potřebuje provozní omezení četnosti požadavků pro
odesílání formulářů i volání ARES a Mapy.com. Časové limity a maximální velikost
požadavku omezují náklady jednoho volání. Opakovaná volání mohou stále čerpat
kvótu a vyvolávat nevyžádané e-maily.
