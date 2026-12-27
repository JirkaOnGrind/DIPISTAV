import { useState } from "react";
import { MapPinned, Truck } from "lucide-react";
import { formatCurrency } from "@/lib/site";

import { useShippingQuote } from "@/hooks/use-shipping-quote";
import { isValidPostcode, normalizePostcode } from "@/lib/order-system";

export function ShippingCalculator() {
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const completeAddress = Boolean(street.trim() && city.trim() && isValidPostcode(postcode));
  const shipping = useShippingQuote(
    submitted && completeAddress
      ? { flow: "order", street: street.trim(), city: city.trim(), postcode, cartValue: 0 }
      : null,
  );
  const { quote } = shipping;
  const error =
    shipping.error ||
    (submitted && !completeAddress
      ? !street.trim() || !city.trim()
        ? "Vyplňte ulici a číslo domu, město a PSČ."
        : "Zadejte platné PSČ ve formátu 12345."
      : "");

  return (
    <div className="shipping-address-calculator rounded-2xl border border-border/40 bg-white p-3.5 shadow-sm sm:rounded-3xl sm:border-[#A86D38]/20 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5F2E9] text-[#A86D38]">
          <Truck className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-xl font-black tracking-tight text-[#1E293B]">
            Cena dopravy na vaši adresu
          </h3>
        </div>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (submitted && completeAddress) shipping.refresh();
        }}
        className="shipping-address-form mt-5 grid gap-3 sm:grid-cols-2"
      >
        <label className="shipping-address-street flex min-w-0 flex-col gap-1 text-xs font-bold text-[#1E293B] sm:col-span-2">
          Ulice a číslo domu
          <input
            required
            autoComplete="shipping address-line1"
            maxLength={200}
            placeholder="Např. Dlouhá 123"
            value={street}
            aria-invalid={submitted && !street.trim()}
            onChange={(event) => {
              setStreet(event.target.value);
              setSubmitted(false);
            }}
            className="w-full rounded-2xl border border-[#A86D38]/20 bg-[#F5F2E9]/60 px-4 py-3 text-sm font-semibold text-[#1E293B] outline-none transition focus:border-[#A86D38] focus:bg-white focus:ring-2 focus:ring-[#A86D38]/15"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-bold text-[#1E293B]">
          Město / obec
          <input
            required
            autoComplete="shipping address-level2"
            maxLength={120}
            placeholder="Např. Rakovník"
            value={city}
            aria-invalid={submitted && !city.trim()}
            onChange={(event) => {
              setCity(event.target.value);
              setSubmitted(false);
            }}
            className="w-full rounded-2xl border border-[#A86D38]/20 bg-[#F5F2E9]/60 px-4 py-3 text-sm font-semibold text-[#1E293B] outline-none transition focus:border-[#A86D38] focus:bg-white focus:ring-2 focus:ring-[#A86D38]/15"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-bold text-[#1E293B]">
          PSČ
          <input
            required
            inputMode="numeric"
            autoComplete="shipping postal-code"
            placeholder="Např. 27034"
            aria-label="PSČ pro výpočet dopravy"
            aria-invalid={submitted && !isValidPostcode(postcode)}
            value={postcode}
            onChange={(event) => {
              setPostcode(normalizePostcode(event.target.value));
              setSubmitted(false);
            }}
            className="w-full rounded-2xl border border-[#A86D38]/20 bg-[#F5F2E9]/60 px-4 py-3 text-sm font-semibold text-[#1E293B] outline-none transition focus:border-[#A86D38] focus:bg-white focus:ring-2 focus:ring-[#A86D38]/15 sm:flex-1"
          />
        </label>
        <button
          type="submit"
          disabled={shipping.loading}
          className="inline-flex items-center justify-center rounded-2xl bg-[#A86D38] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#8a5528] disabled:opacity-60 sm:col-span-2"
        >
          Spočítat dopravu
        </button>
      </form>

      {shipping.loading && (
        <p className="mt-4 text-sm" role="status">
          Počítám trasu z Všesulova…
        </p>
      )}
      {error && (
        <div
          className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          role="alert"
        >
          {error}
        </div>
      )}

      {quote && (
        <div
          className="shipping-address-result mt-4 rounded-3xl border border-[#234A33]/15 bg-[#234A33] p-5 text-white"
          role="status"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                Cena dopravy
              </div>
              <div className="mt-1 text-3xl font-black tracking-tight">
                {formatCurrency(quote.price)}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white/8 px-4 py-3 text-sm text-white/90">
            <MapPinned className="h-4 w-4 shrink-0" />
            Trasa tam a zpět: {quote.roundTripKm} km × {quote.ratePerKm} Kč
          </div>

          <p className="mt-3 text-sm text-white/75">{quote.destinationAddress}</p>
        </div>
      )}
    </div>
  );
}
