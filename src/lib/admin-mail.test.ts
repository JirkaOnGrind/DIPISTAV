import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAIL_TEMPLATES,
  mailEntryTitle,
  mailValidationError,
  renderMailTemplate,
} from "./admin-mail";
import { MOCK_ADMIN_ENTRIES } from "./order-system";

describe("customer reply templates", () => {
  it("fills real entry values and leaves no unresolved placeholders in starter templates", () => {
    for (const entry of MOCK_ADMIN_ENTRIES) {
      for (const template of DEFAULT_MAIL_TEMPLATES.filter(
        (item) => item.flow === "all" || item.flow === entry.flow,
      )) {
        const reply = renderMailTemplate(template, entry);
        expect(reply.subject).toContain(mailEntryTitle(entry));
        expect(reply.subject).not.toContain(entry.id);
        expect(reply.body).not.toContain(entry.id);
        expect(reply.body).toContain("Dobrý den,");
        expect(reply.body).toContain("info@dipistav.cz");
        expect(mailValidationError(reply.subject, reply.body)).toBe("");
      }
    }
  });

  it("names products without repeating variants and keeps the pergola model", () => {
    const entry = {
      ...MOCK_ADMIN_ENTRIES[0],
      items: ["Trámy · 10 ks · 100 × 100 mm", "Trámy · 5 ks", "Prkna · 20 ks"],
    };
    expect(mailEntryTitle(entry)).toBe("Trámy, Prkna");
    expect(mailEntryTitle(MOCK_ADMIN_ENTRIES[1])).toBe(MOCK_ADMIN_ENTRIES[1].title);
    expect(mailEntryTitle({ ...entry, items: [] })).toBe(entry.title);
    expect(mailEntryTitle({ ...entry, items: ["Ž".repeat(200)] })).toHaveLength(118);
    expect(mailEntryTitle({ ...entry, items: ["Trámy\r\nBcc: test"] })).not.toMatch(/[\r\n]/);
  });

  it("does not invent a price for a pergola inquiry", () => {
    const result = renderMailTemplate(
      { subject: "{{cislo}}", body: "{{cena}}" },
      MOCK_ADMIN_ENTRIES[1],
    );
    expect(result.body).toBe("bude upřesněna v nabídce");
  });

  it("replaces each variable once, so customer content is not interpreted as template code", () => {
    const entry = { ...MOCK_ADMIN_ENTRIES[0], customerName: "Jan {{podpis}}" };
    expect(
      renderMailTemplate({ subject: "{{ zakaznik }}", body: "{{zakaznik}}" }, entry).body,
    ).toBe("Jan {{podpis}}");
  });

  it("sanitizes multi-line values inserted into subjects while preserving body paragraphs", () => {
    const result = renderMailTemplate(
      { subject: "{{polozky}}", body: "{{polozky}}" },
      MOCK_ADMIN_ENTRIES[0],
    );
    expect(result.subject).not.toMatch(/[\r\n]/);
    expect(result.body).toContain("\n");
  });

  it("does not reuse the previous customer's name", () => {
    const template = { subject: "{{cislo}}", body: "{{zakaznik}} / {{email}}" };
    const first = renderMailTemplate(template, MOCK_ADMIN_ENTRIES[0]);
    const second = renderMailTemplate(template, MOCK_ADMIN_ENTRIES[1]);
    expect(first.body).toContain("Jan Novák");
    expect(second.body).toContain("Petra Svobodová");
    expect(second.body).not.toContain("Jan Novák");
    expect(template.body).toBe("{{zakaznik}} / {{email}}");
  });

  it("rejects empty replies, header injection, unknown variables and excessive length", () => {
    expect(mailValidationError("", "Text")).not.toBe("");
    expect(mailValidationError("Subject\r\nBcc: victim@example.com", "Text")).not.toBe("");
    expect(mailValidationError("Subject", "{{neznama}}")).not.toBe("");
    expect(mailValidationError("S".repeat(201), "Text")).not.toBe("");
    expect(mailValidationError("Subject", "T".repeat(20001))).not.toBe("");
    expect(mailValidationError("Poptávka pergoly", "Dobrý den,\n\nděkujeme.\nTým DIPISTAV")).toBe(
      "",
    );
  });
});
