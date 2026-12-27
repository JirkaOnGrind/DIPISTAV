import { useEffect, useRef, useState } from "react";
import { RefreshCw, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callAdminMail } from "@/lib/admin-mail-api";

type Subscriber = { email: string; consented_at: string };
type Campaign = {
  id: string;
  subject: string;
  created_at: string;
  total: number;
  pending: number;
  sending: number;
  accepted: number;
  failed: number;
  unknown: number;
  skipped: number;
};

const dateFormat = new Intl.DateTimeFormat("cs-CZ", {
  dateStyle: "medium",
  timeZone: "Europe/Prague",
});
const campaignPath = "/newsletter/campaign";

export function AdminNewsletter({
  active,
  preview,
  onDirtyChange,
}: {
  active: boolean;
  preview: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const previousRequest = useRef<{ content: string; id: string } | null>(null);

  const dirty = Boolean(subject || body || sending);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  useEffect(() => {
    if (!active || preview || sending) return;
    let activeRequest = true;
    Promise.all([
      callAdminMail<{ subscribers: Subscriber[]; configured: boolean }>("/newsletter"),
      callAdminMail<{ campaign: Campaign | null }>(campaignPath),
    ])
      .then(([list, latest]) => {
        if (!activeRequest) return;
        const addresses = new Set(list.subscribers.map(({ email }) => email));
        setSubscribers(list.subscribers);
        setSelection((selected) => new Set([...selected].filter((email) => addresses.has(email))));
        setConfigured(list.configured);
        setCampaign(latest.campaign);
        setLoadError("");
      })
      .catch(() => {
        if (activeRequest) setLoadError("Newsletter se nepodařilo načíst. Zkuste obnovit seznam.");
      })
      .finally(() => {
        if (activeRequest) setLoading(false);
      });
    return () => {
      activeRequest = false;
    };
  }, [active, preview, refresh, sending]);

  const campaignInProgress = Boolean(campaign && campaign.pending + campaign.sending > 0);
  useEffect(() => {
    if (!active || !campaignInProgress || sending) return;
    let activeRequest = true;
    let pending = false;
    const timer = window.setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const latest = await callAdminMail<{ campaign: Campaign | null }>(campaignPath);
        if (activeRequest) setCampaign(latest.campaign);
      } catch {
        // Keep the last known status and retry on the next poll.
      } finally {
        pending = false;
      }
    }, 15_000);
    return () => {
      activeRequest = false;
      window.clearInterval(timer);
    };
  }, [active, campaignInProgress, sending]);

  const needle = query.trim().toLowerCase();
  const visible = subscribers.filter(
    ({ email }) => email.includes(needle) && (!onlySelected || selection.has(email)),
  );
  const allVisibleSelected =
    visible.length > 0 && visible.every(({ email }) => selection.has(email));
  const canSend = configured && !loading && !loadError && !sending && subject.trim() && body.trim();

  function changeSelection(emails: string[], checked: boolean) {
    setSelection((current) => {
      const next = new Set(current);
      emails.forEach((email) => (checked ? next.add(email) : next.delete(email)));
      return next;
    });
  }

  async function send(toEveryone: boolean) {
    if (!canSend) return;
    const count = toEveryone ? subscribers.length : selection.size;
    if (!count) return;
    const audience = toEveryone ? "všem aktivním odběratelům" : "vybraným odběratelům";
    if (!window.confirm(`Odeslat newsletter ${audience} (aktuálně ${count})?`)) return;

    const message = {
      subject: subject.trim(),
      body: body.trim(),
      recipients: toEveryone ? null : [...selection].sort(),
    };
    const content = JSON.stringify(message);
    const id =
      previousRequest.current?.content === content
        ? previousRequest.current.id
        : crypto.randomUUID();
    previousRequest.current = { content, id };
    setSending(true);
    setSendError("");
    try {
      const result = await callAdminMail<{ campaign: Campaign }>(campaignPath, {
        ...message,
        requestId: id,
      });
      setCampaign(result.campaign);
      setSubject("");
      setBody("");
      setSelection(new Set());
      setOnlySelected(false);
      previousRequest.current = null;
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Rozesílku se nepodařilo ověřit.");
    } finally {
      setSending(false);
    }
  }

  if (!active) return null;

  return (
    <section aria-labelledby="newsletter-title">
      <div className="admin-page-heading">
        <div>
          <h1 id="newsletter-title">Newsletter</h1>
          <p>Odběratelé, kteří souhlasili se zasíláním novinek a nabídek.</p>
        </div>
        {!preview ? (
          <Button
            variant="outline"
            disabled={loading || sending}
            onClick={() => {
              setLoading(true);
              setRefresh((value) => value + 1);
            }}
          >
            <RefreshCw /> Obnovit seznam
          </Button>
        ) : null}
      </div>
      {preview ? (
        <p className="admin-notice">
          Odběratele a odesílání uvidíte po přihlášení do administrace.
        </p>
      ) : (
        <>
          {loadError ? (
            <p className="admin-notice admin-error" role="alert">
              {loadError}
            </p>
          ) : null}
          {!loading && !loadError && !configured ? (
            <p className="admin-notice" role="status">
              Odesílání pošty není na hostingu aktivované.
            </p>
          ) : null}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <section
              className="admin-inbox min-w-0 space-y-4 p-4"
              aria-labelledby="newsletter-subscribers"
            >
              <h2 className="font-bold" id="newsletter-subscribers">
                Odběratelé <span className="text-muted-foreground">({subscribers.length})</span>
              </h2>
              <label className="admin-search">
                <Search />
                <Input
                  type="search"
                  aria-label="Hledat odběratele podle e-mailu"
                  placeholder="Hledat podle e-mailu"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={onlySelected}
                  onChange={(event) => setOnlySelected(event.target.checked)}
                />
                Jen vybraní ({selection.size})
              </label>
              {loading ? (
                <p role="status" className="text-sm">
                  Načítám odběratele…
                </p>
              ) : null}
              {!loading && !loadError && !visible.length ? (
                <p className="text-muted-foreground text-sm">
                  {subscribers.length
                    ? "Tomuto filtru neodpovídá žádný odběratel."
                    : "Zatím se nikdo nepřihlásil k odběru."}
                </p>
              ) : null}
              {visible.length ? (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={sending}
                      onChange={(event) =>
                        changeSelection(
                          visible.map(({ email }) => email),
                          event.target.checked,
                        )
                      }
                    />
                    Vybrat zobrazené ({visible.length})
                  </label>
                  <ul className="max-h-96 divide-y overflow-auto">
                    {visible.map(({ email, consented_at: consentedAt }) => (
                      <li key={email}>
                        <label className="flex cursor-pointer items-start gap-2 py-2 text-sm">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selection.has(email)}
                            disabled={sending}
                            onChange={(event) => changeSelection([email], event.target.checked)}
                          />
                          <span className="min-w-0 break-all">{email}</span>
                          <time
                            className="text-muted-foreground ml-auto shrink-0 text-xs"
                            dateTime={consentedAt}
                          >
                            {dateFormat.format(new Date(consentedAt))}
                          </time>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
            <section
              className="admin-inbox min-w-0 space-y-4 p-4"
              aria-labelledby="newsletter-compose"
            >
              <h2 className="font-bold" id="newsletter-compose">
                Napsat newsletter
              </h2>
              <label className="grid gap-1.5 text-sm font-medium">
                Předmět
                <Input
                  value={subject}
                  maxLength={200}
                  disabled={sending}
                  onChange={(event) => setSubject(event.target.value)}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Text e-mailu
                <textarea
                  className="border-input focus-visible:ring-ring min-h-40 w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm font-normal focus-visible:ring-2 focus-visible:outline-none"
                  value={body}
                  maxLength={20_000}
                  disabled={sending}
                  onChange={(event) => setBody(event.target.value)}
                />
              </label>
              <p className="text-muted-foreground text-sm">
                Odesílatel je info@dipistav.cz. Každý e-mail obsahuje odkaz k odhlášení.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!canSend || !selection.size} onClick={() => void send(false)}>
                  <Send /> Odeslat vybraným ({selection.size})
                </Button>
                <Button
                  variant="outline"
                  disabled={!canSend || !subscribers.length}
                  onClick={() => void send(true)}
                >
                  Odeslat všem ({subscribers.length})
                </Button>
              </div>
              {sending ? (
                <p role="status" className="text-sm">
                  Zařazuji rozesílku…
                </p>
              ) : null}
              {sendError ? (
                <p className="admin-notice admin-error" role="alert">
                  {sendError}
                </p>
              ) : null}
              {campaign ? (
                <div className="admin-notice space-y-1 text-sm" role="status">
                  <p className="font-semibold break-words">Rozesílka „{campaign.subject}“</p>
                  <p>
                    Předáno poště {campaign.accepted} z {campaign.total}.
                  </p>
                  {campaignInProgress ? (
                    <p>Ve frontě nebo při odesílání {campaign.pending + campaign.sending}.</p>
                  ) : null}
                  {campaign.failed ? <p>Odeslání selhalo u {campaign.failed} adres.</p> : null}
                  {campaign.unknown ? (
                    <p>Stav odeslání nelze potvrdit u {campaign.unknown} adres.</p>
                  ) : null}
                  {campaign.skipped ? (
                    <p>Přeskočeno po odhlášení odběru {campaign.skipped}.</p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
