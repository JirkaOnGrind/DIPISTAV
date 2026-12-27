import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createMailHandler, validateMessage } from "./admin-mail.mjs";

const payload = {
  entryId: "d5cc532a-795d-49d8-9ce7-07f3f421133e",
  requestId: "a4c0f74d-5daa-4312-9887-08cb3417d300",
  subject: "Vaše objednávka · DIPISTAV",
  body: "Dobrý den,\n\nděkujeme za objednávku.\nTým DIPISTAV",
};

function fixture(options = {}) {
  const rows = new Map();
  const sent = [];
  const db = {
    auth: {
      getUser: async (token) =>
        token === "valid"
          ? { data: { user: { id: "admin-id", email: "admin@example.com" } } }
          : { error: new Error("expired") },
    },
    from(table) {
      const builder = {
        values: null,
        select() {
          return this;
        },
        eq() {
          return this;
        },
        maybeSingle: async () => ({ data: options.nonAdmin ? null : { user_id: "admin-id" } }),
        update(values) {
          this.values = values;
          return this;
        },
        async single() {
          if (options.persistFailure) return { error: new Error("database unavailable") };
          const row = rows.values().next().value;
          Object.assign(row, this.values);
          return { data: row };
        },
      };
      assert.ok(["admin_users", "entry_messages"].includes(table));
      return builder;
    },
    async rpc(name, args) {
      assert.equal(name, "reserve_admin_message");
      if (options.reservationError) return { error: { message: options.reservationError } };
      const previous = rows.get(args.p_request_id);
      if (previous) {
        if (
          previous.subject !== args.p_subject ||
          previous.body !== args.p_body ||
          JSON.stringify(previous.attachments) !== JSON.stringify(args.p_attachments)
        )
          return { error: { message: "REQUEST_CONFLICT" } };
        return { data: { claimed: false, message: previous } };
      }
      const message = {
        id: "message-id",
        entry_id: args.p_entry_id,
        request_id: args.p_request_id,
        subject: args.p_subject,
        body: args.p_body,
        recipient: options.recipient ?? "customer@example.com",
        author_email: args.p_author_email,
        created_at: new Date().toISOString(),
        status: "sending",
        attachments: args.p_attachments,
      };
      rows.set(args.p_request_id, message);
      return { data: { claimed: true, message } };
    },
  };
  const transport = options.unconfigured
    ? null
    : {
        async sendMail(message) {
          sent.push(message);
          if (options.smtpError) throw options.smtpError;
          return { accepted: [message.to], messageId: message.messageId };
        },
      };
  return { db, transport, rows, sent };
}

