import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { createHash } from "node:crypto";

const SENDER = "info@dipistav.cz";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function validateAttachments(attachments = []) {
  if (!Array.isArray(attachments) || attachments.length > 20)
    throw new HttpError(400, "Přiložte nejvýše 20 souborů PDF, JPG nebo PNG.");
  let total = 0;
  return attachments.map((file) => {
    if (
      !file ||
      typeof file.name !== "string" ||
      Buffer.byteLength(file.name) > 240 ||
      /[\x00-\x1f\x7f/\\]/.test(file.name) ||
      !/\.(pdf|jpe?g|png)$/i.test(file.name) ||
      typeof file.content !== "string" ||
      file.content.length > 13981016 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.content)
    )
      throw new HttpError(400, "Neplatná příloha. Vyberte PDF, JPG nebo PNG.");
    const content = Buffer.from(file.content, "base64");
    total += content.length;
    if (total > 10 * 1024 * 1024)
      throw new HttpError(413, "Přílohy mohou mít dohromady nejvýše 10 MB.");
    const contentType = /\.pdf$/i.test(file.name)
      ? "application/pdf"
      : /\.png$/i.test(file.name)
        ? "image/png"
        : "image/jpeg";
    const valid =
      contentType === "application/pdf"
        ? content.subarray(0, 5).toString() === "%PDF-"
        : contentType === "image/png"
          ? content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : content.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    if (!valid) throw new HttpError(400, "Obsah přílohy neodpovídá PDF, JPG nebo PNG.");
    return {
      filename: file.name,
      contentType,
      content,
      metadata: {
        name: file.name,
        contentType,
        size: content.length,
        sha256: createHash("sha256").update(content).digest("hex"),
      },
    };
  });
}

export function validateMessage(payload) {
  if (!payload || !UUID.test(payload.entryId ?? "") || !UUID.test(payload.requestId ?? "")) {
    throw new HttpError(400, "Neplatné číslo záznamu nebo požadavku.");
  }
  if (
    typeof payload.subject !== "string" ||
    typeof payload.body !== "string" ||
    !payload.subject.trim() ||
    !payload.body.trim() ||
    payload.subject.length > 200 ||
    payload.body.length > 20_000 ||
    /[\r\n\0]/.test(payload.subject) ||
    /\0/.test(payload.body) ||
    /\{\{[^{}]*\}\}/.test(payload.subject + payload.body)
  ) {
    throw new HttpError(400, "Zkontrolujte předmět a text zprávy, včetně doplněných proměnných.");
  }
  return {
    entryId: payload.entryId,
    requestId: payload.requestId,
    subject: payload.subject,
    body: payload.body,
    attachments: validateAttachments(payload.attachments),
  };
}

function publicMessage(message) {
  const { id, entry_id, request_id, recipient, subject, body, author_email, created_at, status } =
    message;
  return {
    id,
    entry_id,
    request_id,
    recipient,
    subject,
    body,
    author_email,
    created_at,
    status,
    attachments: message.attachments ?? [],
  };
}

