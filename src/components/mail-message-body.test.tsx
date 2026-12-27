import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MailMessageBody } from "./mail-message-body";

describe("spam preview", () => {
  it("renders escaped text without links, HTML or embedded resources", () => {
    const output = renderToStaticMarkup(
      <MailMessageBody
        spam
        body={
          'Dotaz https://example.com mailto:zakaznik@example.com <img src="https://example.com/pixel">'
        }
        html={'<script>alert(1)</script><a href="https://example.com">Zaplatit</a>'}
      />,
    );
    expect(output).toContain("Dotaz https://example.com");
    expect(output).toContain("&lt;img");
    expect(output).not.toMatch(/<(a|iframe|script|img|button)\b/);
    expect(output).not.toContain("Zaplatit");
  });
});
