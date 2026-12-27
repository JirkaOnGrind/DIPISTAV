import type { AdminEntry } from "@/lib/order-system";
import { formatCurrency } from "@/lib/site";

export type MailTemplate = {
  id: string;
  name: string;
  subject: string;
  body: string;
  flow: "all" | "order" | "pergola_inquiry";
  updated_at?: string;
};

export type EntryMessage = {
  id: string;
  entry_id: string;
  request_id: string;
  recipient: string;
  subject: string;
  body: string;
  author_email: string;
  created_at: string;
  status: "sending" | "accepted" | "failed" | "unknown";
  attachments?: Array<{ name: string; size: number; contentType: string; sha256: string }>;
};

export const MAIL_VARIABLES = [
  ["zakaznik", "Jméno zákazníka"],
  ["cislo", "Číslo záznamu"],
  ["predmet", "Předmět záznamu"],
  ["polozky", "Položky / konfigurace"],
  ["cena", "Celková cena"],
  ["adresa", "Adresa zákazníka"],
  ["telefon", "Telefon"],
  ["email", "E-mail zákazníka"],
  ["podpis", "Podpis DIPISTAV"],
] as const;

// These IDs also identify the initial shared templates in the database migration.
export const DEFAULT_MAIL_TEMPLATES: MailTemplate[] = [
  {
    id: "9e8f6720-4b8a-4b49-a386-261011000001",
    name: "Přijetí objednávky",
    flow: "order",
    subject: "Potvrzení objednávky: {{predmet}} · DIPISTAV",
    body: "Dobrý den,\n\nděkujeme za vaši objednávku. Přijali jsme ji a domluvíme s vámi další postup.\n\nVaše objednávka: {{predmet}}\n\nObjednané položky:\n{{polozky}}\n\nCelková cena: {{cena}}\n\nPokud chcete něco upravit nebo doplnit, stačí odpovědět na tento e-mail.\n\nPřejeme hezký den,\n{{podpis}}",
  },
  {
    id: "9e8f6720-4b8a-4b49-a386-261011000002",
    name: "Poptávka pergoly",
    flow: "pergola_inquiry",
    subject: "Vaše poptávka: {{predmet}} · DIPISTAV",
    body: "Dobrý den,\n\nděkujeme za váš zájem o pergolu od DIPISTAV. Pro přípravu nabídky vycházíme z této konfigurace:\n\n{{predmet}}\n{{polozky}}\n\nKdy byste chtěli pergolu realizovat? V odpovědi nám můžete poslat také fotografie místa, kde bude stát. Pomohou nám při přípravě nabídky.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}",
  },
  {
    id: "9e8f6720-4b8a-4b49-a386-261011000003",
    name: "Domluva dalšího postupu",
    flow: "all",
    subject: "Další postup: {{predmet}} · DIPISTAV",
    body: "Dobrý den,\n\nozýváme se vám k tématu „{{predmet}}“. Rádi bychom s vámi domluvili další postup.\n\nKdy se vám hodí krátký telefonát? Pokud vám více vyhovuje e-mail, napište nám rovnou v odpovědi.\n\nDěkujeme a přejeme hezký den,\n{{podpis}}",
  },
];

// Product summaries start with the product name, followed by middle-dot details.
export function mailEntryTitle(entry: Pick<AdminEntry, "flow" | "title" | "items">) {
  const names = [
    ...new Set(entry.items.map((item) => item.split(" · ")[0].trim()).filter(Boolean)),
  ];
  const title = entry.flow === "pergola_inquiry" ? entry.title : names.join(", ") || entry.title;
  const clean = title.replace(/[\r\n\0]+/g, " ").trim() || "Vaše objednávka";
  return Array.from(clean).length > 120
    ? Array.from(clean).slice(0, 117).join("").trimEnd() + "…"
    : clean;
}

export function renderMailTemplate(
  template: Pick<MailTemplate, "subject" | "body">,
  entry: AdminEntry,
) {
  const values: Record<string, string> = {
    zakaznik: entry.customerName,
    cislo: entry.id,
    predmet: mailEntryTitle(entry),
    polozky: entry.items.map((item) => `• ${item}`).join("\n"),
    cena: entry.total == null ? "bude upřesněna v nabídce" : formatCurrency(entry.total),
    adresa: entry.address,
    telefon: entry.phone,
    email: entry.email,
    podpis: "Tým DIPISTAV\ninfo@dipistav.cz",
  };
  const replace = (value: string, subject: boolean) =>
    value.replace(/\{\{\s*(\w+)\s*\}\}/g, (token, key: string) => {
      const replacement = values[key];
      return replacement == null
        ? token
        : subject
          ? replacement.replace(/[\r\n]+/g, " · ")
          : replacement;
    });
  return { subject: replace(template.subject, true), body: replace(template.body, false) };
}

export function mailValidationError(subject: string, body: string) {
  if (!subject.trim() || !body.trim()) return "Vyplňte předmět i text zprávy.";
  if (/[\r\n\0]/.test(subject)) return "Předmět musí být na jednom řádku.";
  if (subject.length > 200 || body.length > 20_000)
    return "Předmět může mít nejvýše 200 znaků a zpráva 20 000 znaků.";
  if (/\{\{[^{}]*\}\}/.test(subject + body))
    return "Ve zprávě zůstala nedoplněná proměnná. Nahraďte ji skutečným textem.";
  return "";
}