async function withServer(options, run) {
  const state = fixture(options);
  const server = createServer(
    createMailHandler({ ...state, origin: "https://example.com", logger: { error() {} } }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/admin-mail`;
  const request = (body = payload, headers = {}) =>
    fetch(`${url}/send`, {
      method: "POST",
      headers: { authorization: "Bearer valid", "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    await run({ ...state, request, url });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("anonymous, expired and non-admin requests cannot send", async () => {
  await withServer({}, async ({ request, sent }) => {
    assert.equal((await request(payload, { authorization: "" })).status, 401);
    assert.equal((await request(payload, { authorization: "Bearer expired" })).status, 401);
    assert.equal(sent.length, 0);
  });
  await withServer({ nonAdmin: true }, async ({ request, sent }) => {
    assert.equal((await request()).status, 403);
    assert.equal(sent.length, 0);
  });
});

test("cross-origin requests are denied", async () => {
  await withServer({}, async ({ request, sent }) => {
    assert.equal((await request(payload, { origin: "https://evil.example" })).status, 403);
    assert.equal(sent.length, 0);
  });
});

test("sender and recipient cannot be overridden by browser input; Czech text survives", async () => {
  await withServer({}, async ({ request, sent }) => {
    const response = await request({
      ...payload,
      to: "evil@example.com",
      recipient: "evil@example.com",
      from: "evil@example.com",
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "accepted");
    assert.equal(sent[0].to, "customer@example.com");
    assert.equal(sent[0].from.address, "info@dipistav.cz");
    assert.equal(sent[0].replyTo, "info@dipistav.cz");
    assert.equal(sent[0].text, payload.body);
    assert.equal(sent[0].disableFileAccess, true);
  });
});

test("concurrent and repeated requests send only one copy", async () => {
  await withServer({}, async ({ request, sent }) => {
    const responses = await Promise.all([request(), request(), request()]);
    assert.ok(responses.every((response) => response.status === 200));
    assert.equal(sent.length, 1);
    assert.equal((await request({ ...payload, body: "Jiný text" })).status, 409);
    assert.equal(sent.length, 1);
  });
});

test("uncertain SMTP timeout is recorded and never retried automatically", async () => {
  await withServer(
    { smtpError: Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }) },
    async ({ request, sent }) => {
      assert.equal((await (await request()).json()).status, "unknown");
      assert.equal((await (await request()).json()).status, "unknown");
      assert.equal(sent.length, 1);
    },
  );
});

test("a definitive SMTP rejection is a failed attempt", async () => {
  await withServer(
    { smtpError: Object.assign(new Error("rejected"), { responseCode: 550 }) },
    async ({ request, sent }) => {
      assert.equal((await (await request()).json()).status, "failed");
      await request();
      assert.equal(sent.length, 1);
    },
  );
});

test("failure to save SMTP acceptance returns unknown and does not resend", async () => {
  await withServer({ persistFailure: true }, async ({ request, sent }) => {
    assert.equal((await (await request()).json()).status, "unknown");
    assert.equal((await (await request()).json()).status, "sending");
    assert.equal(sent.length, 1);
  });
});

test("unconfigured service exposes a truthful status and cannot send", async () => {
  await withServer({ unconfigured: true }, async ({ request, url, rows }) => {
    const status = await fetch(`${url}/status`, { headers: { authorization: "Bearer valid" } });
    assert.deepEqual(await status.json(), { configured: false, sender: "info@dipistav.cz" });
    assert.equal((await request()).status, 503);
    assert.equal(rows.size, 0);
  });
});

test("missing entry, rate limit, permission revocation and database failure prevent SMTP", async () => {
  for (const [error, status] of [
    ["ENTRY_NOT_FOUND", 404],
    ["RATE_LIMIT", 429],
    ["FORBIDDEN", 403],
    ["database failed", 503],
  ]) {
    await withServer({ reservationError: error }, async ({ request, sent }) => {
      assert.equal((await request()).status, status);
      assert.equal(sent.length, 0);
    });
  }
});

test("invalid saved recipient does not reach SMTP", async () => {
  await withServer(
    { recipient: "customer@example.com,evil@example.com" },
    async ({ request, sent }) => {
      assert.equal((await (await request()).json()).status, "failed");
      assert.equal(sent.length, 0);
    },
  );
});

test("validation rejects header injection, missing variables, oversized data and invalid IDs", () => {
  for (const invalid of [
    null,
    { ...payload, entryId: "bad" },
    { ...payload, subject: "Subject\r\nBcc: victim@example.com" },
    { ...payload, body: "{{neznama}}" },
    { ...payload, subject: "S".repeat(201) },
    { ...payload, body: "T".repeat(20001) },
  ]) {
    assert.throws(() => validateMessage(invalid));
  }
  assert.deepEqual(validateMessage(payload), { ...payload, attachments: [] });
});

test("attachment bytes reach SMTP, metadata reaches history and changed attachments conflict", async () => {
  const content = Buffer.from("%PDF-1.4\nexample\n%%EOF");
  const attachments = [{ name: "nabídka.pdf", content: content.toString("base64") }];
  await withServer({}, async ({ request, sent }) => {
    const response = await request({ ...payload, attachments });
    const message = await response.json();
    assert.equal(message.status, "accepted");
    assert.equal(message.attachments[0].size, content.length);
    assert.equal(message.attachments[0].content, undefined);
    assert.deepEqual(sent[0].attachments[0].content, content);
    await request({ ...payload, attachments });
    assert.equal(sent.length, 1);
    const changed = [
      { ...attachments[0], content: Buffer.from("%PDF-1.4\nchanged").toString("base64") },
    ];
    assert.equal((await request({ ...payload, attachments: changed })).status, 409);
    assert.equal(sent.length, 1);
  });
});

test("invalid attachment contents and combined size never reach SMTP", async () => {
  await withServer({}, async ({ request, sent }) => {
    assert.equal(
      (
        await request({
          ...payload,
          attachments: [{ name: "a.pdf", content: Buffer.from("not a PDF").toString("base64") }],
        })
      ).status,
      400,
    );
    const content = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(6 * 1024 * 1024)]).toString(
      "base64",
    );
    assert.equal(
      (
        await request({
          ...payload,
          attachments: [
            { name: "a.pdf", content },
            { name: "b.pdf", content },
          ],
        })
      ).status,
      413,
    );
    assert.equal(sent.length, 0);
  });
});
