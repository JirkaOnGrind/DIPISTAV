import { createClient } from "npm:@supabase/supabase-js@2";
import { notifySavedEntry } from "./mail-notification.ts";
import { priceOrderItem } from "./order-items.ts";
import { matchesShippingAddress, type GeocodedAddress } from "./shipping-address.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SHIPPING_ORIGIN = "Všesulov 4, 270 34 Všesulov";
const SHIPPING_ORIGIN_POSITION = { lon: 13.60768, lat: 50.04064 };
const SHIPPING_RATE_CZK_PER_KM = 35;
const FREE_SHIPPING_THRESHOLD = 100_000;
const ARES_BASE_URL = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty";
const MAPY_GEOCODING_URL = "https://api.mapy.com/v1/geocode";
const MAPY_ROUTING_URL = "https://api.mapy.com/v1/routing/route";
const MORAVIAN_POSTCODE_PATTERNS = [/^56[89]\d{2}$/, /^5[89]\d{3}$/, /^6\d{4}$/, /^7\d{4}$/];

type FlowType = "order" | "pergola_inquiry";

class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function cleanText(value: unknown, label: string, maxLength = 200) {
  if (typeof value !== "string") throw new ApiError(`${label} je povinné.`);
  const clean = value.trim();
  if (!clean) throw new ApiError(`${label} je povinné.`);
  if (clean.length > maxLength) throw new ApiError(`${label} je příliš dlouhé.`);
  return clean;
}

function optionalText(value: unknown, maxLength = 300) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function normalizePostcode(value: unknown) {
  return String(value ?? "")
    .replace(/\D/g, "")
    .slice(0, 5);
}

function isMoravianPostcode(postcode: string) {
  return MORAVIAN_POSTCODE_PATTERNS.some((pattern) => pattern.test(postcode));
}

function requireFlow(value: unknown): FlowType {
  if (value !== "order" && value !== "pergola_inquiry") {
    throw new ApiError("Neplatný typ formuláře.");
  }
  return value;
}

