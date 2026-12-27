import { describe, expect, it } from "vitest";
import { attachmentError, MAX_ATTACHMENT_BYTES } from "./mail-attachments";

describe("attachment selection", () => {
  const file = (name: string, size = 20) => ({ name, size }) as File;
  it("accepts PDF, JPEG and PNG together", () => {
    expect(
      attachmentError([file("nabídka.PDF"), file("foto.jpeg"), file("výkres.png")]),
    ).toBeNull();
  });
  it("enforces total size across files, not just each file", () => {
    expect(
      attachmentError([
        file("a.pdf", MAX_ATTACHMENT_BYTES / 2),
        file("b.pdf", MAX_ATTACHMENT_BYTES / 2 + 1),
      ]),
    ).toContain("10 MB");
    expect(attachmentError([file("a.pdf", MAX_ATTACHMENT_BYTES)])).toBeNull();
  });
  it("rejects empty files, paths and unapproved extensions", () => {
    for (const invalid of [file("a.pdf", 0), file("a.exe"), file("../a.pdf"), file("a\nb.pdf")])
      expect(attachmentError([invalid])).not.toBeNull();
  });
});
