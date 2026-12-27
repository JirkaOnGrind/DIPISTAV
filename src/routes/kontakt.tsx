import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Clock3, Mail, MapPin, Phone } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { getContactRecaptchaToken } from "@/lib/contact-recaptcha";
import {
  COMPANY_ADDRESS_LINES,
  COMPANY_EMAIL,
  COMPANY_EMAIL_HREF,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_PHONE_HREF,
  OPENING_HOURS,
} from "@/lib/site";

import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/kontakt")({
  head: () =>
    pageSeo(
      "/kontakt",
      "Kontakt a otevírací doba pily Všesulov | DIPISTAV",
      "Telefon, e-mail, otevírací doba a příjezd na pilu DIPISTAV ve Všesulově. Kontaktujte nás ohledně řeziva, pergoly nebo dopravy.",
    ),
  component: KontaktPage,
});

const fieldClassName =
  "mt-2 w-full rounded-xl border border-[#234A33]/20 bg-[#F5F2E9]/35 px-4 py-3 text-base font-normal text-[#1E293B] outline-none transition placeholder:text-[#1E293B]/45 hover:border-[#234A33]/40 focus:border-[#234A33] focus:ring-2 focus:ring-[#234A33]/15";

function KontaktPage() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function sendEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!name || !email || !message) return;
    setStatus("sending");
    try {
      const recaptchaToken = await getContactRecaptchaToken();
      const response = await fetch("/api/contact-mail.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, message, recaptchaToken }),
        signal: AbortSignal.timeout(30_000),
      });
      const result = await response.json();
      if (!response.ok || result?.sent !== true) throw new Error("Send failed");
      form.reset();
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <SiteShell>
      <section className="border-b border-[#234A33]/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-9 sm:py-12">
          <h1 className="text-3xl font-black tracking-tight text-[#1E293B] sm:text-5xl">
            Jsme tu pro vaše plány.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#1E293B]/75">
            Potřebujete poradit s výběrem dřeva, dostupností nebo dopravou? Zavolejte, napište nebo
            se zastavte přímo u nás na pile.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:py-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <section aria-labelledby="contact-details-heading" className="min-w-0 lg:py-2">
          <h2 id="contact-details-heading" className="text-2xl font-black tracking-tight">
            Spojme se přímo
          </h2>
          <div className="mt-5 divide-y divide-[#234A33]/12">
            {[
              {
                label: "Zavolejte nám",
                value: COMPANY_PHONE,
                href: COMPANY_PHONE_HREF,
                icon: Phone,
              },
              { label: "Napište nám", value: COMPANY_EMAIL, href: COMPANY_EMAIL_HREF, icon: Mail },
            ].map(({ label, value, href, icon: Icon }) => (
              <a
                key={href}
                href={href}
                className="group flex min-w-0 items-center gap-4 rounded-xl py-5 outline-none transition hover:bg-white/60 focus-visible:ring-2 focus-visible:ring-[#234A33] sm:gap-5"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#A86D38] ring-1 ring-[#A86D38]/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-[#1E293B]/70">{label}</span>
                  <span className="mt-1 block break-words text-xl font-bold tracking-tight text-[#234A33] transition group-hover:text-[#8a5528] sm:text-2xl">
                    {value}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-5 shrink-0 text-[#A86D38] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </a>
            ))}
          </div>

          <div className="mt-6 rounded-[1.75rem] bg-[#234A33] p-6 text-white sm:p-7">
            <div className="flex gap-4">
              <MapPin className="mt-1 size-5 shrink-0 text-[#D9B48A]" aria-hidden />
              <div>
                <h3 className="text-lg font-bold">Zastavte se na pile</h3>
                <address className="mt-2 text-sm not-italic leading-6 text-white/85">
                  DIPISTAV
                  <br />
                  {COMPANY_ADDRESS_LINES[0]}
                  <br />
                  {COMPANY_ADDRESS_LINES[1]}
                </address>
                <a
                  href={COMPANY_MAPS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-bold text-[#F0D1AD] underline decoration-white/25 underline-offset-4 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  Naplánovat cestu <ArrowUpRight className="size-4" aria-hidden />
                </a>
              </div>
            </div>
            <div className="mt-5 flex gap-4 border-t border-white/15 pt-5">
              <Clock3 className="mt-1 size-5 shrink-0 text-[#D9B48A]" aria-hidden />
              <div>
                <h3 className="font-bold">Otevírací doba</h3>
                <p className="mt-2 text-sm text-white/85">{OPENING_HOURS[0]}</p>
                <p className="mt-2 text-sm leading-6 text-white/70">{OPENING_HOURS[1]}</p>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="contact-form-heading"
          className="min-w-0 rounded-[2rem] border border-[#A86D38]/15 bg-white p-5 shadow-sm sm:p-8"
        >
          <h2 id="contact-form-heading" className="text-2xl font-black tracking-tight">
            S čím vám pomůžeme?
          </h2>
          <form
            onSubmit={sendEmail}
            onChange={() => {
              if (status !== "sending") setStatus("idle");
            }}
            className="mt-6 space-y-5"
          >
            <label className="block text-sm font-semibold" htmlFor="contact-name">
              Jméno a příjmení <span className="text-[#8a5528]">*</span>
              <input
                id="contact-name"
                name="name"
                autoComplete="name"
                required
                maxLength={120}
                placeholder="Jan Novák"
                className={fieldClassName}
              />
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block min-w-0 text-sm font-semibold" htmlFor="contact-email">
                E-mail <span className="text-[#8a5528]">*</span>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  placeholder="vas@email.cz"
                  className={fieldClassName}
                />
              </label>
              <label className="block min-w-0 text-sm font-semibold" htmlFor="contact-phone">
                Telefon <span className="font-normal text-[#1E293B]/60">(nepovinné)</span>
                <input
                  id="contact-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={30}
                  placeholder="+420"
                  className={fieldClassName}
                />
              </label>
            </div>
            <label className="block text-sm font-semibold" htmlFor="contact-message">
              Vaše zpráva <span className="text-[#8a5528]">*</span>
              <textarea
                id="contact-message"
                name="message"
                required
                maxLength={2500}
                rows={4}
                placeholder="Co plánujete? Napište nám, jaký materiál, rozměry nebo množství potřebujete…"
                className={`${fieldClassName} min-h-32 resize-y`}
              />
            </label>
            <p className="text-sm text-[#1E293B]/75">
              Informace o zpracování údajů najdete na stránce{" "}
              <Link
                to="/ochrana-osobnich-udaju/"
                target="_blank"
                rel="noopener"
                className="font-semibold text-[#234A33] underline underline-offset-2"
              >
                Ochrana osobních údajů
              </Link>
              .
            </p>
            <p className="text-sm text-[#1E293B]/75">
              Formulář chrání reCAPTCHA. Platí{" "}
              <a className="underline" href="https://policies.google.com/privacy?hl=cs">
                zásady ochrany soukromí
              </a>{" "}
              a{" "}
              <a className="underline" href="https://policies.google.com/terms?hl=cs">
                podmínky služby
              </a>{" "}
              společnosti Google.
            </p>
            <button
              type="submit"
              disabled={status === "sending"}
              className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#A86D38] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#8a5528] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#234A33] disabled:opacity-60 sm:w-auto"
            >
              {status === "sending" ? "Odesílání…" : "Odeslat zprávu"}{" "}
              <ArrowRight className="size-4" aria-hidden />
            </button>
            <div role="status" className="text-sm leading-6 text-[#234A33]">
              {status === "sent" ? "Zpráva byla odeslána." : null}
            </div>
            {status === "error" ? (
              <p role="alert" className="text-sm leading-6 text-red-700">
                Odeslání se nepodařilo potvrdit. Napište nám na{" "}
                <a href={COMPANY_EMAIL_HREF} className="font-bold underline underline-offset-4">
                  {COMPANY_EMAIL}
                </a>
                .
              </p>
            ) : null}
          </form>
        </section>
      </div>
    </SiteShell>
  );
}
