import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("DIPISTAV terms of service", () => {
  it("uses the current DIPISTAV terms without leftover placeholders or Paliva DIPI contacts", () => {
    const source = readFileSync("src/routes/obchodni-podminky.tsx", "utf8");
    expect(source).toContain("https://dipistav.cz");
    expect(source).toContain("COMPANY_EMAIL");
    expect(readFileSync("src/lib/site.ts", "utf8")).toContain("info@dipistav.cz");
    expect(source).toContain("27. 12. 2026");
    expect(source).toContain("35 Kč/km");
    expect(source).toContain("zálohy předem");
    expect(source).toContain("bankovním převodem na základě vystavené faktury");
    expect(source).not.toContain("[DOPLNIT]");
    expect(source).not.toContain("palivadipi");
    expect(source).not.toContain("číslo účtu");
  });
});
