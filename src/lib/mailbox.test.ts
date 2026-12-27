import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("@/lib/admin-mail-api", () => ({ callAdminMail: vi.fn() }));
import { callAdminMail } from "@/lib/admin-mail-api";
import { mailbox, replySubject } from "@/lib/mailbox";

describe("mailbox", () => {
  beforeEach(() => vi.clearAllMocks());
  it("selects the spam folder explicitly", async () => {
    await mailbox.list(1, "zakaznik", "spam");
    const url = new URL(vi.mocked(callAdminMail).mock.calls[0][0], "https://dipistav.cz");
    expect(url.searchParams.get("folder")).toBe("spam");
    expect(url.searchParams.get("q")).toBe("zakaznik");
  });
  it("keeps existing reply prefixes and bounds the subject", () => {
    expect(replySubject("Dotaz")).toBe("Re: Dotaz");
    expect(replySubject("RE: Dotaz")).toBe("RE: Dotaz");
    expect(replySubject("a".repeat(200))).toHaveLength(200);
  });
  it("encodes search input without creating extra endpoint parameters", async () => {
    await mailbox.list(2, "Ĺ˝Ăˇdost &page=999#");
    const path = vi.mocked(callAdminMail).mock.calls[0][0];
    const parsed = new URL(path, "https://dipistav.cz");
    expect(parsed.searchParams.get("page")).toBe("2");
    expect(parsed.searchParams.get("q")).toBe("Ĺ˝Ăˇdost &page=999#");
  });
  it("selects trash explicitly and only changes the deletion marker", async () => {
    await mailbox.list(1, "", "deleted");
    expect(
      new URL(vi.mocked(callAdminMail).mock.calls[0][0], "https://dipistav.cz").searchParams.get(
        "folder",
      ),
    ).toBe("deleted");
    await mailbox.setDeleted("42:7", true);
    await mailbox.setDeleted("42:7", false);
    expect(vi.mocked(callAdminMail).mock.calls.slice(1)).toEqual([
      ["/mailbox/trash", { key: "42:7", deleted: true }],
      ["/mailbox/trash", { key: "42:7", deleted: false }],
    ]);
  });
  it("loads the global unread count and persists read state separately from fetching a message", async () => {
    await mailbox.unread();
    await mailbox.markRead("42:7");
    expect(vi.mocked(callAdminMail).mock.calls).toEqual([
      ["/mailbox/unread?"],
      ["/mailbox/read", { key: "42:7" }],
    ]);
  });
  it("sends a source reference without a client supplied recipient or inquiry", async () => {
    await mailbox.reply({
      key: "1:2",
      requestId: "id",
      subject: "Re: Dotaz",
      body: "DobrĂ˝ den",
      attachments: [],
    });
    const [path, payload] = vi.mocked(callAdminMail).mock.calls[0];
    expect(path).toBe("/mailbox/reply");
    expect(payload).not.toHaveProperty("recipient");
    expect(payload).not.toHaveProperty("entryId");
  });
});
