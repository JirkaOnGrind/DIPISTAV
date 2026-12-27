# Ochrana osobních údajů v provozu

## Měsíční kontrola

V SQL Editoru v Supabase lze vypsat kandidáty bez jmen a e-mailů. Dotaz pouze čte. Čas poslední aktualizace záznamu je pomůcka pro výběr, datum poslední komunikace ověřte v poště. Tříletá hranice u objednávek slouží k vyhledání kandidátů ke kontrole.

```sql
select reference, flow, updated_at, deleted_at
from public.entries
where (flow = 'pergola_inquiry' and updated_at <= now() - interval '12 months')
or (
  flow = 'order'
  and updated_at <= now() - interval '3 years'
  and (status = 'done' or deleted_at is not null)
)
order by updated_at;
```

1. U poptávek a dotazů prověřte záznamy 12 měsíců po poslední komunikaci. Projděte také kontaktní schránku, protože kontaktní formulář ukládá zprávy do pošty.
2. U objednávek ověřte stav vyřízení, reklamace, spory a potřebné účetní nebo daňové doklady. Ponechte údaje nutné po dobu, kterou vyžaduje jejich účel.
3. Schválené nepotřebné údaje vymažte nebo nevratně anonymizujte ve všech provozních kopiích, včetně pošty a exportů. U záloh ověřte lhůtu rotace. Pokud se obnoví záloha se smazanými údaji, znovu uplatněte provedené výmazy. Přesun do koše v administraci položku pouze označuje.
4. Zaznamenejte datum kontroly, rozsah a počty odstraněných záznamů.

## Newsletter

Pokladna ukládá zvlášť e-mail, čas, verzi a text souhlasu. Prázdné políčko při další objednávce je ponecháním stávající volby. Na žádost o odhlášení nastavte `revoked_at` u příslušného e-mailu v tabulce `newsletter_subscriptions` a vyřaďte adresu i ze seznamu u služby pro rozesílku. Aktivní seznam tvoří pouze záznamy bez `revoked_at`. Při rozesílce používejte aktuální stav a v každém sdělení uveďte funkční bezplatný způsob odhlášení. Záznamy o odhlášení kontrolujte spolu s ostatními údaji a ponechávejte je jen po dobu nutnou k doložení volby a zabránění další rozesílce.

Rozesílka ani potvrzovací e-mail nejsou součástí pokladny. Před první kampaní ověřte způsob potvrzení adresy a odhlášení u poskytovatele rozesílky. Zkontrolujte také skutečného poskytovatele hostingu, pošty a region Supabase, případná předání mimo EHP a nastavení Google před aktivací Google Analytics 4.

Změny nasazujte v pořadí databázová migrace, funkce `order-api`, web. Po nasazení ověřte objednávku v testovacím prostředí s volitelným souhlasem i bez něj. Supabase má platný souhlas evidovat jen v prvním případě.
