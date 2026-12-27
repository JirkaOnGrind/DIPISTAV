import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  applyGoogleConsent,
  CONSENT_KEY,
  NECESSARY_ONLY,
  readCookieChoice,
  saveCookieChoice,
  type CookieChoice,
} from "@/lib/cookie-consent";

export function CookieSettingsButton() {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={(event) =>
        window.dispatchEvent(
          new CustomEvent("open-cookie-settings", { detail: event.currentTarget }),
        )
      }
    >
      Nastavení cookies
    </Button>
  );
}

export function CookieConsent() {
  const [panel, setPanel] = useState<"prompt" | "settings" | null>(null);
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState<CookieChoice>(NECESSARY_ONLY);
  const settingsButton = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    function syncChoice() {
      const choice = readCookieChoice();
      applyGoogleConsent(choice);
      setPreferences(choice ?? NECESSARY_ONLY);
      setPanel(choice === null ? "prompt" : null);
    }

    function onStorageChange(event: StorageEvent) {
      if (event.key === CONSENT_KEY || event.key === null) syncChoice();
    }

    function showSettings(event: Event) {
      settingsButton.current = (event as CustomEvent<HTMLButtonElement>).detail;
      setPanel("settings");
      requestAnimationFrame(() => heading.current?.focus());
    }

    syncChoice();
    setReady(true);
    window.addEventListener("storage", onStorageChange);
    window.addEventListener("open-cookie-settings", showSettings);
    return () => {
      window.removeEventListener("storage", onStorageChange);
      window.removeEventListener("open-cookie-settings", showSettings);
    };
  }, []);

  function choose(choice: CookieChoice) {
    saveCookieChoice(choice);
    applyGoogleConsent(choice);
    setPreferences(choice);
    setPanel(null);
    requestAnimationFrame(() => settingsButton.current?.focus());
  }

  if (!ready) return null;

  return (
    <>
      {panel && (
        <section
          aria-labelledby="cookie-consent-heading"
          aria-describedby="cookie-consent-description"
          className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[85dvh] max-w-3xl overflow-y-auto rounded-t-2xl border-t border-[#A86D38]/30 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#1E293B] shadow-2xl sm:inset-x-3 sm:bottom-3 sm:rounded-2xl sm:border sm:p-6"
        >
          <h2 id="cookie-consent-heading" ref={heading} tabIndex={-1} className="text-lg font-bold">
            {panel === "settings" ? "Nastavení cookies" : "Můžeme měřit návštěvnost webu?"}
          </h2>
          <p id="cookie-consent-description" className="mt-2 text-sm leading-relaxed">
            Nezbytné cookies zajišťují fungování webu a košíku. Se souhlasem používáme Google
            Analytics k měření návštěvnosti a Google Ads k měření a přizpůsobení reklamy.
          </p>
          {panel === "settings" && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={preferences.analytics}
                  onChange={(event) =>
                    setPreferences({ ...preferences, analytics: event.target.checked })
                  }
                  className="mt-0.5 size-4 shrink-0 accent-[#234A33]"
                />
                <span>
                  <span className="block font-semibold">Analytické cookies</span>
                  Měření návštěvnosti pomocí Google Analytics.
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={preferences.ads}
                  onChange={(event) =>
                    setPreferences({ ...preferences, ads: event.target.checked })
                  }
                  className="mt-0.5 size-4 shrink-0 accent-[#234A33]"
                />
                <span>
                  <span className="block font-semibold">Reklamní cookies</span>
                  Měření a přizpůsobení reklamy pomocí Google Ads.
                </span>
              </label>
            </div>
          )}
          <a
            href="https://business.safety.google/privacy/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-sm text-[#234A33] underline underline-offset-2 hover:text-[#A86D38]"
          >
            Jak Google používá údaje
          </a>
          <Link
            to="/ochrana-osobnich-udaju/"
            className="ml-4 mt-2 inline-block text-sm text-[#234A33] underline underline-offset-2 hover:text-[#A86D38]"
          >
            Ochrana osobních údajů
          </Link>
          <div
            className={`mt-4 grid gap-2 ${panel === "settings" ? "sm:grid-cols-3" : "grid-cols-2"}`}
          >
            <Button
              type="button"
              size="lg"
              className="min-h-11 px-2 sm:min-h-0 sm:px-8"
              onClick={() => choose(NECESSARY_ONLY)}
            >
              Pouze nezbytné
            </Button>
            {panel === "settings" && (
              <Button type="button" size="lg" variant="outline" onClick={() => choose(preferences)}>
                Uložit výběr
              </Button>
            )}
            <Button
              type="button"
              size="lg"
              className="min-h-11 px-2 sm:min-h-0 sm:px-8"
              onClick={() => choose({ analytics: true, ads: true })}
            >
              Povolit vše
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
