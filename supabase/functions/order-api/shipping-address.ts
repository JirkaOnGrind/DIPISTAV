export type GeocodedAddress = {
  name?: string;
  zip?: string;
  type?: string;
  position?: { lon?: number; lat?: number };
  regionalStructure?: Array<{ name: string; type: string }>;
};

function normalizedName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Geocoding is fuzzy: a returned position alone does not validate an address.
export function matchesShippingAddress(
  item: GeocodedAddress,
  address: { postcode: string; city: string },
) {
  if (item.zip?.replace(/\s/g, "") !== address.postcode) return false;
  if (!address.city) return true;
  const city = normalizedName(address.city);
  return (item.regionalStructure ?? []).some((region) => {
    if (!["regional.municipality", "regional.municipality_part"].includes(region.type))
      return false;
    const name = normalizedName(region.name);
    return city === name;
  });
}
