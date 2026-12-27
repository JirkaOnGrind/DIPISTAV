import { useEffect, useMemo, useRef, useState } from "react";
import { calculateShippingQuote, type ShippingRequest } from "@/lib/order-api";
import type { ShippingQuote } from "@/lib/order-system";

export function useShippingQuote(request: ShippingRequest | null) {
  const key = request ? JSON.stringify(request) : "";
  const token = useMemo(() => ({ key }), [key]);
  const [result, setResult] = useState<{
    token: object;
    quote: ShippingQuote | null;
    error: string;
  }>();
  const flushRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!key) {
      flushRef.current = () => {};
      return;
    }
    let cancelled = false;
    let started = false;
    const run = () => {
      if (started) return;
      started = true;
      setResult(undefined);
      window.clearTimeout(timer);
      calculateShippingQuote(JSON.parse(key) as ShippingRequest).then(
        (quote) => {
          if (!cancelled) setResult({ token, quote, error: "" });
        },
        (error: unknown) => {
          started = false;
          if (!cancelled)
            setResult({
              token,
              quote: null,
              error: error instanceof Error ? error.message : "Dopravu se nepodařilo spočítat.",
            });
        },
      );
    };
    const timer = window.setTimeout(run, 220);
    flushRef.current = run;
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      flushRef.current = () => {};
    };
  }, [key, token]);

  const current = result?.token === token ? result : undefined;
  return {
    quote: current?.quote ?? null,
    error: current?.error ?? "",
    loading: Boolean(key && !current),
    refresh: () => flushRef.current(),
  };
}
