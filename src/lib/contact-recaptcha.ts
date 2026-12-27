type Recaptcha = {
  ready: (callback: () => void) => void;
  execute: (key: string, options: { action: string }) => Promise<string>;
};

const siteKey = import.meta.env.VITE_CONTACT_RECAPTCHA_SITE_KEY;
let loading: Promise<Recaptcha> | undefined;

export async function getContactRecaptchaToken() {
  if (!siteKey) throw new Error("Missing contact reCAPTCHA site key");
  if (!loading) {
    loading = new Promise<Recaptcha>((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error("Could not load reCAPTCHA"));
      };
      const timeout = window.setTimeout(fail, 10_000);
      script.async = true;
      script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
      script.onerror = fail;
      script.onload = () => {
        const api = (window as Window & { grecaptcha?: Recaptcha }).grecaptcha;
        if (!api) return fail();
        api.ready(() => {
          window.clearTimeout(timeout);
          resolve(api);
        });
      };
      document.head.append(script);
    }).catch((error) => {
      loading = undefined;
      throw error;
    });
  }

  const api = await loading;
  return new Promise<string>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error("reCAPTCHA timed out")), 10_000);
    Promise.resolve()
      .then(() => api.execute(siteKey, { action: "contact_submit" }))
      .then(resolve, reject)
      .finally(() => window.clearTimeout(timeout));
  });
}