async function lookupCompany(icoValue: unknown) {
  const ico = String(icoValue ?? "").replace(/\D/g, "");
  if (!/^\d{8}$/.test(ico)) throw new ApiError("Zadejte platné osmimístné IČO.");

  const response = await fetch(`${ARES_BASE_URL}/${encodeURIComponent(ico)}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 404) throw new ApiError("IČO nebylo v registru ARES nalezeno.", 404);
  if (!response.ok) throw new ApiError("ARES je dočasně nedostupný. Zkuste to znovu.", 502);

  const data = (await response.json()) as {
    ico?: string;
    dic?: string;
    obchodniJmeno?: string;
    sidlo?: { textovaAdresa?: string };
  };
  if (!data.obchodniJmeno) throw new ApiError("IČO nebylo v registru ARES nalezeno.", 404);
  return {
    ico,
    dic: data.dic ?? "",
    companyName: data.obchodniJmeno,
    billingAddress: data.sidlo?.textovaAdresa ?? "",
  };
}

async function mapyRequest(url: string, params: Record<string, string>) {
  const apiKey = Deno.env.get("MAPY_API_KEY");
  if (!apiKey) throw new ApiError("Mapy API není na serveru nakonfigurované.", 503);
  const requestUrl = new URL(url);
  for (const [key, value] of Object.entries(params)) requestUrl.searchParams.set(key, value);
  requestUrl.searchParams.set("apikey", apiKey);
  const response = await fetch(requestUrl, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
    redirect: "error",
  });
  if (!response.ok) throw new ApiError("Trasu se nepodařilo načíst z Mapy.com.", 502);
  return response.json();
}

async function quoteShipping(
  flow: FlowType,
  address: { street: string; city: string; postcode: string },
  cartValue: number,
  postcodeOnly = false,
) {
  if (!/^\d{5}$/.test(address.postcode)) {
    throw new ApiError("Zadejte platné PSČ ve formátu 123 45.");
  }
  if (flow === "pergola_inquiry" && isMoravianPostcode(address.postcode)) {
    throw new ApiError("Pergoly bohužel nerozvážíme na Moravu.");
  }

  const destinationAddress = postcodeOnly
    ? address.postcode
    : `${address.street}, ${address.postcode} ${address.city}, Česko`;
  const geocode = (await mapyRequest(MAPY_GEOCODING_URL, {
    query: destinationAddress,
    lang: "cs",
    limit: "5",
    locality: "cz",
    type: postcodeOnly ? "regional.municipality,regional.municipality_part" : "regional.address",
  })) as { items?: GeocodedAddress[] };
  const matched = postcodeOnly
    ? geocode.items?.[0]
    : geocode.items?.find((item) => matchesShippingAddress(item, address));
  const destination = matched?.position;
  if (!destination || !Number.isFinite(destination.lon) || !Number.isFinite(destination.lat)) {
    throw new ApiError(
      postcodeOnly
        ? "Zadané PSČ se nepodařilo najít. Zkontrolujte prosím PSČ."
        : "Dodací adresu se nepodařilo najít. Zkontrolujte ulici, město a PSČ.",
    );
  }

  const route = (await mapyRequest(MAPY_ROUTING_URL, {
    start: `${SHIPPING_ORIGIN_POSITION.lon},${SHIPPING_ORIGIN_POSITION.lat}`,
    end: `${destination.lon},${destination.lat}`,
    routeType: "car_fast",
    format: "geojson",
  })) as { length?: number };
  if (!Number.isFinite(route.length) || Number(route.length) <= 0) {
    throw new ApiError("Pro zadanou adresu se nepodařilo vypočítat trasu.", 502);
  }

  const oneWayKmExact = Number(route.length) / 1000;
  const calculatedPrice = Math.round(oneWayKmExact * 2 * SHIPPING_RATE_CZK_PER_KM);
  const freeShippingApplied = flow === "order" && cartValue > FREE_SHIPPING_THRESHOLD;
  return {
    provider: "mapy" as const,
    origin: SHIPPING_ORIGIN,
    destinationAddress: postcodeOnly
      ? `${matched?.name}, PSČ ${address.postcode}`
      : destinationAddress,
    destinationPostcode: address.postcode,
    oneWayKm: Math.round(oneWayKmExact * 10) / 10,
    roundTripKm: Math.round(oneWayKmExact * 20) / 10,
    ratePerKm: SHIPPING_RATE_CZK_PER_KM,
    calculatedPrice,
    freeShippingApplied,
    price: freeShippingApplied ? 0 : calculatedPrice,
  };
}

function parseCustomer(value: unknown) {
  if (!value || typeof value !== "object") throw new ApiError("Chybí údaje zákazníka.");
  const customer = value as Record<string, unknown>;
  const email = cleanText(customer.email, "E-mail", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError("Zadejte platný e-mail.");
  const postcode = normalizePostcode(customer.postcode);
  const fulfillment = customer.fulfillment === "pickup" ? "pickup" : "delivery";
  const payment = customer.payment === "card" ? "card" : "cash";
  return {
    firstName: cleanText(customer.firstName, "Jméno", 100),
    lastName: cleanText(customer.lastName, "Příjmení", 100),
    phone: cleanText(customer.phone, "Telefon", 50),
    email,
    street: fulfillment === "delivery" ? cleanText(customer.street, "Ulice", 200) : "",
    city: fulfillment === "delivery" ? cleanText(customer.city, "Město", 120) : "",
    postcode: fulfillment === "delivery" ? postcode : "",
    isBusiness: customer.isBusiness === true,
    company: customer.company,
    fulfillment,
    payment,
  };
}

function parseOrderItems(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    throw new ApiError("Objednávka musí obsahovat alespoň jednu položku.");
  }
  let subtotal = 0;
  const summaries: string[] = [];
  const items = value.map((value) => {
    const priced = priceOrderItem(value);
    if (!priced || !Number.isFinite(priced.totalPrice) || priced.totalPrice > 10_000_000) {
      throw new ApiError("Objednávka obsahuje neplatnou nebo nedostupnou položku.");
    }
    const { summary, ...item } = priced;
    subtotal += item.totalPrice;
    summaries.push(summary);
    return item;
  });
  if (!Number.isFinite(subtotal) || subtotal > 100_000_000) {
    throw new ApiError("Celková hodnota objednávky je neplatná.");
  }
  return { items, summaries, subtotal: Math.round(subtotal * 100) / 100 };
}

function parseSummaries(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .slice(0, 100)
    .map((item) => item.trim().slice(0, 500))
    .filter(Boolean);
}

async function submitEntry(body: Record<string, unknown>) {
  if (optionalText(body.website)) throw new ApiError("Formulář se nepodařilo odeslat.");
  const flow = requireFlow(body.flow);
  const newsletterConsent = flow === "order" && body.newsletterConsentVersion === "checkout-v1";
  const customer = parseCustomer(body.customer);

  if (customer.fulfillment === "delivery" && !/^\d{5}$/.test(customer.postcode)) {
    throw new ApiError("Zadejte platné PSČ ve formátu 123 45.");
  }

  const order =
    flow === "order" ? parseOrderItems(body.items) : { items: [], summaries: [], subtotal: 0 };
  const pergola =
    body.pergola && typeof body.pergola === "object"
      ? (body.pergola as Record<string, unknown>)
      : null;
  if (flow === "pergola_inquiry" && !pergola?.config) {
    throw new ApiError("Chybí konfigurace pergoly.");
  }

  const company = customer.isBusiness
    ? await lookupCompany((customer.company as Record<string, unknown> | undefined)?.ico)
    : null;
  const shipping =
    customer.fulfillment === "delivery"
      ? await quoteShipping(flow, customer, order.subtotal)
      : null;
  const itemSummaries = flow === "order" ? order.summaries : parseSummaries(pergola?.summaries);
  const title =
    flow === "order" ? "Stavební řezivo a palivo" : cleanText(pergola?.title, "Název pergoly", 250);
  const subtotalCzk = Math.round(order.subtotal);
  const total = flow === "order" ? subtotalCzk + (shipping?.price ?? 0) : null;
  const prefix = flow === "order" ? "OBJ" : "PP";
  const reference = `${prefix}-${new Date().getUTCFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new ApiError("Databáze není nakonfigurovaná.", 503);
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("entries")
    .insert({
      reference,
      flow,
      status: "new",
      first_name: customer.firstName,
      last_name: customer.lastName,
      email: customer.email,
      ...(newsletterConsent ? { newsletter_consent_version: "checkout-v1" } : {}),
      phone: customer.phone,
      street: customer.street,
      city: customer.city,
      postcode: customer.postcode,
      is_business: customer.isBusiness,
      company,
      fulfillment: customer.fulfillment,
      payment: flow === "order" ? customer.payment : null,
      title,
      subtotal_czk: flow === "order" ? subtotalCzk : null,
      shipping_cost_czk: shipping?.price ?? 0,
      total_czk: total,
      items: itemSummaries,
      shipping,
      details:
        flow === "order"
          ? { cartItems: order.items }
          : { pergolaConfig: pergola?.config, estimatedTotal: pergola?.estimatedTotal },
    })
    .select("id, reference")
    .single();
  if (error || !data) {
    console.error("entry_insert_failed", error?.code);
    throw new ApiError("Záznam se nepodařilo uložit. Zkuste to prosím znovu.", 500);
  }
  const mailEndpoint = Deno.env.get("MAIL_NOTIFICATION_URL");
  const mailSecret = Deno.env.get("MAIL_WEBHOOK_SECRET");
  if (mailEndpoint && mailSecret) {
    try {
      await notifySavedEntry(data.id, mailEndpoint, mailSecret);
    } catch {
      console.error("entry_mail_notification_pending");
    }
  }
  // A mail outage must never turn an already saved entry into a failed submission.
  // The database queue and hosting scheduler retain notifications not yet attempted.
  return { id: data.id, reference: data.reference, shipping, total };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const maxBytes = 150_000;
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new ApiError("Požadavek je příliš velký.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError("Neplatný požadavek.");
  const decoder = new TextDecoder();
  let rawBody = "";
  let bytes = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw new ApiError("Požadavek je příliš velký.", 413);
      }
      rawBody += decoder.decode(chunk.value, { stream: true });
    }
    const body: unknown = JSON.parse(rawBody + decoder.decode());
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
  } finally {
    reader.releaseLock();
  }
  throw new ApiError("Neplatný požadavek.");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await readJsonBody(request);
    switch (body.action) {
      case "lookup_company":
        return json(await lookupCompany(body.ico));
      case "quote_shipping": {
        const flow = requireFlow(body.flow);
        const postcodeOnly = body.postcodeOnly === true;
        const postcode = normalizePostcode(body.postcode);
        const address = {
          street: postcodeOnly ? "" : cleanText(body.street, "Ulice", 200),
          city: postcodeOnly ? "" : cleanText(body.city, "Město", 120),
          postcode,
        };
        const cartValue = Number.isFinite(Number(body.cartValue))
          ? Math.max(0, Number(body.cartValue))
          : 0;
        return json(await quoteShipping(flow, address, cartValue, postcodeOnly));
      }
      case "submit_entry":
        return json(await submitEntry(body), 201);
      default:
        throw new ApiError("Neznámá operace.");
    }
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error("order_api_unhandled", error instanceof Error ? error.name : "UnknownError");
    return json({ error: "Server požadavek nezpracoval. Zkuste to prosím znovu." }, 500);
  }
});
