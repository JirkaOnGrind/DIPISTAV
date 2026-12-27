import { describe, expect, it } from "vitest";
import {
  matchesShippingAddress,
  type GeocodedAddress,
} from "../../supabase/functions/order-api/shipping-address";

const result: GeocodedAddress = {
  zip: "270 34",
  regionalStructure: [{ name: "Všesulov", type: "regional.municipality" }],
};

describe("shipping address verification", () => {
  it("accepts matching ZIP and municipality with optional accents", () => {
    expect(matchesShippingAddress(result, { postcode: "27034", city: "Všesulov" })).toBe(true);
    expect(matchesShippingAddress(result, { postcode: "27034", city: "vsesulov" })).toBe(true);
  });
  it("rejects the old address after changing only the postcode", () => {
    expect(matchesShippingAddress(result, { postcode: "11000", city: "Všesulov" })).toBe(false);
  });
  it("rejects a different city even when the postcode matches", () => {
    expect(matchesShippingAddress(result, { postcode: "27034", city: "Praha" })).toBe(false);
  });
  it("rejects results without verifiable postal or municipal data", () => {
    expect(
      matchesShippingAddress(
        { ...result, zip: undefined },
        { postcode: "27034", city: "Všesulov" },
      ),
    ).toBe(false);
    expect(matchesShippingAddress({ zip: "27034" }, { postcode: "27034", city: "Všesulov" })).toBe(
      false,
    );
  });
  it("accepts municipal parts and numbered districts without matching unrelated names", () => {
    const prague = {
      zip: "160 00",
      regionalStructure: [
        { name: "Praha", type: "regional.municipality" },
        { name: "Praha 6", type: "regional.municipality_part" },
        { name: "Dejvice", type: "regional.municipality_part" },
      ],
    };
    for (const city of ["Praha", "Praha 6", "Dejvice"]) {
      expect(matchesShippingAddress(prague, { postcode: "16000", city })).toBe(true);
    }
    expect(matchesShippingAddress(prague, { postcode: "16000", city: "Praha-východ" })).toBe(false);
    expect(matchesShippingAddress(prague, { postcode: "16000", city: "Praha 9" })).toBe(false);
  });
});
