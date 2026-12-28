import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CartProvider } from "@/lib/cart";
import { calculateCustomTimberQuote } from "@/lib/custom-timber-pricing";
import { CUSTOM_TIMBER_DEFAULTS, CustomConfigurator } from "@/components/custom-configurator";

describe("custom timber calculator defaults", () => {
  it("opens with a realistic construction beam instead of a 100 mm cube", () => {
    expect(CUSTOM_TIMBER_DEFAULTS).toEqual({ width: 120, height: 120, length: 4000 });

    const quote = calculateCustomTimberQuote(
      "Smrk",
      CUSTOM_TIMBER_DEFAULTS.width,
      CUSTOM_TIMBER_DEFAULTS.height,
      CUSTOM_TIMBER_DEFAULTS.length,
      1,
    );
    expect(quote.volumeM3).toBeCloseTo(0.0576);
    expect(quote.totalPrice).toBeGreaterThan(11);

    const markup = renderToStaticMarkup(
      <CartProvider>
        <CustomConfigurator />
      </CartProvider>,
    );

    expect(markup).toContain("120");
    expect(markup).toContain("4000");
    expect(markup).toContain("Ukázka rozměru");
    expect(markup).not.toContain("Náhled");
    expect(markup).not.toContain("0,001");
  });
});
