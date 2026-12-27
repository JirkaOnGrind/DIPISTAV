// The hosting endpoint fetches the recipient and content from the saved entry.
// Never send a browser-supplied address to the notification transport.
export async function notifySavedEntry(entryId: string, endpoint: string, secret: string) {
  if (
    !/^https:\/\/(www\.)?dipistav\.cz\/api\/admin-mail\/notify$/.test(endpoint) ||
    secret.length < 32
  )
    throw new Error("Invalid mail webhook configuration");
  const body = JSON.stringify({ entryId });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`));
  const signature = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Mail-Timestamp": timestamp,
      "X-Mail-Signature": signature,
    },
    body,
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Mail webhook unavailable");
}
