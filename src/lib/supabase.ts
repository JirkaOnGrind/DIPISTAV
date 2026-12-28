import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// Capture before the client consumes and removes the authentication fragment.
const authFragment = new URLSearchParams(
  typeof window === "undefined" ? "" : window.location.hash.slice(1),
);
export const passwordRecoveryRequested = authFragment.get("type") === "recovery";
export const authLinkFailed = authFragment.has("error") || authFragment.has("error_code");

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window === "undefined" ? undefined : window.localStorage,
      },
    })
  : null;

export function getSupabaseConfig() {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error("Supabase není nakonfigurovaný. Doplňte VITE_SUPABASE_URL a veřejný klíč.");
  }
  return { supabaseUrl, supabasePublishableKey };
}
