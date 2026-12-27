import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  FileText,
  LoaderCircle,
  Mail,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_MAIL_TEMPLATES,
  MAIL_VARIABLES,
  mailEntryTitle,
  mailValidationError,
  renderMailTemplate,
  type EntryMessage,
  type MailTemplate,
} from "@/lib/admin-mail";
import {
  callAdminMail,
  sendAdminMail,
  MailServiceError,
  type MailServiceStatus,
} from "@/lib/admin-mail-api";
import type { AdminEntry } from "@/lib/order-system";
import { supabase } from "@/lib/supabase";
import { attachmentError, encodeAttachments } from "@/lib/mail-attachments";

type Draft = {
  subject: string;
  body: string;
  requestId: string;
  attempted: boolean;
  files: File[];
};
const messageLabels: Record<EntryMessage["status"], string> = {
  sending: "Odesílání zahájeno · výsledek zatím není potvrzen",
  accepted: "Předáno poštovnímu serveru",
  failed: "Nepodařilo se odeslat",
  unknown: "Výsledek není jistý · ověřte ve firemní schránce",
};
const emptyTemplate = (): MailTemplate => ({
  id: crypto.randomUUID(),
  name: "",
  subject: "",
  body: "Dobrý den,\n\n\n\nPřejeme hezký den,\n{{podpis}}",
  flow: "all",
});

