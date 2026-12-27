import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyGoogleConsent,
  CONSENT_KEY,
  NECESSARY_ONLY,
  readCookieChoice,
  saveCookieChoice,
} from "./cookie-consent";

const analyticsOnly = { analytics: true, ads: false };
const adsOnly = { analytics: false, ads: true };
const allCookies = { analytics: true, ads: true };

function commands() {
  return window.dataLayer!.map((command) => Array.from(command as IArguments));
}

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  const scripts: unknown[] = [];
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    querySelector: vi.fn(() => scripts[0] ?? null),
    createElement: vi.fn(() => ({ dataset: {} })),
    head: { appendChild: vi.fn((script: unknown) => scripts.push(script)) },
  });
  vi.stubEnv("VITE_GOOGLE_ANALYTICS_ID", "G-EXAMPLE123");
  vi.stubEnv("VITE_GOOGLE_ADS_ID", "AW-123456789");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("cookie consent", () => {
  it("remembers each category and disregards the previous consent format", () => {
    localStorage.setItem(
      "dipistav-cookie-consent-v1",
      JSON.stringify({ choice: "accepted", savedAt: Date.now() }),
    );
    expect(readCookieChoice()).toBeNull();

    for (const choice of [NECESSARY_ONLY, analyticsOnly, adsOnly, allCookies]) {
      saveCookieChoice(choice);
      expect(readCookieChoice()).toEqual(choice);
    }
    for (const value of [
      "{",
      "null",
      JSON.stringify({ choice: "other", savedAt: Date.now() }),
      JSON.stringify({ choice: { analytics: true }, savedAt: Date.now() }),
      JSON.stringify({ choice: allCookies, savedAt: Date.now() + 60000 }),
      JSON.stringify({ choice: allCookies, savedAt: Date.now() - 181 * 86400000 }),
    ]) {
      localStorage.setItem(CONSENT_KEY, value);
      expect(readCookieChoice()).toBeNull();
    }
  });

  it("keeps working with blocked browser storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(readCookieChoice()).toBeNull();
    expect(() => saveCookieChoice(NECESSARY_ONLY)).not.toThrow();
  });

  it("blocks both tags without consent", () => {
    applyGoogleConsent(null);
    applyGoogleConsent(NECESSARY_ONLY);
    expect(document.head.appendChild).not.toHaveBeenCalled();
    expect(commands()[0]).toEqual([
      "consent",
      "default",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied",
      },
    ]);
  });

  it("configures analytics only after its consent and stops it on withdrawal", () => {
    applyGoogleConsent(analyticsOnly);
    expect(document.head.appendChild).toHaveBeenCalledWith(
      expect.objectContaining({ src: "https://www.googletagmanager.com/gtag/js?id=G-EXAMPLE123" }),
    );
    expect(commands()).toContainEqual(["config", "G-EXAMPLE123"]);
    expect(commands()).not.toContainEqual(["config", "AW-123456789"]);
    expect(commands()).toContainEqual([
      "consent",
      "update",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "granted",
      },
    ]);

    applyGoogleConsent(NECESSARY_ONLY);
    expect(Reflect.get(window, "ga-disable-G-EXAMPLE123")).toBe(true);
    expect(commands().at(-1)).toEqual([
      "consent",
      "update",
      expect.objectContaining({ analytics_storage: "denied" }),
    ]);
    applyGoogleConsent(analyticsOnly);
    expect(Reflect.get(window, "ga-disable-G-EXAMPLE123")).toBe(false);
    expect(document.head.appendChild).toHaveBeenCalledTimes(1);
    expect(commands().filter(([command]) => command === "config")).toHaveLength(1);
  });

  it("uses the same loader when analytics is enabled after ads", () => {
    applyGoogleConsent(adsOnly);
    expect(document.head.appendChild).toHaveBeenCalledWith(
      expect.objectContaining({ src: "https://www.googletagmanager.com/gtag/js?id=AW-123456789" }),
    );
    expect(commands()).not.toContainEqual(["config", "G-EXAMPLE123"]);
    applyGoogleConsent(allCookies);
    applyGoogleConsent(allCookies);
    expect(document.head.appendChild).toHaveBeenCalledTimes(1);
    expect(commands().filter(([command]) => command === "config")).toEqual([
      ["config", "AW-123456789"],
      ["config", "G-EXAMPLE123"],
    ]);
    applyGoogleConsent(null);
    expect(commands().at(-1)).toEqual([
      "consent",
      "update",
      expect.objectContaining({ ad_storage: "denied", analytics_storage: "denied" }),
    ]);
  });

  it("does not load unconfigured or invalid tags", () => {
    vi.stubEnv("VITE_GOOGLE_ANALYTICS_ID", "UA-123");
    vi.stubEnv("VITE_GOOGLE_ADS_ID", "");
    applyGoogleConsent(allCookies);
    expect(document.head.appendChild).not.toHaveBeenCalled();
  });
});
