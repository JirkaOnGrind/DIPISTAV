import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: "test-token" } } }) },
  },
}));
import { callAdminMail, MailServiceError } from "./admin-mail-api";
afterEach(() => vi.unstubAllGlobals());
it("marks an explicit validation rejection safe to edit, without treating network failure as safe", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: "Invalid attachment" }),
    }),
  );
  await expect(callAdminMail("/send", {})).rejects.toMatchObject({ safeToEdit: true });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Connection lost")));
  try {
    await callAdminMail("/send", {});
    throw new Error("Expected failure");
  } catch (error) {
    expect(error).not.toBeInstanceOf(MailServiceError);
  }
});
it("keeps conflict and unstructured proxy failures uncertain", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: "Request conflict" }),
    }),
  );
  await expect(callAdminMail("/send", {})).rejects.toMatchObject({ safeToEdit: false });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => null }),
  );
  await expect(callAdminMail("/send", {})).rejects.toMatchObject({ safeToEdit: false });
});
