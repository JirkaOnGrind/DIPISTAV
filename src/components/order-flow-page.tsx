import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, MapPinned, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteShell } from "@/components/site-shell";
import { CustomerDetailsForm, type CustomerFormState } from "@/components/customer-details-form";
import { displayQuantityUnitLabel, visibleVariantDetails, useCart } from "@/lib/cart";
import { submitEntry, type SubmissionResult } from "@/lib/order-api";
import {
  cartItemsForOrder,
  isMoravianPostcode,
  readPergolaInquiry,
  type FlowType,
  type ShippingQuote,
} from "@/lib/order-system";
import {
  DEFAULT_PERGOLA,
  PERGOLA_MODELS,
  ROOF_COLORS,
  WOOD_PAINTS,
  quotePergola,
} from "@/lib/pergola";
import { formatCurrency } from "@/lib/site";

const EMPTY_CUSTOMER_FORM: CustomerFormState = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  street: "",
  city: "",
  postcode: "",
  isBusiness: false,
  company: { ico: "", dic: "", companyName: "", billingAddress: "" },
  fulfillment: "delivery",
  payment: "cash",
};

export function OrderFlowPage({ flow }: { flow: FlowType }) {
  const cart = useCart();
  const items = useMemo(() => cartItemsForOrder(cart.items), [cart.items]);
  const cartValue = items.reduce((total, item) => total + item.totalPrice, 0);
  const [shipping, setShipping] = useState<ShippingQuote | null>(null);
  const [submitted, setSubmitted] = useState<SubmissionResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const pergola = useMemo(
    () =>
      (typeof window === "undefined" ? DEFAULT_PERGOLA : readPergolaInquiry()) ?? DEFAULT_PERGOLA,
    [],
  );
  const [customer, setCustomer] = useState<CustomerFormState>(() => ({
    ...EMPTY_CUSTOMER_FORM,
    fulfillment: flow === "pergola_inquiry" && !pergola.delivery ? "pickup" : "delivery",
  }));
  const pergolaQuote = quotePergola(pergola);
  const isInquiry = flow === "pergola_inquiry";
  const shippingPrice = customer.fulfillment === "pickup" ? 0 : (shipping?.price ?? 0);
  const grandTotal = cartValue + shippingPrice;
  const blocked =
    isInquiry && customer.fulfillment === "delivery" && isMoravianPostcode(customer.postcode);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || submitting) return;
    if (customer.fulfillment === "delivery" && !shipping) {
      setSubmitError("Počkejte prosím na dokončení výpočtu dopravy.");
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    try {
      const result = await submitEntry({
        flow,
        customer,
        newsletterConsentVersion: !isInquiry && newsletterOptIn ? "checkout-v1" : undefined,
        cartValue,
        items,
        itemSummaries: items.map((item) => {
          const details = visibleVariantDetails(item.title, item.details, item.quantity);
          const quantity = `${item.quantity} ${displayQuantityUnitLabel(item.quantityUnitLabel)}`;
          return [item.title, quantity, ...details].join(" · ");
        }),
        pergola: isInquiry
          ? {
              config: {
                ...pergola,
                delivery: customer.fulfillment === "delivery",
                postalCode: customer.fulfillment === "delivery" ? customer.postcode : "",
              },
              title: PERGOLA_MODELS[pergola.model].cartTitle,
              estimatedTotal: pergolaQuote.total + shippingPrice,
              summaries: [
                `Typ: ${PERGOLA_MODELS[pergola.model].label}`,
                `Rozměry: ${pergola.width} × ${pergola.depth} × ${pergola.height} m`,
                `Nátěr: ${WOOD_PAINTS[pergola.wood].label}`,
                `Střecha: ${pergola.roofing ? ROOF_COLORS[pergola.roof].label : "bez zastřešení"}`,
                `Montáž: ${pergola.assembly ? "ano" : "ne"}`,
              ],
            }
          : undefined,
        website: "",
      });
      setSubmitted(result);
      if (!isInquiry) cart.clearCart();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Formulář se nepodařilo odeslat. Zkuste to prosím znovu.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <SiteShell>
        <section className="mx-auto flex min-h-[66vh] max-w-2xl items-center px-4 py-12">
          <div className="w-full rounded-3xl border border-border bg-white p-7 text-center shadow-sm sm:p-10">
            <CheckCircle2 className="mx-auto size-12 text-[color:var(--forest)]" aria-hidden />
            <h1 className="mt-5 text-3xl font-black tracking-tight">
              {isInquiry ? "Poptávka byla odeslána" : "Objednávka byla odeslána"}
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-muted-foreground">Brzy se vám ozveme.</p>
            <Button asChild className="mt-6">
              <Link to="/">Zpět na úvod</Link>
            </Button>
          </div>
        </section>
      </SiteShell>
    );
  }

  return (
    <SiteShell productDetail>
      <section className="bg-muted/35">
        <div className="mx-auto max-w-7xl px-4 py-6 lg:py-8">
          <Link
            to={isInquiry ? "/category/$id/" : "/"}
            params={isInquiry ? { id: "pergoly" } : undefined}
            className="inline-flex items-center gap-2 text-sm font-bold text-[color:var(--forest)]"
          >
            <ArrowLeft className="size-4" aria-hidden />{" "}
            {isInquiry ? "Zpět ke konfiguraci" : "Pokračovat v nákupu"}
          </Link>
          <div className="mt-3">
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              {isInquiry ? "Nezávazná poptávka pergoly" : "Dokončení objednávky"}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {isInquiry
                ? "Vyplňte kontaktní údaje. Do 48 hodin se ozveme s návrhem a orientační cenou."
                : "Zkontrolujte údaje, dopravu a způsob platby při převzetí."}
            </p>
          </div>

          <form
            onSubmit={submit}
            className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_370px]"
          >
            <CustomerDetailsForm
              flow={flow}
              value={customer}
              onChange={setCustomer}
              cartValue={cartValue}
              onShippingQuote={setShipping}
            />

            <aside className="rounded-3xl border border-border bg-white p-5 shadow-sm lg:sticky lg:top-24">
              <h2 className="text-xl font-black">
                {isInquiry ? "Vaše pergola" : "Shrnutí objednávky"}
              </h2>
              <div className="mt-4 flex flex-col gap-3">
                {isInquiry ? (
                  <>
                    <div className="rounded-2xl bg-muted/60 p-4">
                      <div className="font-black">{PERGOLA_MODELS[pergola.model].label}</div>
                      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                        <dt className="text-muted-foreground">Rozměr</dt>
                        <dd className="font-bold">
                          {pergola.width} × {pergola.depth} × {pergola.height} m
                        </dd>
                        <dt className="text-muted-foreground">Nátěr</dt>
                        <dd className="font-bold">{WOOD_PAINTS[pergola.wood].label}</dd>
                        <dt className="text-muted-foreground">Střecha</dt>
                        <dd className="font-bold">
                          {pergola.roofing ? ROOF_COLORS[pergola.roof].label : "Bez zastřešení"}
                        </dd>
                      </dl>
                    </div>
                    <div className="flex items-end justify-between gap-4 border-t border-border pt-4 lg:gap-2">
                      <span className="text-sm text-muted-foreground lg:whitespace-nowrap lg:text-xs">
                        {customer.fulfillment === "delivery" && shipping
                          ? "Orientační cena včetně dopravy"
                          : "Orientační cena bez dopravy"}
                      </span>
                      <strong className="shrink-0 whitespace-nowrap text-2xl text-[color:var(--forest)] lg:text-xl">
                        {formatCurrency(pergolaQuote.total + shippingPrice)}
                      </strong>
                    </div>
                  </>
                ) : items.length > 0 ? (
                  items.map((item) => (
                    <article key={item.id} className="border-b border-border pb-3 last:border-0">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-black">{item.title}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {visibleVariantDetails(item.title, item.details, item.quantity).join(
                              " · ",
                            ) ||
                              `${item.quantity} ${displayQuantityUnitLabel(
                                item.quantityUnitLabel,
                              )}`}
                          </p>
                        </div>
                        <strong className="whitespace-nowrap">
                          {formatCurrency(item.totalPrice)}
                        </strong>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
                    Košík je prázdný. Přidejte nejprve řezivo nebo palivo.
                  </div>
                )}
              </div>

              {customer.fulfillment === "delivery" && shipping ? (
                <div className="mt-4 rounded-2xl bg-[color:var(--forest)] p-4 text-white">
                  <div className="flex items-center gap-2 font-black">
                    <MapPinned className="size-4" /> Výpočet dopravy
                  </div>
                  <p className="mt-2 text-sm text-white/75">
                    Všesulov → PSČ {shipping.destinationPostcode}
                  </p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <span className="text-sm">2 × {shipping.oneWayKm} km × 35 Kč</span>
                    <strong className="text-xl">{formatCurrency(shipping.price)}</strong>
                  </div>
                  {shipping.freeShippingApplied ? (
                    <p className="mt-2 text-xs text-white/60">
                      Běžná cena {formatCurrency(shipping.calculatedPrice ?? 0)}, doprava zdarma
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!isInquiry ? (
                <div className="mt-4 flex items-end justify-between gap-4 border-t border-border pt-4">
                  <span className="font-bold">Celkem</span>
                  <strong className="text-3xl text-[color:var(--forest)]">
                    {formatCurrency(grandTotal)}
                  </strong>
                </div>
              ) : null}

              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Jak zpracováváme vaše údaje, najdete na stránce{" "}
                <Link
                  to="/ochrana-osobnich-udaju/"
                  target="_blank"
                  rel="noopener"
                  className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
                >
                  Ochrana osobních údajů
                </Link>
                .
              </p>
              {!isInquiry ? (
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm leading-relaxed">
                  <input
                    type="checkbox"
                    checked={newsletterOptIn}
                    onChange={(event) => setNewsletterOptIn(event.target.checked)}
                    className="mt-1 size-4 shrink-0 accent-[color:var(--forest)]"
                  />
                  Souhlasím se zasíláním novinek a nabídek DIPISTAV na uvedený e-mail. Souhlas můžu
                  kdykoli odvolat.
                </label>
              ) : null}
              {!isInquiry ? (
                <p id="order-terms" className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Odesláním objednávky potvrzuji, že jsem se seznámil(a) s{" "}
                  <Link
                    to="/obchodni-podminky/"
                    target="_blank"
                    rel="noopener"
                    className="font-semibold text-[color:var(--forest)] underline underline-offset-2"
                  >
                    obchodními podmínkami
                    <span className="sr-only"> (otevře se na nové kartě)</span>
                  </Link>{" "}
                  webu https://dipistav.cz včetně poučení o právu odstoupit od smlouvy a že s nimi
                  souhlasím.
                </p>
              ) : null}
              <Button
                type="submit"
                aria-describedby={isInquiry ? undefined : "order-terms"}
                className="mt-5 h-auto min-h-12 w-full whitespace-normal text-center"
                disabled={
                  submitting ||
                  blocked ||
                  (!isInquiry && items.length === 0) ||
                  (customer.fulfillment === "delivery" && !shipping)
                }
              >
                <PackageCheck data-icon="inline-start" />{" "}
                {submitting
                  ? "Odesílám…"
                  : isInquiry
                    ? "Odeslat poptávku"
                    : "Objednávka zavazující k platbě"}
              </Button>
              {submitError ? (
                <p
                  className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive"
                  role="alert"
                >
                  {submitError}
                </p>
              ) : null}
            </aside>
          </form>
        </div>
      </section>
    </SiteShell>
  );
}
