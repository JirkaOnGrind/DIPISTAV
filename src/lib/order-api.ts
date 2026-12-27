import type { CartItem } from "@/lib/cart";
import {
  calculateMockShipping,
  lookupCompanyByIco as lookupMockCompanyByIco,
  type CompanyDetails,
  type FlowType,
  type ShippingQuote,
} from "@/lib/order-system";
import type { PergolaConfig } from "@/lib/pergola";
import { getSupabaseConfig } from "@/lib/supabase";

export type CustomerSubmission = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  postcode: string;
  isBusiness: boolean;
  company: CompanyDetails;
  fulfillment: "pickup" | "delivery";
  payment: "cash" | "card";
};

export type ShippingRequest = {
  postcodeOnly?: boolean;
  flow: FlowType;
  street: string;
  city: string;
  postcode: string;
  cartValue: number;
};

export type EntrySubmission = {
  flow: FlowType;
  customer: CustomerSubmission;
  cartValue: number;
  items: CartItem[];
  itemSummaries: string[];
  newsletterConsentVersion?: "checkout-v1";
  pergola?: {
    config: PergolaConfig;
    title: string;
    estimatedTotal: number;
    summaries: string[];
  };
  website?: string;
};

export type SubmissionResult = {
  id: string;
  reference: string;
  shipping: ShippingQuote | null;
  total: number | null;
};

const mocksEnabled = import.meta.env.VITE_ENABLE_MOCKS === "true";

async function callOrderApi<T>(payload: Record<string, unknown>): Promise<T> {
  const { supabaseUrl, supabasePublishableKey } = getSupabaseConfig();
  const response = await fetch(`${supabaseUrl}/functions/v1/order-api`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabasePublishableKey,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as
    ({ error?: string } & Record<string, unknown>) | null;
  if (!response.ok) {
    throw new Error(data?.error || "Server požadavek odmítl. Zkuste to prosím znovu.");
  }
  return data as T;
}

export async function lookupCompanyByIco(ico: string): Promise<CompanyDetails> {
  if (mocksEnabled) return lookupMockCompanyByIco(ico);
  return callOrderApi<CompanyDetails>({ action: "lookup_company", ico });
}

export async function calculateShippingQuote(request: ShippingRequest): Promise<ShippingQuote> {
  if (mocksEnabled) {
    const quote = await calculateMockShipping(request.postcode);
    return request.flow === "order" && request.cartValue > 100_000
      ? { ...quote, calculatedPrice: quote.price, freeShippingApplied: true, price: 0 }
      : quote;
  }
  return callOrderApi<ShippingQuote>({ action: "quote_shipping", ...request });
}

export async function submitEntry(payload: EntrySubmission): Promise<SubmissionResult> {
  if (mocksEnabled) {
    const prefix = payload.flow === "order" ? "OBJ" : "PP";
    return {
      id: crypto.randomUUID(),
      reference: `${prefix}-MOCK-${Date.now().toString().slice(-6)}`,
      shipping: null,
      total: payload.flow === "order" ? payload.cartValue : null,
    };
  }
  return callOrderApi<SubmissionResult>({ action: "submit_entry", ...payload });
}
