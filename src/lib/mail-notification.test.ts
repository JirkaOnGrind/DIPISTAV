import { afterEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { notifySavedEntry } from "../../supabase/functions/order-api/mail-notification";
afterEach(() => vi.unstubAllGlobals());
it("signs only the saved entry ID with a verifiable timestamp and HMAC", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  const secret = "a".repeat(64);
  await notifySavedEntry("saved-id", "https://dipistav.cz/api/admin-mail/notify", secret);
  const [, options] = fetchMock.mock.calls[0];
  expect(JSON.parse(options.body)).toEqual({ entryId: "saved-id" });
  expect(options.headers["X-Mail-Signature"]).toBe(
    createHmac("sha256", secret)
      .update(`${options.headers["X-Mail-Timestamp"]}.${options.body}`)
      .digest("hex"),
  );
  expect(options.redirect).toBe("error");
});
it("rejects insecure endpoints and short secrets before making a request", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await expect(
    notifySavedEntry("id", "http://dipistav.cz/api/admin-mail/notify", "a".repeat(64)),
  ).rejects.toThrow();
  await expect(
    notifySavedEntry("id", "https://dipistav.cz/api/admin-mail/notify", "short"),
  ).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
