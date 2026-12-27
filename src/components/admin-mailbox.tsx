import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ShieldAlert,
  Download,
  LoaderCircle,
  Mail,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MailMessageBody } from "@/components/mail-message-body";
import { attachmentError, encodeAttachments } from "@/lib/mail-attachments";
import { mailbox, MAILBOX_REPLY_LABELS, PREVIEW_MAIL, replySubject } from "@/lib/mailbox";
import type { MailboxMessage, MailboxPage, MailboxReply, MailboxStatus } from "@/lib/mailbox";

type Draft = {
  subject: string;
  body: string;
  files: File[];
  requestId?: string;
  attempted?: boolean;
};
const dateLabel = (value: string) =>
  value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("cs-CZ") : "";
const errorLabel = (error: unknown) =>
  error instanceof Error ? error.message : "Poštu se nepodařilo načíst.";

export function AdminMailbox({
  active,
  preview,
  onDirtyChange,
  onUnreadChange,
}: {
  active: boolean;
  preview: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onUnreadChange: (count: number | null) => void;
}) {
  const [previewRead, setPreviewRead] = useState<string[]>([]);
  const [notificationReload, setNotificationReload] = useState(0);
  const [notificationError, setNotificationError] = useState("");
  const [folder, setFolder] = useState<"inbox" | "deleted" | "spam">("inbox");
  const [previewDeleted, setPreviewDeleted] = useState<string[]>([]);
  const [trashBusy, setTrashBusy] = useState(false);
  const trashGuard = useRef(false);
  const [status, setStatus] = useState<MailboxStatus>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<MailboxPage>();
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<MailboxMessage>();
  const [history, setHistory] = useState<MailboxReply[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [sendError, setSendError] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [reload, setReload] = useState(0);
  const [mobileDetail, setMobileDetail] = useState(false);
  const sendGuard = useRef(false);
  const dirty = Object.values(drafts).some(
    (draft) => Boolean(draft.body.trim()) || draft.files.length > 0,
  );
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    let current = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const configured = preview || (await mailbox.status()).configured;
        const count = !configured
          ? null
          : preview
            ? PREVIEW_MAIL.filter(
                (item) =>
                  item.unread &&
                  !item.spam &&
                  !previewRead.includes(item.key) &&
                  !previewDeleted.includes(item.key),
              ).length
            : (await mailbox.unread()).count;
        if (current) {
          onUnreadChange(count);
          setNotificationError("");
        }
      } catch {
        if (current) {
          onUnreadChange(null);
          setNotificationError(
            "Počet nepřečtených e-mailů se nepodařilo načíst. Zkusíme to znovu automaticky.",
          );
        }
      } finally {
        pending = false;
      }
    };
    void refresh();
    const refreshVisible = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setInterval(refreshVisible, 30_000);
    window.addEventListener("focus", refreshVisible);
    return () => {
      current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
    };
  }, [preview, previewRead, previewDeleted, notificationReload, reload, onUnreadChange]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      setLoading(true);
      setError("");
      try {
        const nextStatus = preview
          ? { configured: true, sending: true, reason: "", sender: "info@dipistav.cz" }
          : await mailbox.status();
        if (!current) return;
        setStatus(nextStatus);
        if (!nextStatus.configured) {
          setData(undefined);
          return;
        }
        const next = preview
          ? {
              messages: PREVIEW_MAIL.filter(
                (item) =>
                  previewDeleted.includes(item.key) === (folder === "deleted") &&
                  (folder === "deleted" || Boolean(item.spam) === (folder === "spam")) &&
                  `${item.subject} ${item.body} ${item.from.email}`
                    .toLocaleLowerCase("cs-CZ")
                    .includes(query.toLocaleLowerCase("cs-CZ")),
              ),
              page: 1,
              pages: 1,
              total: PREVIEW_MAIL.filter(
                (item) =>
                  previewDeleted.includes(item.key) === (folder === "deleted") &&
                  (folder === "deleted" || Boolean(item.spam) === (folder === "spam")) &&
                  `${item.subject} ${item.body} ${item.from.email}`
                    .toLocaleLowerCase("cs-CZ")
                    .includes(query.toLocaleLowerCase("cs-CZ")),
              ).length,
            }
          : await mailbox.list(page, query, folder);
        if (current) {
          setData(
            preview
              ? {
                  ...next,
                  messages: next.messages.map((item) => ({
                    ...item,
                    unread: item.unread && !previewRead.includes(item.key),
                  })),
                }
              : next,
          );
          if (page > next.pages) setPage(next.pages);
        }
      } catch (error) {
        if (current) setError(errorLabel(error));
      } finally {
        pending = false;
        if (current) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 60_000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [active, preview, page, query, reload, folder, previewDeleted, previewRead]);

  useEffect(() => {
    if (!active || !key) return;
    let current = true;
    setDetailLoading(true);
    setDetailError("");
    setSendError("");
    setMessage(undefined);
    setHistory([]);
    setHistoryReady(false);
    const source = preview
      ? Promise.resolve(PREVIEW_MAIL.find((item) => item.key === key)!)
      : mailbox.message(key);
    const replies = preview
      ? Promise.resolve({ messages: [] as MailboxReply[] })
      : mailbox.history(key);
    // History failure must not prevent reading the original message.
    void Promise.allSettled([source, replies]).then(([sourceResult, repliesResult]) => {
      if (!current) return;
      if (sourceResult.status === "fulfilled") {
        setMessage(sourceResult.value);
        const saveRead = preview ? Promise.resolve() : mailbox.markRead(key);
        void saveRead
          .then(() => {
            if (!current) return;
            if (preview) setPreviewRead((keys) => (keys.includes(key) ? keys : [...keys, key]));
            setData((value) =>
              value
                ? {
                    ...value,
                    messages: value.messages.map((item) =>
                      item.key === key ? { ...item, unread: false } : item,
                    ),
                  }
                : value,
            );
            setNotificationReload((value) => value + 1);
          })
          .catch(() => {
            if (current) setDetailError("Přečtení zprávy se nepodařilo uložit. Otevřete ji znovu.");
          });
      } else setDetailError(errorLabel(sourceResult.reason));
      if (repliesResult.status === "fulfilled") {
        setHistory(repliesResult.value.messages);
        setHistoryReady(true);
      } else setSendError("Historii odpovědí se nepodařilo načíst. Před odesláním ji obnovte.");
      setDetailLoading(false);
    });
    return () => {
      current = false;
    };
  }, [active, key, preview, reload]);

  const draft = drafts[key] ?? {
    subject: message ? replySubject(message.subject) : "",
    body: "",
    files: [],
  };
  const attempt = history.find((item) => item.request_id === draft.requestId);
  const locked = Boolean(draft.attempted) && attempt?.status !== "failed";
  function updateDraft(values: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [key]: { ...draft, ...values } }));
    setSendError("");
  }

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (
      !message ||
      message.key !== key ||
      sendGuard.current ||
      trashGuard.current ||
      locked ||
      !historyReady
    )
      return;
    const filesError = attachmentError(draft.files);
    if (filesError) {
      setSendError(filesError);
      return;
    }
    const sourceKey = key;
    const requestId = draft.requestId && !attempt ? draft.requestId : crypto.randomUUID();
    sendGuard.current = true;
    setSending(true);
    setSendError("");
    try {
      // Read files before locking the attempt: a local file error never sends mail.
      const attachments = await encodeAttachments(draft.files);
      setDrafts((current) => ({
        ...current,
        [sourceKey]: { ...draft, requestId, attempted: true },
      }));
      const result: MailboxReply = preview
        ? {
            id: requestId,
            request_id: requestId,
            source_key: sourceKey,
            recipient: message.replyTo,
            subject: draft.subject,
            body: draft.body,
            author_email: "Vývojový náhled",
            created_at: new Date().toISOString(),
            status: "accepted",
            attachments: attachments.map((file) => ({ name: file.name, size: 0 })),
          }
        : await mailbox.reply({
            key: sourceKey,
            requestId,
            subject: draft.subject,
            body: draft.body,
            attachments,
          });
      setHistory((current) => [
        result,
        ...current.filter((item) => item.request_id !== result.request_id),
      ]);
      if (result.status === "accepted")
        setDrafts((current) => {
          const next = { ...current };
          delete next[sourceKey];
          return next;
        });
    } catch (error) {
      setSendError(errorLabel(error));
    } finally {
      sendGuard.current = false;
      setSending(false);
    }
  }

  function changeFolder(next: "inbox" | "deleted" | "spam") {
    setFolder(next);
    setPage(1);
    setData(undefined);
    setKey("");
    setMessage(undefined);
    setMobileDetail(false);
  }

  async function changeDeleted() {
    if (!message || message.key !== key || sending || trashGuard.current) return;
    trashGuard.current = true;
    setTrashBusy(true);
    setDetailError("");
    const sourceKey = key;
    const deleted = folder !== "deleted";
    try {
      if (preview)
        setPreviewDeleted((current) =>
          deleted ? [...current, sourceKey] : current.filter((item) => item !== sourceKey),
        );
      else await mailbox.setDeleted(sourceKey, deleted);
      setNotificationReload((value) => value + 1);
      setKey("");
      setMessage(undefined);
      setData(undefined);
      setMobileDetail(false);
      setReload((value) => value + 1);
    } catch (error) {
      setDetailError(errorLabel(error));
    } finally {
      trashGuard.current = false;
      setTrashBusy(false);
    }
  }

  async function download(section: string) {
    setDownloading(section);
    setDetailError("");
    try {
      const file = await mailbox.attachment(key, section);
      const bytes = Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      // Strip control characters and path separators from untrusted attachment names.
      // eslint-disable-next-line no-control-regex
      link.download = file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_");
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDetailError(errorLabel(error));
    } finally {
      setDownloading("");
    }
  }

  return (
    <>
      {notificationError ? (
        <p className="admin-notice admin-error" role="status">
          {notificationError}
        </p>
      ) : null}
      <section hidden={!active} aria-label="E-maily info@dipistav.cz">
        <div className="admin-page-heading">
          <div>
            <h1>E-maily</h1>
            <p>Schránka info@dipistav.cz · kontaktní formuláře i přímé zprávy</p>
          </div>
          <Button
            variant="outline"
            disabled={loading || sending}
            onClick={() => setReload((value) => value + 1)}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} /> Obnovit
          </Button>
        </div>
        <p className="admin-hint">
          {preview
            ? "Ukázková pošta — odpovědi se pouze simulují."
            : "Doručené zprávy se obnovují každou minutu. Čtení nemění stav zpráv ve webmailu."}
        </p>
        <div className="admin-status-filters" aria-label="Složka e-mailů">
          <button
            aria-pressed={folder === "inbox"}
            disabled={sending || trashBusy}
            onClick={() => changeFolder("inbox")}
          >
            <Mail className="size-4" /> Doručené
          </button>
          <button
            aria-pressed={folder === "spam"}
            disabled={sending || trashBusy}
            onClick={() => changeFolder("spam")}
          >
            <ShieldAlert className="size-4" /> Spam
          </button>
          <button
            aria-pressed={folder === "deleted"}
            disabled={sending || trashBusy}
            onClick={() => changeFolder("deleted")}
          >
            <Trash2 className="size-4" /> Smazané
          </button>
        </div>
        {folder === "spam" && (
          <p className="admin-notice admin-error" role="note">
            <strong>SPAM — pozor na škodlivé zprávy.</strong> Mohou sem chodit podvodné e-maily,
            nebezpečné odkazy a přílohy. Pro jistotu zobrazujeme jen prostý text bez aktivních
            odkazů a stahování příloh. Omylem sem může spadnout i zpráva zákazníka — před odpovědí
            si ověřte odesílatele.
          </p>
        )}
        {error && (
          <p className="admin-notice admin-error" role="alert">
            {error}
          </p>
        )}
        {status && !status.configured ? (
          <div className="admin-empty">
            <Mail />
            <strong>Schránka zatím není připojená</strong>
            <p>{status.reason}</p>
          </div>
        ) : (
          <div className="admin-grid mailbox-grid" data-mobile-detail={mobileDetail}>
            <section
              className="admin-inbox"
              aria-label={
                folder === "spam"
                  ? "Spam"
                  : folder === "deleted"
                    ? "Smazaná pošta"
                    : "Doručená pošta"
              }
            >
              <form
                className="admin-toolbar"
                onSubmit={(event) => {
                  event.preventDefault();
                  setPage(1);
                  setQuery(search.trim());
                }}
              >
                <label className="admin-search">
                  <Search />
                  <Input
                    aria-label="Hledat v e-mailech"
                    placeholder="Odesílatel nebo text zprávy…"
                    value={search}
                    maxLength={100}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <Button type="submit" variant="outline" disabled={loading}>
                  Hledat
                </Button>
              </form>
              {loading && (
                <p className="admin-hint" role="status">
                  Načítám poštu…
                </p>
              )}
              {!loading && data?.messages.length === 0 && (
                <div className="admin-empty">
                  <Mail />
                  <strong>
                    {query
                      ? "Hledání neodpovídá žádná zpráva"
                      : folder === "deleted"
                        ? "Žádné smazané e-maily"
                        : folder === "spam"
                          ? "Žádný spam"
                          : "Zatím žádná doručená pošta"}
                  </strong>
                </div>
              )}
              <ul className="admin-entry-list mailbox-list">
                {data?.messages.map((item) => (
                  <li key={item.key} data-selected={key === item.key}>
                    <button
                      className="mailbox-message-open"
                      aria-current={key === item.key ? "true" : undefined}
                      disabled={sending || trashBusy}
                      onClick={() => {
                        setKey(item.key);
                        setMobileDetail(true);
                      }}
                    >
                      <span>
                        <strong>{item.from.name || item.from.email || "Neznámý odesílatel"}</strong>
                        <time dateTime={item.date}>{dateLabel(item.date)}</time>
                      </span>
                      <span>{item.subject}</span>
                      <small>
                        {item.from.email}
                        {item.unread ? " · Nepřečteno ve schránce" : ""}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="admin-list-footer mailbox-pagination">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Předchozí
                </Button>
                <span>{data ? `${data.page} / ${data.pages} · ${data.total} zpráv` : ""}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!data || page >= data.pages || loading}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Další
                </Button>
              </div>
            </section>
            <aside className="admin-detail" aria-label="Detail e-mailu">
              <Button
                className="admin-mobile-back"
                variant="ghost"
                disabled={sending || trashBusy}
                onClick={() => setMobileDetail(false)}
              >
                <ArrowLeft /> Zpět na poštu
              </Button>
              {detailLoading && (
                <p role="status">
                  <LoaderCircle className="size-4 animate-spin" /> Načítám zprávu…
                </p>
              )}
              {detailError && (
                <p className="admin-notice admin-error" role="alert">
                  {detailError}
                </p>
              )}
              {!key && (
                <div className="admin-empty">
                  <Mail />
                  <strong>Vyberte e-mail ze seznamu</strong>
                  <p>Zprávu si zde přečtete a odpovíte jejímu odesílateli.</p>
                </div>
              )}
              {message && (
                <>
                  <div className="admin-detail-heading">
                    <div>
                      <h2>{message.subject}</h2>
                      <p>
                        {message.from.name} &lt;{message.from.email || "neznámá adresa"}&gt;
                      </p>
                      <p>{dateLabel(message.date)}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={sending || trashBusy || detailLoading}
                      onClick={changeDeleted}
                    >
                      {folder === "deleted" ? <Undo2 /> : <Trash2 />}
                      {folder === "deleted" ? "Obnovit e-mail" : "Smazat e-mail"}
                    </Button>
                  </div>
                  {message.spam && folder !== "spam" && (
                    <p className="admin-notice admin-error" role="note">
                      SPAM — zpráva může být škodlivá. Odkazy a přílohy jsou blokované. Před
                      odpovědí si ověřte odesílatele.
                    </p>
                  )}
                  <MailMessageBody
                    key={message.key}
                    body={message.body}
                    html={message.html}
                    spam={message.spam}
                  />
                  {message.attachments.length > 0 && (
                    <section className="admin-detail-section">
                      <h3>Přílohy</h3>
                      {message.attachments.map((file) => (
                        <Button
                          key={file.section}
                          variant="outline"
                          disabled={Boolean(downloading)}
                          onClick={() => download(file.section)}
                        >
                          <Download /> {file.name} · {Math.ceil(file.size / 1024)} kB
                        </Button>
                      ))}
                    </section>
                  )}
                  <section className="admin-detail-section">
                    <h3>Odpovědět</h3>
                    <p className="admin-hint">
                      Z: info@dipistav.cz
                      <br />
                      Komu: {message.replyTo || "Adresa pro odpověď není dostupná"}
                    </p>
                    {status && !status.sending && (
                      <p className="admin-notice">Odesílání ještě není aktivované.</p>
                    )}
                    <form className="mailbox-compose" onSubmit={sendReply}>
                      <label>
                        Předmět
                        <Input
                          value={draft.subject}
                          maxLength={200}
                          required
                          disabled={locked || sending}
                          onChange={(event) =>
                            updateDraft({
                              subject: event.target.value,
                              requestId: undefined,
                              attempted: false,
                            })
                          }
                        />
                      </label>
                      <label>
                        Odpověď
                        <textarea
                          className="admin-input"
                          rows={7}
                          value={draft.body}
                          maxLength={20000}
                          required
                          disabled={locked || sending}
                          onChange={(event) =>
                            updateDraft({
                              body: event.target.value,
                              requestId: undefined,
                              attempted: false,
                            })
                          }
                        />
                      </label>
                      <label className="mailbox-file-label">
                        <Paperclip /> Přílohy PDF, JPG, PNG · nejvýše 10 MB
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.jpg,.jpeg,.png"
                          disabled={locked || sending}
                          onChange={(event) => {
                            const files = [...draft.files, ...Array.from(event.target.files ?? [])];
                            const error = attachmentError(files);
                            if (error) setSendError(error);
                            else updateDraft({ files, requestId: undefined, attempted: false });
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {draft.files.map((file, index) => (
                        <div key={`${file.name}-${index}`} className="mailbox-file">
                          {file.name}
                          <button
                            type="button"
                            aria-label={`Odebrat ${file.name}`}
                            disabled={locked || sending}
                            onClick={() =>
                              updateDraft({
                                files: draft.files.filter((_, i) => i !== index),
                                requestId: undefined,
                                attempted: false,
                              })
                            }
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                      ))}
                      {sendError && (
                        <p className="admin-notice admin-error" role="alert">
                          {sendError}
                        </p>
                      )}
                      {locked && (
                        <div className="admin-notice">
                          <p>
                            {attempt
                              ? MAILBOX_REPLY_LABELS[attempt.status]
                              : "Výsledek odesílání zatím není známý. Obnovte historii; zprávu neposílejte znovu bez ověření."}
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setReload((value) => value + 1)}
                          >
                            Obnovit historii
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Ověřili jste výsledek předchozího odeslání? Nová odpověď bude samostatná zpráva.",
                                )
                              )
                                updateDraft({
                                  body: "",
                                  files: [],
                                  requestId: undefined,
                                  attempted: false,
                                });
                            }}
                          >
                            Výsledek ověřen · nová odpověď
                          </Button>
                        </div>
                      )}
                      <Button
                        type="submit"
                        disabled={
                          sending ||
                          locked ||
                          !historyReady ||
                          !message.replyTo ||
                          !status?.sending ||
                          !draft.body.trim() ||
                          !draft.subject.trim() ||
                          Boolean(sendError)
                        }
                      >
                        {sending ? <LoaderCircle className="animate-spin" /> : <Send />}
                        {preview ? "Simulovat odpověď" : "Odeslat odpověď"}
                      </Button>
                    </form>
                  </section>
                  <section className="admin-detail-section">
                    <h3>Historie odpovědí z administrace</h3>
                    {!history.length && (
                      <p className="admin-hint">K této zprávě zatím není uložená odpověď.</p>
                    )}
                    {history.map((reply) => (
                      <article key={reply.id} className="mailbox-history">
                        <strong>{MAILBOX_REPLY_LABELS[reply.status]}</strong>
                        <p className="admin-hint">
                          {dateLabel(reply.created_at)} · {reply.author_email}
                          <br />
                          Komu: {reply.recipient}
                        </p>
                        <strong>{reply.subject}</strong>
                        <p className="mailbox-body">{reply.body}</p>
                        {reply.attachments.map((file, index) => (
                          <p key={index} className="admin-hint">
                            Příloha: {file.name}
                          </p>
                        ))}
                      </article>
                    ))}
                  </section>
                </>
              )}
              <a
                className="admin-phone-link"
                href="https://webmail.cesky-hosting.cz/?_task=mail&_mbox=INBOX"
                target="_blank"
                rel="noopener noreferrer"
              >
                Otevřít webmail
              </a>
            </aside>
          </div>
        )}
      </section>
    </>
  );
}
