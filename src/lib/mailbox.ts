import { callAdminMail } from "@/lib/admin-mail-api";
import type { MailAttachment } from "@/lib/mail-attachments";

export type MailboxMessage = {
  key: string;
  subject: string;
  from: { name: string; email: string };
  replyTo: string;
  date: string;
  unread: boolean;
  spam?: boolean;
  size: number;
  messageId: string;
  body: string;
  html?: string;
  attachments: { section: string; name: string; size: number }[];
};
export type MailboxSummary = Omit<MailboxMessage, "body" | "html" | "attachments">;
export type MailboxReply = {
  id: string;
  request_id: string;
  source_key: string;
  recipient: string;
  subject: string;
  body: string;
  author_email: string;
  created_at: string;
  status: "sending" | "accepted" | "failed" | "unknown";
  attachments: { name: string; size: number }[];
};
export type MailboxPage = {
  messages: MailboxSummary[];
  page: number;
  total: number;
  pages: number;
};
export type MailboxStatus = {
  configured: boolean;
  sending: boolean;
  reason: string;
  sender: string;
};
const get = <T>(action: string, values: Record<string, string> = {}) =>
  callAdminMail<T>(`/mailbox/${action}?${new URLSearchParams(values)}`);

export const mailbox = {
  unread: () => get<{ count: number }>("unread"),
  markRead: (key: string) => callAdminMail<{ key: string }>("/mailbox/read", { key }),
  status: () => get<MailboxStatus>("status"),
  list: (page: number, query: string, folder: "inbox" | "deleted" | "spam" = "inbox") =>
    get<MailboxPage>("messages", { page: String(page), q: query, folder }),
  setDeleted: (key: string, deleted: boolean) =>
    callAdminMail<{ key: string; deleted: boolean }>("/mailbox/trash", { key, deleted }),
  message: (key: string) => get<MailboxMessage>("message", { key }),
  history: (key: string) => get<{ messages: MailboxReply[] }>("history", { key }),
  attachment: (key: string, section: string) =>
    get<{ name: string; content: string }>("attachment", { key, section }),
  reply: (payload: {
    key: string;
    requestId: string;
    subject: string;
    body: string;
    attachments: MailAttachment[];
  }) => callAdminMail<MailboxReply>("/mailbox/reply", payload),
};

export function replySubject(subject: string) {
  return (/^re\s*:/i.test(subject) ? subject : `Re: ${subject}`).slice(0, 200);
}

export const MAILBOX_REPLY_LABELS: Record<MailboxReply["status"], string> = {
  accepted: "Předáno k odeslání",
  failed: "Odeslání se nezdařilo",
  sending: "Pokus probíhá nebo čeká na ověření",
  unknown: "Výsledek je nejistý — před další odpovědí ověřte doručení",
};

export const PREVIEW_MAIL: MailboxMessage[] = [
  {
    key: "1:3",
    subject: "*****SPAM***** Dotaz na dodání dřeva",
    from: { name: "Ukázkový zákazník", email: "zakaznik@example.com" },
    replyTo: "zakaznik@example.com",
    date: "2026-11-29T09:00:00Z",
    unread: true,
    spam: true,
    size: 300,
    messageId: "<preview-spam@example.com>",
    body: "Ukázka omylem označené zprávy: Dobrý den, dodáváte dřevo i v sobotu?",
    attachments: [],
  },
  {
    key: "1:2",
    subject: "Dotaz z webu – Jana Nováková",
    from: { name: "DIPISTAV", email: "info@dipistav.cz" },
    replyTo: "jana@example.com",
    date: "2026-10-27T09:00:00Z",
    unread: true,
    size: 500,
    messageId: "<preview-contact@example.com>",
    body: "Dobrý den, je možné si dřevo osobně prohlédnout?\n\nJméno: Jana Nováková\nE-mail: jana@example.com",
    attachments: [],
  },
  {
    key: "1:1",
    subject: "Dotaz na otevírací dobu",
    from: { name: "Petr Dvořák", email: "petr@example.com" },
    replyTo: "petr@example.com",
    date: "2026-10-26T14:00:00Z",
    unread: false,
    size: 400,
    messageId: "<preview-direct@example.com>",
    body: "Dobrý den,\n\nmáte otevřeno také v sobotu?\n\nDěkuji, Petr",
    attachments: [],
  },
];
