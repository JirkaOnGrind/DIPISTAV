import { supabase } from "@/lib/supabase";
import type { EntryMessage } from "@/lib/admin-mail";
import type { MailAttachment } from "@/lib/mail-attachments";

export type MailServiceStatus = { configured: boolean; sender: string };
export class MailServiceError extends Error {
  constructor(
    message: string,
    readonly safeToEdit: boolean,
  ) {
    super(message);
  }
}

// Same-origin PHP endpoints or a reverse proxy provide the server-side transport.
export async function callAdminMail<T>(path: string, payload?: unknown): Promise<T> {
  if (!supabase) throw new MailServiceError("Přihlaste se znovu do administrace.", true);
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session)
    throw new MailServiceError("Přihlášení vypršelo. Přihlaste se znovu.", true);
  let response: Response;
  try {
    response = await fetch(`/api/admin-mail${path}`, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(75_000),
    });
  } catch {
    throw new Error(
      "Poštovní služba neodpověděla. Koncept zůstal uložený. Obnovte historii a před opakováním ověřte stav zprávy.",
    );
  }
  const result = await response.json().catch(() => null);
  if (!result || !response.ok) {
    throw new MailServiceError(
      result?.error || "Poštovní služba není dostupná. Koncept zůstal uložený.",
      Boolean(result?.error) && [400, 401, 403, 404, 413, 415, 429, 503].includes(response.status),
    );
  }
  return result as T;
}

export function sendAdminMail(payload: {
  entryId: string;
  requestId: string;
  subject: string;
  body: string;
  attachments?: MailAttachment[];
}) {
  return callAdminMail<EntryMessage>("/send", payload);
}
