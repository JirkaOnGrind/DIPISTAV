import { describe, expect, it } from "vitest";
import { safeMailUrl } from "./mail-content";

describe("email links", () => {
  it("preserves reset tokens, encoded redirects and mailto parameters", () => {
    for (const url of [
      "https://auth.example/verify?token=a%2Bb&type=recovery&redirect_to=https%3A%2F%2Fdipistav.cz%2Fadministrace",
      "http://example.com/path#section",
      "mailto:info@dipistav.cz?subject=Dotaz%20na%20dopravu",
    ])
      expect(safeMailUrl(url)).toBe(url);
  });

  it.each([
    "javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//example.com/verify",
    "/administrace",
    "https://example.com/\u0000reset",
    "https://example.com/a\tb",
  ])("rejects active, relative and control-character URLs: %s", (url) => {
    expect(safeMailUrl(url)).toBeUndefined();
  });
});