// Dependencies are injected so auth failures, duplicate requests and SMTP timeouts
// can be tested without accessing the production database or sending real mail.
export function createMailHandler({ db, transport, origin, logger = console }) {
  async function authenticate(request) {
    const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? "");
    if (!match) throw new HttpError(401, "Přihlaste se do administrace.");
    const { data, error } = await db.auth.getUser(match[1]);
    if (error || !data?.user) throw new HttpError(401, "Přihlášení vypršelo. Přihlaste se znovu.");
    const admin = await db
      .from("admin_users")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (admin.error) throw new HttpError(503, "Oprávnění se nepodařilo ověřit. Zkuste to znovu.");
    if (!admin.data) throw new HttpError(403, "Tento účet nemá oprávnění administrátora.");
    return data.user;
  }

  return async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const reply = (status, body) => {
      response.writeHead(status);
      response.end(JSON.stringify(body));
    };
    try {
      // Bearer-only auth, no cookies and no cross-origin access.
      if (request.headers.origin && request.headers.origin !== origin) {
        throw new HttpError(403, "Nepovolený původ požadavku.");
      }
      const path = new URL(request.url, "http://localhost").pathname;
      if (!(
        (path === "/api/admin-mail/status" && request.method === "GET") ||
        (path === "/api/admin-mail/send" && request.method === "POST")
      )) {
        throw new HttpError(404, "Endpoint neexistuje.");
      }
      const user = await authenticate(request);
      if (path.endsWith("/status"))
        return reply(200, { configured: Boolean(transport), sender: SENDER });
      if (!transport)
        throw new HttpError(
          503,
          "Odesílání ještě není nastavené. Správce musí připojit SMTP na serveru.",
        );
      if (!request.headers["content-type"]?.startsWith("application/json"))
        throw new HttpError(415, "Požadavek musí obsahovat JSON.");
      const chunks = [];
      let bytes = 0;
      for await (const chunk of request) {
        bytes += chunk.length;
        if (bytes > 14_200_000) throw new HttpError(413, "Zpráva je příliš dlouhá.");
        chunks.push(chunk);
      }
      let payload;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        throw new HttpError(400, "Neplatný JSON.");
      }
      const mail = validateMessage(payload);
      const reservation = await db.rpc("reserve_admin_message", {
        p_entry_id: mail.entryId,
        p_request_id: mail.requestId,
        p_author_id: user.id,
        p_author_email: user.email ?? "Administrátor",
        p_subject: mail.subject,
        p_body: mail.body,
        p_attachments: mail.attachments.map((file) => file.metadata),
      });
      if (reservation.error) {
        const code = reservation.error.message;
        if (code.includes("RATE_LIMIT"))
          throw new HttpError(429, "Limit odesílání byl dosažen. Zkuste to později.");
        if (code.includes("ENTRY_NOT_FOUND")) throw new HttpError(404, "Záznam již neexistuje.");
        if (code.includes("REQUEST_CONFLICT"))
          throw new HttpError(409, "Tento pokus už patří jiné zprávě. Obnovte historii.");
        if (code.includes("FORBIDDEN"))
          throw new HttpError(403, "Oprávnění administrátora bylo odebráno.");
        throw new HttpError(503, "Zprávu se nepodařilo uložit. Nic nebylo odesláno.");
      }
      const { claimed, message } = reservation.data;
      if (!claimed) return reply(200, publicMessage(message));
      let status = "unknown";
      let messageId = null;
      try {
        if (!/^[^\s@<>\r\n,;]+@[^\s@<>\r\n,;]+\.[^\s@<>\r\n,;]+$/.test(message.recipient)) {
          // Recipient is always read from the entry, never from browser input.
          status = "failed";
        } else {
          const result = await transport.sendMail({
            from: { name: "DIPISTAV", address: SENDER },
            replyTo: SENDER,
            to: message.recipient,
            subject: message.subject,
            text: message.body,
            messageId: `<${message.request_id}@dipistav.cz>`,
            disableFileAccess: true,
            disableUrlAccess: true,
            attachments: mail.attachments.map(({ metadata, ...file }) => file),
          });
          status = result.accepted?.length ? "accepted" : "failed";
          messageId = result.messageId ?? null;
        }
      } catch (error) {
        // A timeout can occur after SMTP accepted DATA. Never automatically retry.
        status = error.responseCode >= 400 && error.responseCode < 600 ? "failed" : "unknown";
        logger.error("admin-mail transport failure", {
          requestId: mail.requestId,
          code: error.code,
          status,
        });
      }
      const saved = await db
        .from("entry_messages")
        .update({ status, message_id: messageId })
        .eq("id", message.id)
        .select()
        .single();
      if (saved.error) {
        logger.error("admin-mail result persistence failure", { requestId: mail.requestId });
        return reply(200, publicMessage({ ...message, status: "unknown" }));
      }
      return reply(200, publicMessage(saved.data));
    } catch (error) {
      if (!(error instanceof HttpError))
        logger.error("admin-mail request failure", { code: error.code ?? "unexpected" });
      return reply(error.status ?? 500, {
        error:
          error instanceof HttpError
            ? error.message
            : "Poštovní služba narazila na chybu. Obnovte historii a ověřte stav zprávy.",
      });
    }
  };
}

export function startMailServer(env = process.env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.ADMIN_MAIL_ORIGIN) {
    throw new Error(
      "Doplňte SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY a ADMIN_MAIL_ORIGIN v neveřejné konfiguraci služby.",
    );
  }
  const origin = new URL(env.ADMIN_MAIL_ORIGIN).origin;
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
  const port = Number(env.SMTP_PORT ?? 587);
  const transport = hasSmtp
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 30_000,
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
        disableFileAccess: true,
        disableUrlAccess: true,
      })
    : null;
  const server = createServer(createMailHandler({ db, transport, origin }));
  server.requestTimeout = 65_000;
  server.headersTimeout = 10_000;
  server.listen(Number(env.ADMIN_MAIL_PORT ?? 3101), "127.0.0.1", () => {
    console.log(
      `Admin mail listening on loopback; SMTP ${hasSmtp ? "configured" : "not configured"}.`,
    );
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startMailServer();
