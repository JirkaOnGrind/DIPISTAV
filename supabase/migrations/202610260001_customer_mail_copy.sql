-- Refresh only unchanged starter copy; preserve templates edited in administration.
update public.email_templates
set subject = 'Potvrzení objednávky: {{predmet}} · DIPISTAV', body = E'Dobrý den,\n\nděkujeme za vaši objednávku. Přijali jsme ji a domluvíme s vámi další postup.\n\nVaše objednávka: {{predmet}}\n\nObjednané položky:\n{{polozky}}\n\nCelková cena: {{cena}}\n\nPokud chcete něco upravit nebo doplnit, stačí odpovědět na tento e-mail.\n\nPřejeme hezký den,\n{{podpis}}'
where id = '9e8f6720-4b8a-4b49-a386-261011000001'
  and subject = 'Vaše objednávka {{cislo}} · DIPISTAV'
  and body = E'Dobrý den,\n\nděkujeme za Vaši objednávku {{cislo}}. Máme ji u nás a rádi s Vámi domluvíme další postup.\n\nPro přehled posíláme objednané položky:\n{{polozky}}\n\nCelkem: {{cena}}\n\nPokud byste chtěli cokoli upravit nebo doplnit, stačí odpovědět na tento e-mail.\n\nPřejeme hezký den,\n{{podpis}}';

update public.email_templates
set subject = 'Vaše poptávka: {{predmet}} · DIPISTAV', body = E'Dobrý den,\n\nděkujeme za váš zájem o pergolu od DIPISTAV. Pro přípravu nabídky vycházíme z této konfigurace:\n\n{{predmet}}\n{{polozky}}\n\nKdy byste chtěli pergolu realizovat? V odpovědi nám můžete poslat také fotografie místa, kde bude stát. Pomohou nám při přípravě nabídky.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}'
where id = '9e8f6720-4b8a-4b49-a386-261011000002'
  and subject = 'Vaše pergola · {{cislo}}'
  and body = E'Dobrý den,\n\nděkujeme, že jste se na nás obrátili s poptávkou pergoly. Vycházíme z této konfigurace:\n\n{{predmet}}\n{{polozky}}\n\nMáte už představu, kdy byste chtěli pergolu realizovat? Pomohou nám také fotografie místa, které můžete poslat v odpovědi na tento e-mail.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}';

update public.email_templates
set subject = 'Další postup: {{predmet}} · DIPISTAV', body = E'Dobrý den,\n\nozýváme se vám k tématu „{{predmet}}“. Rádi bychom s vámi domluvili další postup.\n\nKdy se vám hodí krátký telefonát? Pokud vám více vyhovuje e-mail, napište nám rovnou v odpovědi.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}'
where id = '9e8f6720-4b8a-4b49-a386-261011000003'
  and subject = 'Domluva k {{cislo}} · DIPISTAV'
  and body = E'Dobrý den,\n\nozýváme se Vám ohledně {{cislo}} ({{predmet}}). Rádi bychom s Vámi domluvili další postup.\n\nKdy se Vám hodí krátce si zavolat? Případně nám potřebné informace napište rovnou do odpovědi.\n\nDěkujeme,\n{{podpis}}';
