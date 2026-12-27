export const CONSENT_KEY = "dipistav-cookie-consent-v2";
const MAX_AGE = 180 * 24 * 60 * 60 * 1000;
export type CookieChoice = { analytics: boolean; ads: boolean };
export const NECESSARY_ONLY: CookieChoice = { analytics: false, ads: false };

export function readCookieChoice(): CookieChoice | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? "null");
    const now = Date.now();
    return saved &&
      typeof saved.choice?.analytics === "boolean" &&
      typeof saved.choice?.ads === "boolean" &&
      typeof saved.savedAt === "number" &&
      saved.savedAt <= now &&
      now - saved.savedAt < MAX_AGE
      ? saved.choice
      : null;
  } catch {
    return null;
  }
}

export function saveCookieChoice(choice: CookieChoice) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, savedAt: Date.now() }));
  } catch {
    // The current visit still respects the choice when browser storage is blocked.
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function googleConsent({ analytics, ads }: CookieChoice) {
  const adConsent = ads ? "granted" : "denied";
  return {
    ad_storage: adConsent,
    ad_user_data: adConsent,
    ad_personalization: adConsent,
    analytics_storage: analytics ? "granted" : "denied",
  };
}

export function applyGoogleConsent(choice: CookieChoice | null) {
  const allowed = choice ?? NECESSARY_ONLY;
  const analyticsId = import.meta.env.VITE_GOOGLE_ANALYTICS_ID?.trim() ?? "";
  const adsId = import.meta.env.VITE_GOOGLE_ADS_ID?.trim() ?? "";
  const validAnalyticsId = /^G-[A-Z0-9]+$/.test(analyticsId);
  if (validAnalyticsId) {
    Reflect.set(window, `ga-disable-${analyticsId}`, !allowed.analytics);
  }

  window.dataLayer ??= [];
  const alreadyInitialized = window.gtag !== undefined;
  if (!window.gtag) {
    window.gtag = function () {
      window.dataLayer!.push(arguments);
    };
    window.gtag("consent", "default", googleConsent(NECESSARY_ONLY));
    window.gtag("set", "ads_data_redaction", true);
  }

  if (choice || alreadyInitialized) window.gtag("consent", "update", googleConsent(allowed));

  const tags = [
    { id: analyticsId, enabled: allowed.analytics && validAnalyticsId, name: "analytics" },
    { id: adsId, enabled: allowed.ads && /^AW-\d+$/.test(adsId), name: "ads" },
  ].filter((tag) => tag.enabled);
  if (tags.length === 0) return;

  const existing = document.querySelector<HTMLScriptElement>("#google-tag");
  const script = existing ?? document.createElement("script");
  if (!existing) window.gtag("js", new Date());
  for (const { id, name } of tags) {
    if (script.dataset[name] === id) continue;
    window.gtag("config", id);
    script.dataset[name] = id;
  }
  if (!existing) {
    script.id = "google-tag";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${tags[0].id}`;
    document.head.appendChild(script);
  }
}