export function AdminMailPanel({
  entry,
  preview,
  managing,
  onManagingChange,
  onDirtyChange,
}: {
  entry?: AdminEntry;
  preview: boolean;
  managing: boolean;
  onManagingChange: (value: boolean) => void;
  onDirtyChange: (value: boolean) => void;
}) {
  const [templates, setTemplates] = useState<MailTemplate[]>(preview ? DEFAULT_MAIL_TEMPLATES : []);
  const [templatesReady, setTemplatesReady] = useState(false);
  const [templatesError, setTemplatesError] = useState("");
  const [service, setService] = useState<MailServiceStatus | null>(null);
  const [serviceError, setServiceError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [templateId, setTemplateId] = useState("");
  const [messages, setMessages] = useState<Record<string, EntryMessage[]>>({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const sendLock = useRef(false);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const [editor, setEditor] = useState<MailTemplate | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorNotice, setEditorNotice] = useState("");
  const [reload, setReload] = useState(0);
  const entryKey = entry?.id ?? "";
  const draft = drafts[entryKey] ?? {
    subject: entry ? `Re: ${mailEntryTitle(entry)} · DIPISTAV` : "",
    body: "",
    requestId: "",
    attempted: false,
    files: [],
  };

  useEffect(() => {
    let active = true;
    setTemplatesReady(false);
    setTemplatesError("");
    if (preview) {
      setTemplatesReady(true);
      setService({ configured: false, sender: "info@dipistav.cz" });
      return;
    }
    supabase
      ?.from("email_templates")
      .select("id, name, subject, body, flow, updated_at")
      .order("name")
      .then(({ data, error }) => {
        if (!active) return;
        setTemplatesReady(true);
        if (error)
          setTemplatesError(
            "Šablony nelze načíst. Ověřte nasazení databázové migrace a zkuste to znovu.",
          );
        else setTemplates((data ?? []) as MailTemplate[]);
      });
    callAdminMail<MailServiceStatus>("/status")
      .then((status) => {
        if (active) {
          setService(status);
          setServiceError("");
        }
      })
      .catch(() => {
        if (active) {
          setService({ configured: false, sender: "info@dipistav.cz" });
          setServiceError("Poštovní služba není dostupná. Je potřeba dokončit její nastavení.");
        }
      });
    return () => {
      active = false;
    };
  }, [preview, reload]);

  useEffect(() => {
    setHistoryError("");
    setHistoryLoading(false);
    if (preview || !entry?.databaseId || !supabase) return;
    let active = true;
    setHistoryLoading(true);
    setHistoryError("");
    supabase
      .from("entry_messages")
      .select(
        "id, entry_id, request_id, recipient, subject, body, author_email, created_at, status, attachments",
      )
      .eq("entry_id", entry.databaseId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        setHistoryLoading(false);
        if (error)
          setHistoryError(
            "Historii nelze načíst. Zkuste ji obnovit; před opakováním odesílání ověřte výsledek.",
          );
        else setMessages((current) => ({ ...current, [entry.id]: (data ?? []) as EntryMessage[] }));
      });
    return () => {
      active = false;
    };
  }, [entry?.databaseId, entry?.id, preview, reload]);

  const history = messages[entryKey] ?? [];
  const attemptResult = draft.requestId
    ? history.find((message) => message.request_id === draft.requestId)
    : undefined;
  const locked = draft.attempted && attemptResult?.status !== "failed";
  const dirty =
    Object.values(drafts).some((item) => Boolean(item.body.trim()) || item.files.length > 0) ||
    Boolean(
      editor &&
      JSON.stringify(editor) !== JSON.stringify(templates.find((item) => item.id === editor.id)),
    );
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  function updateDraft(values: Partial<Draft>) {
    if (!entry) return;
    setDrafts((current) => ({
      ...current,
      [entry.id]: { ...draft, ...values, requestId: "", attempted: false },
    }));
    setNotices((current) => ({ ...current, [entry.id]: "" }));
  }

  function applyTemplate() {
    const template = templates.find((item) => item.id === templateId);
    if (!entry || !template) return;
    if (draft.body.trim() && !window.confirm("Nahradit rozepsanou odpověď vybranou šablonou?"))
      return;
    updateDraft(renderMailTemplate(template, entry));
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!entry || sendLock.current) return;
    const validation =
      mailValidationError(draft.subject, draft.body) || attachmentError(draft.files);
    if (validation) {
      setNotices((current) => ({ ...current, [entry.id]: validation }));
      return;
    }
    if (!preview && (!service?.configured || !entry.databaseId || historyError || historyLoading))
      return;
    // Keep the same request ID after a network failure. The server reserves it
    // atomically, so retries and concurrent clicks cannot send a second copy.
    if (attemptResult && attemptResult.status !== "failed") return;
    const requestId =
      attemptResult?.status === "failed"
        ? crypto.randomUUID()
        : draft.requestId || crypto.randomUUID();
    const submitted = { ...draft, requestId, attempted: true };
    setDrafts((current) => ({ ...current, [entry.id]: submitted }));
    sendLock.current = true;
    setSendingId(entry.id);
    setNotices((current) => ({ ...current, [entry.id]: "" }));
    let requestStarted = false;
    try {
      const attachments = preview ? [] : await encodeAttachments(draft.files);
      requestStarted = !preview;
      const message: EntryMessage = preview
        ? {
            id: crypto.randomUUID(),
            entry_id: entry.id,
            request_id: requestId,
            recipient: entry.email,
            subject: draft.subject,
            body: draft.body,
            author_email: "Vývojový náhled",
            created_at: new Date().toISOString(),
            status: "accepted",
            attachments: draft.files.map((file) => ({
              name: file.name,
              size: file.size,
              contentType: file.type,
              sha256: "",
            })),
          }
        : await sendAdminMail({
            entryId: entry.databaseId!,
            requestId,
            subject: draft.subject,
            body: draft.body,
            attachments,
          });
      setMessages((current) => ({
        ...current,
        [entry.id]: [
          message,
          ...(current[entry.id] ?? []).filter((item) => item.request_id !== requestId),
        ],
      }));
      setNotices((current) => ({
        ...current,
        [entry.id]: preview
          ? "Simulace dokončena. Žádný e-mail nebyl odeslán."
          : messageLabels[message.status],
      }));
      if (message.status === "accepted") {
        setDrafts((current) => ({
          ...current,
          [entry.id]: {
            subject: `Re: ${mailEntryTitle(entry)} · DIPISTAV`,
            body: "",
            requestId: "",
            attempted: false,
            files: [],
          },
        }));
      }
    } catch (error) {
      if (!requestStarted || (error instanceof MailServiceError && error.safeToEdit)) {
        setDrafts((current) => ({
          ...current,
          [entry.id]: { ...submitted, requestId: "", attempted: false },
        }));
      }
      setNotices((current) => ({
        ...current,
        [entry.id]:
          error instanceof Error
            ? error.message
            : "Odesílání se nezdařilo. Koncept zůstal zachován.",
      }));
      setReload((current) => current + 1);
    } finally {
      sendLock.current = false;
      setSendingId(null);
    }
  }

  async function saveTemplate(event: React.FormEvent) {
    event.preventDefault();
    if (!editor || saving) return;
    const unknownTokens = [
      ...(editor.subject + editor.body).matchAll(/\{\{\s*(\w+)\s*\}\}/g),
    ].filter((match) => !MAIL_VARIABLES.some(([key]) => key === match[1]));
    if (
      !editor.name.trim() ||
      !editor.subject.trim() ||
      !editor.body.trim() ||
      /[\r\n\0]/.test(editor.subject) ||
      unknownTokens.length
    ) {
      setEditorNotice("Vyplňte název, předmět a text. Použijte pouze uvedené proměnné.");
      return;
    }
    setSaving(true);
    setEditorNotice("");
    const payload = {
      id: editor.id,
      name: editor.name.trim(),
      subject: editor.subject,
      body: editor.body,
      flow: editor.flow,
    };
    try {
      let saved = payload as MailTemplate;
      if (!preview) {
        if (!supabase) throw new Error("Přihlaste se znovu.");
        const exists = templates.some((item) => item.id === editor.id);
        const query = exists
          ? supabase
              .from("email_templates")
              .update(payload)
              .eq("id", editor.id)
              .eq("updated_at", editor.updated_at ?? "")
          : supabase.from("email_templates").insert(payload);
        const { data, error } = await query.select().single();
        if (error)
          throw new Error(
            "Šablonu nelze uložit. Mohla ji změnit jiná osoba; obnovte šablony a zkuste to znovu.",
          );
        saved = data as MailTemplate;
      }
      setTemplates((current) =>
        [...current.filter((item) => item.id !== saved.id), saved].sort((a, b) =>
          a.name.localeCompare(b.name, "cs"),
        ),
      );
      setEditor(saved);
      setEditorNotice(
        preview
          ? "Šablona uložena pro tento náhled."
          : "Šablona je uložená a dostupná všem administrátorům.",
      );
    } catch (error) {
      setEditorNotice(error instanceof Error ? error.message : "Šablonu nelze uložit.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTemplate() {
    if (
      !editor ||
      saving ||
      !window.confirm(`Smazat šablonu „${editor.name}“ pro všechny administrátory?`)
    )
      return;
    setSaving(true);
    try {
      if (!preview) {
        if (!supabase) throw new Error("Přihlaste se znovu.");
        const { data, error } = await supabase
          .from("email_templates")
          .delete()
          .eq("id", editor.id)
          .eq("updated_at", editor.updated_at ?? "")
          .select("id");
        if (error || !data?.length)
          throw new Error("Šablonu nelze smazat. Obnovte šablony a zkuste to znovu.");
      }
      setTemplates((current) => current.filter((item) => item.id !== editor.id));
      setEditor(null);
      setEditorNotice("Šablona byla smazána.");
    } catch (error) {
      setEditorNotice(error instanceof Error ? error.message : "Šablonu nelze smazat.");
    } finally {
      setSaving(false);
    }
  }

  if (managing)
    return (
      <section className="admin-mail-panel" aria-label="Správa e-mailových šablon">
        <div className="admin-section-heading">
          <div>
            <h3>Šablony e-mailů</h3>
            <p>Společné pro celý tým. Při použití se doplní údaje zákazníka.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onManagingChange(false)}>
            <ChevronLeft /> Zpět
          </Button>
        </div>
        {preview ? (
          <p className="admin-notice">Náhled: změny šablon platí pouze do obnovení stránky.</p>
        ) : null}
        {templatesError ? (
          <p className="admin-notice admin-error" role="alert">
            {templatesError}
          </p>
        ) : null}
        <div className="admin-template-list">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              aria-pressed={editor?.id === template.id}
              disabled={saving}
              onClick={() => {
                if (
                  editor &&
                  JSON.stringify(editor) !==
                    JSON.stringify(templates.find((item) => item.id === editor.id)) &&
                  !window.confirm("Zahodit neuložené změny šablony?")
                )
                  return;
                setEditor(template);
                setEditorNotice("");
              }}
            >
              <FileText className="size-4" />
              <span>
                {template.name}
                <small>
                  {template.flow === "order"
                    ? "Objednávky"
                    : template.flow === "pergola_inquiry"
                      ? "Poptávky pergol"
                      : "Všechny záznamy"}
                </small>
              </span>
            </button>
          ))}
          <Button
            variant="outline"
            disabled={!templatesReady || saving || Boolean(templatesError)}
            onClick={() => {
              if (
                editor &&
                JSON.stringify(editor) !==
                  JSON.stringify(templates.find((item) => item.id === editor.id)) &&
                !window.confirm("Zahodit neuložené změny šablony?")
              )
                return;
              setEditor(emptyTemplate());
              setEditorNotice("");
            }}
          >
            <Plus /> Nová šablona
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={saving}
          onClick={() => setReload((current) => current + 1)}
        >
          <RefreshCw /> Obnovit šablony
        </Button>
        {editor ? (
          <form className="admin-mail-form" onSubmit={saveTemplate}>
            <label>
              Název šablony
              <Input
                required
                maxLength={100}
                value={editor.name}
                disabled={saving}
                onChange={(event) => setEditor({ ...editor, name: event.target.value })}
              />
            </label>
            <label>
              Použít pro
              <select
                className="admin-input"
                value={editor.flow}
                disabled={saving}
                onChange={(event) =>
                  setEditor({ ...editor, flow: event.target.value as MailTemplate["flow"] })
                }
              >
                <option value="all">Všechny záznamy</option>
                <option value="order">Objednávky</option>
                <option value="pergola_inquiry">Poptávky pergol</option>
              </select>
            </label>
            <label>
              Předmět
              <Input
                required
                maxLength={200}
                value={editor.subject}
                disabled={saving}
                onChange={(event) => setEditor({ ...editor, subject: event.target.value })}
              />
            </label>
            <label>
              Text šablony
              <textarea
                className="admin-input admin-textarea"
                required
                maxLength={20000}
                rows={12}
                aria-label="Text šablony"
                value={editor.body}
                disabled={saving}
                onChange={(event) => setEditor({ ...editor, body: event.target.value })}
              />
            </label>
            <details className="admin-variables" open>
              <summary>Automaticky doplňované údaje</summary>
              <p>Kliknutím vložíte proměnnou na konec textu. Do předmětu ji můžete napsat ručně.</p>
              <div>
                {MAIL_VARIABLES.map(([key, label]) => (
                  <button
                    type="button"
                    disabled={saving}
                    title={label}
                    key={key}
                    onClick={() => setEditor({ ...editor, body: `${editor.body}{{${key}}}` })}
                  >{`{{${key}}}`}</button>
                ))}
              </div>
            </details>
            <p className="admin-hint">
              Používejte přirozené „Dobrý den“. Neslibujte termín ani dostupnost, dokud je nemáte
              ověřené.
            </p>
            <div className="admin-mail-actions">
              <Button type="submit" disabled={saving}>
                {saving ? <LoaderCircle className="animate-spin" /> : <Save />} Uložit šablonu
              </Button>
              {templates.some((item) => item.id === editor.id) ? (
                <Button type="button" variant="ghost" disabled={saving} onClick={deleteTemplate}>
                  <Trash2 /> Smazat
                </Button>
              ) : null}
            </div>
          </form>
        ) : (
          <p className="admin-empty">Vyberte šablonu k úpravě, nebo vytvořte novou.</p>
        )}
        {editorNotice ? (
          <p className="admin-notice" role="status">
            {editorNotice}
          </p>
        ) : null}
      </section>
    );

  return (
    <section className="admin-mail-panel" aria-label="Komunikace se zákazníkem">
      <div className="admin-section-heading">
        <div>
          <h3>Odpovědět zákazníkovi</h3>
          <p>Vyberte šablonu, upravte text a odešlete.</p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => onManagingChange(true)}>
          <FileText /> Šablony
        </Button>
      </div>
      {!entry ? (
        <p className="admin-empty">Vyberte záznam ze seznamu.</p>
      ) : (
        <>
          <div className="admin-mail-address">
            <span>Komu</span>
            <strong>{entry.customerName}</strong>
            <span>{entry.email}</span>
            <span>Od: DIPISTAV &lt;info@dipistav.cz&gt;</span>
          </div>
          {preview ? (
            <p className="admin-notice">Vývojový náhled · odesílání je pouze simulované.</p>
          ) : !service?.configured ? (
            <p className="admin-notice">
              {service
                ? serviceError ||
                  "Odesílání ještě není nastavené. Je potřeba dokončit nastavení poštovní služby."
                : "Ověřuji dostupnost odesílání…"}{" "}
              Text si můžete připravit už teď.
              <button
                className="admin-text-link"
                type="button"
                onClick={() => setReload((current) => current + 1)}
              >
                Ověřit znovu
              </button>
            </p>
          ) : null}
          <div className="admin-template-picker">
            <label htmlFor="reply-template">Šablona</label>
            <select
              id="reply-template"
              className="admin-input"
              value={templateId}
              disabled={!templatesReady || locked || sendingId === entry.id}
              onChange={(event) => setTemplateId(event.target.value)}
            >
              <option value="">Vybrat šablonu…</option>
              {templates
                .filter((template) => template.flow === "all" || template.flow === entry.flow)
                .map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={
                !templates.some(
                  (template) =>
                    template.id === templateId &&
                    (template.flow === "all" || template.flow === entry.flow),
                ) ||
                locked ||
                sendingId === entry.id
              }
              onClick={applyTemplate}
            >
              Použít
            </Button>
          </div>
          {templatesError ? (
            <p className="admin-notice admin-error" role="alert">
              {templatesError}
            </p>
          ) : null}
          <form className="admin-mail-form" onSubmit={send}>
            <label>
              Předmět
              <Input
                required
                maxLength={200}
                value={draft.subject}
                disabled={locked || sendingId === entry.id}
                onChange={(event) => updateDraft({ subject: event.target.value })}
              />
            </label>
            <label>
              Zpráva
              <textarea
                className="admin-input admin-textarea"
                required
                maxLength={20000}
                rows={11}
                aria-label="Zpráva"
                value={draft.body}
                disabled={locked || sendingId === entry.id}
                placeholder="Dobrý den,…"
                onChange={(event) => updateDraft({ body: event.target.value })}
              />
            </label>
            <p className="admin-hint">
              Údaje už jsou doplněné. Text můžete upravit vlastními slovy. Odpovědi zákazníka
              přijdou do firemní schránky.
            </p>
            <div className="admin-mail-actions">
              <input
                ref={attachmentInput}
                type="file"
                hidden
                multiple
                disabled={locked || sendingId === entry.id}
                accept=".pdf,.jpg,.jpeg,.png"
                aria-label="Vybrat přílohy"
                onChange={(event) => {
                  const files = [...draft.files, ...Array.from(event.target.files ?? [])];
                  const error = attachmentError(files);
                  if (error) setNotices((current) => ({ ...current, [entry.id]: error }));
                  else updateDraft({ files });
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Přiložit soubor (PDF, JPG, PNG)"
                aria-label="Přiložit soubor"
                disabled={locked || sendingId === entry.id}
                onClick={() => attachmentInput.current?.click()}
              >
                <Paperclip />
              </Button>
              <Button
                type="submit"
                disabled={
                  sendLock.current ||
                  (!preview && (!service?.configured || historyLoading || Boolean(historyError))) ||
                  Boolean(attemptResult && attemptResult.status !== "failed") ||
                  !draft.body.trim()
                }
              >
                {sendingId === entry.id ? <LoaderCircle className="animate-spin" /> : <Send />}
                {sendingId === entry.id
                  ? "Odesílám…"
                  : preview
                    ? "Vyzkoušet odeslání"
                    : draft.attempted
                      ? "Zkusit znovu bezpečně"
                      : "Odeslat e-mail"}
              </Button>
              <span className="admin-hint">
                {draft.body.length.toLocaleString("cs-CZ")} / 20 000 znaků
              </span>
            </div>
            <p className="admin-hint">PDF, JPG, PNG · přílohy celkem do 10 MB</p>
            {draft.files.length > 0 ? (
              <ul className="admin-attachments" aria-label="Přílohy zprávy">
                {draft.files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <Paperclip aria-hidden="true" />
                    <span>
                      {file.name}{" "}
                      <small>
                        {(file.size / 1024).toLocaleString("cs-CZ", { maximumFractionDigits: 0 })}{" "}
                        kB
                      </small>
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Odebrat ${file.name}`}
                      disabled={locked || sendingId === entry.id}
                      onClick={() =>
                        updateDraft({
                          files: draft.files.filter((_, position) => position !== index),
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </form>
          {notices[entryKey] ? (
            <p className="admin-notice" role="status">
              {notices[entryKey]}
            </p>
          ) : null}
          {locked ? (
            <p className="admin-notice">
              Koncept je uzamčený, dokud není výsledek ověřený. Neodesílejte novou kopii; obnovte
              historii a případně ověřte zprávu ve firemní schránce.
              {attemptResult?.status === "accepted" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateDraft({
                      subject: `Re: ${mailEntryTitle(entry)} · DIPISTAV`,
                      body: "",
                      files: [],
                    })
                  }
                >
                  <Check /> Nová odpověď
                </Button>
              ) : null}
              {attemptResult && attemptResult.status !== "accepted" && sendingId !== entry.id ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Ověřili jste výsledek ve firemní schránce? Nová odpověď bude samostatný e-mail. Původní pokus zůstane v historii.",
                      )
                    )
                      updateDraft({
                        subject: `Re: ${mailEntryTitle(entry)} · DIPISTAV`,
                        body: "",
                        files: [],
                      });
                  }}
                >
                  Výsledek ověřen · nová odpověď
                </Button>
              ) : null}
            </p>
          ) : null}
          <section className="admin-mail-history">
            <div className="admin-section-heading">
              <h3>
                Historie komunikace <span>{history.length}</span>
              </h3>
              <Button
                size="sm"
                variant="ghost"
                disabled={historyLoading}
                onClick={() => setReload((current) => current + 1)}
              >
                <RefreshCw className={historyLoading ? "animate-spin" : ""} /> Obnovit
              </Button>
            </div>
            {historyError ? (
              <p className="admin-notice admin-error" role="alert">
                {historyError}
              </p>
            ) : historyLoading ? (
              <p className="admin-hint" role="status">
                Načítám historii…
              </p>
            ) : history.length === 0 ? (
              <p className="admin-empty">
                <Mail className="size-5" />
                Zatím žádné zprávy. První odpověď se objeví tady.
              </p>
            ) : (
              history.map((message) => (
                <details className="admin-message" key={message.id}>
                  <summary>
                    <span>
                      {message.subject}
                      <small>
                        {preview ? "Simulace · " : ""}
                        {messageLabels[message.status]}
                      </small>
                    </span>
                    <time dateTime={message.created_at}>
                      {new Intl.DateTimeFormat("cs-CZ", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(new Date(message.created_at))}
                    </time>
                  </summary>
                  <p className="admin-hint">
                    {message.author_email} → {message.recipient}
                  </p>
                  <p className="admin-message-body">{message.body}</p>
                  {message.attachments?.length ? (
                    <p className="admin-hint">
                      Přílohy: {message.attachments.map((file) => file.name).join(", ")}
                    </p>
                  ) : null}
                </details>
              ))
            )}
          </section>
        </>
      )}
    </section>
  );
}
