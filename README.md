# DIPISTAV

Web pily DIPISTAV s katalogem stavebního řeziva, konfigurátory a administrací.

## Lokální spuštění

Vyžaduje Node.js 24 a npm.

```sh
npm ci
npm run dev
npm run build
npm test -- --testTimeout=25000
```

Ukázky konfigurace jsou v souborech `.env.example`. Skutečné přístupové údaje uložte do lokálních proměnných nebo do konfigurace hostingu.

Postup pro produkci a e-mailové služby najdete v [dokumentaci k nasazení](docs/production-deployment.md). Pokud nasazujete PHP schránku, nainstalujte před sestavením také závislosti příkazem `composer install --working-dir=hosting`.
