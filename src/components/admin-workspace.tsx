import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  LoaderCircle,
  LogOut,
  Mail,
  MailPlus,
  Phone,
  Search,
  ShoppingCart,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminMailPanel } from "@/components/admin-mail-panel";
import { AdminMailbox } from "@/components/admin-mailbox";
import { AdminNewsletter } from "@/components/admin-newsletter";
import type { AdminEntry, EntryStatus, FlowType } from "@/lib/order-system";
import { formatCurrency } from "@/lib/site";

const STATUS_LABEL: Record<EntryStatus, string> = {
  new: "Nové",
  in_progress: "V řešení",
  done: "Hotovo",
};
const STATUSES: EntryStatus[] = ["new", "in_progress", "done"];

function StatusBadge({ status }: { status: EntryStatus }) {
  return (
    <span className="admin-status" data-status={status}>
      <span />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function AdminWorkspace({
  entries,
  filteredEntries,
  selected,
  preview,
  loading,
  error,
  flowFilter,
  statusFilter,
  query,
  onFlowFilter,
  onStatusFilter,
  onQuery,
  onSelect,
  onStatusChange,
  onDeletedChange,
  onLogout,
}: {
  entries: AdminEntry[];
  filteredEntries: AdminEntry[];
  selected?: AdminEntry;
  preview: boolean;
  loading: boolean;
  error: string;
  flowFilter: "all" | FlowType;
  statusFilter: "active" | "all" | "deleted" | EntryStatus;
  query: string;
  onFlowFilter: (value: "all" | FlowType) => void;
  onStatusFilter: (value: "active" | "all" | "deleted" | EntryStatus) => void;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
  onStatusChange: (entry: AdminEntry, status: EntryStatus) => Promise<void>;
  onDeletedChange: (entry: AdminEntry, deleted: boolean) => Promise<boolean>;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<"detail" | "mail">("detail");
  const [managing, setManaging] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [mailboxDraft, setMailboxDraft] = useState(false);
  const [newsletterDraft, setNewsletterDraft] = useState(false);
  const [section, setSection] = useState<"entries" | "mailbox" | "newsletter">("entries");
  const [unreadMail, setUnreadMail] = useState<number | null>(null);
  const activeEntries = entries.filter((entry) => !entry.deletedAt);
  const unreadEntries = activeEntries.filter((entry) => !entry.readAt).length;
  const detailRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!hasDraft && !mailboxDraft && !newsletterDraft) return;
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [hasDraft, mailboxDraft, newsletterDraft]);

  function selectEntry(id: string, reply = false) {
    onSelect(id);
    setTab(reply ? "mail" : "detail");
    setManaging(false);
    setMobileDetail(true);
    // Move keyboard focus into the detail, and bring it into view on mobile.
    requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      if (window.innerWidth < 1024)
        detailRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }

  async function changeStatus(value: EntryStatus) {
    if (!selected || statusBusy) return;
    setStatusBusy(true);
    try {
      await onStatusChange(selected, value);
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <div className="admin-app">
      <header className="admin-header">
        <div className="admin-header-inner">
          <a href="/administrace" className="admin-brand">
            <img src="/images/logo-dipimobil.webp" alt="" />
            <strong>DIPISTAV</strong>
            <span>Administrace</span>
          </a>
          <div className="admin-header-actions">
            {preview ? <span className="admin-preview-label">Vývojový náhled</span> : null}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (
                  (!hasDraft && !mailboxDraft && !newsletterDraft) ||
                  window.confirm(
                    "Odhlásit se a zahodit rozepsané zprávy a neuložené změny šablon?",
                  )
                )
                  onLogout();
              }}
            >
              <LogOut />
              <span>Odhlásit</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="admin-main">
        <nav className="admin-status-filters mailbox-nav" aria-label="Část administrace">
          <button aria-pressed={section === "entries"} onClick={() => setSection("entries")}>
            <FileText className="size-4" /> Objednávky a poptávky
            {unreadEntries > 0 ? (
              <span
                className="admin-notification-badge"
                aria-label={`Nepřečtené objednávky a poptávky: ${unreadEntries}`}
                role="status"
              >
                {unreadEntries}
              </span>
            ) : null}
          </button>
          <button aria-pressed={section === "mailbox"} onClick={() => setSection("mailbox")}>
            <Mail className="size-4" /> E-maily
            {unreadMail !== null && unreadMail > 0 ? (
              <span
                className="admin-notification-badge"
                aria-label={`Nepřečtené e-maily: ${unreadMail}`}
                role="status"
              >
                {unreadMail}
              </span>
            ) : null}
          </button>
          <button aria-pressed={section === "newsletter"} onClick={() => setSection("newsletter")}>
            <MailPlus className="size-4" /> Newsletter
          </button>
        </nav>
        <AdminNewsletter
          active={section === "newsletter"}
          preview={preview}
          onDirtyChange={setNewsletterDraft}
        />
        <AdminMailbox
          active={section === "mailbox"}
          preview={preview}
          onDirtyChange={setMailboxDraft}
          onUnreadChange={setUnreadMail}
        />
        <div hidden={section !== "entries"}>
          <div className="admin-page-heading">
            <div>
              <h1>Objednávky a poptávky</h1>
              <p>Vše potřebné pro domluvu se zákazníkem.</p>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setTab("mail");
                setManaging(true);
                setMobileDetail(true);
              }}
            >
              <FileText /> Šablony e-mailů
            </Button>
          </div>
          {error ? (
            <p className="admin-notice admin-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="admin-status-filters" aria-label="Filtrovat podle stavu">
            <button
              aria-pressed={statusFilter === "active"}
              onClick={() => onStatusFilter("active")}
            >
              Aktivní <span>{activeEntries.filter((entry) => entry.status !== "done").length}</span>
            </button>
            <button aria-pressed={statusFilter === "all"} onClick={() => onStatusFilter("all")}>
              Vše <span>{activeEntries.length}</span>
            </button>
            {STATUSES.map((status) => (
              <button
                key={status}
                aria-pressed={statusFilter === status}
                onClick={() => onStatusFilter(status)}
              >
                <StatusBadge status={status} />
                <span>{activeEntries.filter((entry) => entry.status === status).length}</span>
              </button>
            ))}
            <button
              aria-pressed={statusFilter === "deleted"}
              onClick={() => onStatusFilter("deleted")}
            >
              <Trash2 className="size-4" /> Smazané{" "}
              <span>{entries.length - activeEntries.length}</span>
            </button>
          </div>
          <div className="admin-grid" data-mobile-detail={mobileDetail}>
            <section className="admin-inbox" aria-label="Seznam objednávek a poptávek">
              <div className="admin-toolbar">
                <label className="admin-search">
                  <Search />
                  <Input
                    aria-label="Hledat objednávky a poptávky"
                    value={query}
                    onChange={(event) => onQuery(event.target.value)}
                    placeholder="Jméno, e-mail nebo číslo…"
                  />
                  {query ? (
                    <button type="button" aria-label="Vymazat hledání" onClick={() => onQuery("")}>
                      <X />
                    </button>
                  ) : null}
                </label>
                <select
                  className="admin-input"
                  aria-label="Typ záznamu"
                  value={flowFilter}
                  onChange={(event) => onFlowFilter(event.target.value as "all" | FlowType)}
                >
                  <option value="all">Všechny typy</option>
                  <option value="order">Objednávky</option>
                  <option value="pergola_inquiry">Poptávky pergol</option>
                </select>
              </div>
              <div className="admin-list-heading">
                <span>Zákazník / záznam</span>
                <span>Stav a cena</span>
              </div>
              {loading ? (
                <div className="admin-empty" role="status">
                  <LoaderCircle className="animate-spin" />
                  Načítám záznamy…
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="admin-empty">
                  <Search />
                  <strong>
                    {entries.length
                      ? "Žádný záznam neodpovídá filtrům"
                      : "Zatím žádné objednávky ani poptávky"}
                  </strong>
                  <p>
                    {entries.length
                      ? "Zkuste jiné hledání nebo zobrazte všechny záznamy."
                      : "Nové záznamy se objeví po odeslání zákazníkem."}
                  </p>
                  {entries.length ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        onQuery("");
                        onFlowFilter("all");
                        onStatusFilter("all");
                      }}
                    >
                      Zrušit filtry
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="admin-entry-list">
                  {filteredEntries.map((entry) => (
                    <li key={entry.id} data-selected={selected?.id === entry.id}>
                      <button
                        className="admin-entry-open"
                        onClick={() => selectEntry(entry.id)}
                        aria-current={selected?.id === entry.id ? "true" : undefined}
                      >
                        <span
                          className="admin-entry-type"
                          title={entry.flow === "order" ? "Objednávka" : "Poptávka pergoly"}
                        >
                          {entry.flow === "order" ? <ShoppingCart /> : <FileText />}
                        </span>
                        <span className="admin-entry-info">
                          <strong>
                            {entry.customerName}
                            {!entry.readAt ? (
                              <span className="admin-unread-dot" aria-label="Nepřečteno" />
                            ) : null}
                          </strong>
                          <span>
                            {entry.id} · {entry.title}
                          </span>
                          <small>
                            {entry.flow === "order" ? "Objednávka" : "Poptávka pergoly"} ·{" "}
                            {entry.createdAt}
                          </small>
                        </span>
                        <span className="admin-entry-summary">
                          <StatusBadge status={entry.status} />
                          <strong>
                            {entry.total == null ? "Cena k jednání" : formatCurrency(entry.total)}
                          </strong>
                        </span>
                        <ChevronRight className="admin-entry-chevron" />
                      </button>
                      <div className="admin-entry-contact">
                        <span>{entry.email}</span>
                        <button
                          type="button"
                          onClick={() => selectEntry(entry.id, true)}
                          aria-label={`Odepsat e-mailem: ${entry.customerName}`}
                        >
                          <Mail /> Odepsat
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="admin-list-footer">
                Zobrazeno {filteredEntries.length} z {entries.length} záznamů
              </div>
            </section>
            <aside
              ref={detailRef}
              tabIndex={-1}
              className="admin-detail"
              aria-label={managing ? "Správa e-mailových šablon" : "Detail vybraného záznamu"}
            >
              <Button
                className="admin-mobile-back"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMobileDetail(false);
                  document
                    .querySelector<HTMLElement>(".admin-inbox")
                    ?.scrollIntoView({ block: "start" });
                }}
              >
                <ArrowLeft /> Zpět na seznam
              </Button>
              {managing ? (
                <div className="admin-detail-heading">
                  <div>
                    <h2>Správa e-mailových šablon</h2>
                    <p>
                      Tady můžete vytvářet a upravovat šablony odpovědí pro celý tým. Při použití
                      šablony se automaticky doplní údaje zákazníka.
                    </p>
                  </div>
                </div>
              ) : selected ? (
                <>
                  <div className="admin-detail-heading">
                    <div>
                      <h2>{selected.customerName}</h2>
                      <p>
                        {selected.flow === "order" ? "Objednávka" : "Poptávka pergoly"}{" "}
                        <strong>{selected.id}</strong>
                      </p>
                    </div>
                    <StatusBadge status={selected.status} />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={statusBusy}
                      onClick={async () => {
                        setStatusBusy(true);
                        try {
                          if (await onDeletedChange(selected, !selected.deletedAt))
                            setMobileDetail(false);
                        } finally {
                          setStatusBusy(false);
                        }
                      }}
                    >
                      {selected.deletedAt ? <Undo2 /> : <Trash2 />}
                      {selected.deletedAt ? "Obnovit záznam" : "Smazat záznam"}
                    </Button>
                  </div>
                  <div className="admin-detail-tabs" role="tablist" aria-label="Obsah detailu">
                    <button
                      role="tab"
                      id="admin-detail-tab"
                      aria-controls="admin-detail-content"
                      aria-selected={tab === "detail"}
                      tabIndex={tab === "detail" ? 0 : -1}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                          setTab("mail");
                          document.getElementById("admin-mail-tab")?.focus();
                        }
                      }}
                      onClick={() => {
                        setTab("detail");
                        setManaging(false);
                      }}
                    >
                      Detail záznamu
                    </button>
                    <button
                      role="tab"
                      id="admin-mail-tab"
                      aria-controls="admin-mail-content"
                      aria-selected={tab === "mail"}
                      tabIndex={tab === "mail" ? 0 : -1}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                          setTab("detail");
                          document.getElementById("admin-detail-tab")?.focus();
                        }
                      }}
                      onClick={() => {
                        setTab("mail");
                        setManaging(false);
                      }}
                    >
                      <Mail /> Komunikace
                    </button>
                  </div>
                  <div
                    id="admin-detail-content"
                    role="tabpanel"
                    aria-labelledby="admin-detail-tab"
                    hidden={tab !== "detail"}
                  >
                    <div className="admin-contact-actions">
                      <Button
                        onClick={() => {
                          setTab("mail");
                          setManaging(false);
                        }}
                      >
                        <Mail /> Odepsat e-mailem
                      </Button>
                      <a
                        className="admin-phone-link"
                        href={`tel:${selected.phone.replace(/\s/g, "")}`}
                      >
                        <Phone /> Zavolat
                      </a>
                    </div>
                    <section className="admin-detail-section">
                      <h3>Zákazník</h3>
                      <dl>
                        <dt>E-mail</dt>
                        <dd>{selected.email}</dd>
                        <dt>Telefon</dt>
                        <dd>{selected.phone}</dd>
                        <dt>Adresa</dt>
                        <dd>{selected.address}</dd>
                        <dt>Vytvořeno</dt>
                        <dd>{selected.createdAt}</dd>
                      </dl>
                    </section>
                    {selected.company ? (
                      <section className="admin-detail-section">
                        <h3>Firemní údaje</h3>
                        <dl>
                          <dt>Firma</dt>
                          <dd>{selected.company.companyName}</dd>
                          <dt>IČO / DIČ</dt>
                          <dd>
                            {selected.company.ico} / {selected.company.dic || "—"}
                          </dd>
                          <dt>Fakturace</dt>
                          <dd>{selected.company.billingAddress}</dd>
                        </dl>
                      </section>
                    ) : null}
                    <section className="admin-detail-section">
                      <h3>
                        {selected.flow === "order" ? "Objednané zboží" : "Konfigurace pergoly"}
                      </h3>
                      <ul className="admin-items">
                        {selected.items.map((item, index) => (
                          <li key={`${index}-${item}`}>{item}</li>
                        ))}
                      </ul>
                      {selected.total != null ? (
                        <div className="admin-total">
                          <span>Celkem včetně dopravy</span>
                          <strong>{formatCurrency(selected.total)}</strong>
                        </div>
                      ) : (
                        <p className="admin-hint">Cena bude upřesněna v nabídce.</p>
                      )}
                    </section>
                    <section className="admin-detail-section">
                      <h3>Doprava a platba</h3>
                      {selected.shipping ? (
                        <dl>
                          <dt>Trasa</dt>
                          <dd>{selected.shipping.roundTripKm} km celkem</dd>
                          <dt>Výpočet</dt>
                          <dd>
                            2 × {selected.shipping.oneWayKm} km × {selected.shipping.ratePerKm} Kč
                          </dd>
                          <dt>Doprava</dt>
                          <dd>
                            <strong>{formatCurrency(selected.shipping.price)}</strong>
                            {selected.shipping.freeShippingApplied ? " · doprava zdarma" : ""}
                          </dd>
                        </dl>
                      ) : (
                        <p className="admin-hint">
                          {selected.flow === "order"
                            ? "Osobní odběr · doprava 0 Kč"
                            : "Doprava bude dohodnuta v nabídce."}
                        </p>
                      )}
                      <p className="admin-hint">
                        Platba:{" "}
                        {selected.payment === "card"
                          ? "kartou u řidiče"
                          : selected.payment === "cash"
                            ? "hotově u řidiče"
                            : "bude dohodnuta v nabídce"}
                      </p>
                    </section>
                    <section className="admin-detail-section admin-status-control">
                      <label htmlFor="entry-status">Stav záznamu</label>
                      <select
                        id="entry-status"
                        className="admin-input"
                        value={selected.status}
                        disabled={statusBusy}
                        onChange={(event) => changeStatus(event.target.value as EntryStatus)}
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABEL[status]}
                          </option>
                        ))}
                      </select>
                      {statusBusy ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                    </section>
                  </div>
                </>
              ) : !managing ? (
                <div className="admin-empty">
                  <ArrowUpRight />
                  <strong>Vyberte záznam ze seznamu</strong>
                  <p>Tady najdete údaje zákazníka i prostor pro odpověď.</p>
                </div>
              ) : null}
              <div
                id="admin-mail-content"
                role={selected && !managing ? "tabpanel" : undefined}
                aria-labelledby={selected && !managing ? "admin-mail-tab" : undefined}
                hidden={tab !== "mail"}
              >
                <AdminMailPanel
                  entry={selected}
                  preview={preview}
                  managing={managing}
                  onManagingChange={setManaging}
                  onDirtyChange={setHasDraft}
                />
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
