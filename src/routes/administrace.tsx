import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LockKeyhole, LoaderCircle, ShieldCheck } from "lucide-react";
import { AdminWorkspace } from "@/components/admin-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import "@/admin.css";
import {
  MOCK_ADMIN_ENTRIES,
  type AdminEntry,
  type EntryStatus,
  type FlowType,
} from "@/lib/order-system";
import {
  authLinkFailed,
  isSupabaseConfigured,
  passwordRecoveryRequested,
  supabase,
} from "@/lib/supabase";
import { noIndexFollow, privatePageSeo } from "@/lib/seo";

export const Route = createFileRoute("/administrace")({
  head: () =>
    privatePageSeo(
      "/administrace",
      "Administrace | DIPISTAV",
      "Interní administrace objednávek a poptávek DIPISTAV.",
      noIndexFollow,
    ),
  component: AdministrationRoute,
});

function AdminLogin({
  onAuthenticated,
  onPreview,
  recovery = false,
  initialError = "",
  onRecoveryComplete,
}: {
  onAuthenticated: () => void;
  onPreview: () => void;
  recovery?: boolean;
  initialError?: string;
  onRecoveryComplete: () => void;
}) {
  const mockEnabled = import.meta.env.VITE_ENABLE_MOCKS === "true";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [resetRequested, setResetRequested] = useState(Boolean(initialError));
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setError("Supabase není nakonfigurovaný.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    try {
      if (recovery) {
        if (password !== confirmation) {
          setError("Hesla se neshodují.");
          return;
        }
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) {
          setError(
            authError.code === "weak_password"
              ? "Heslo nesplňuje požadavky. Použijte delší heslo s malými a velkými písmeny, číslicí a symbolem."
              : authError.code === "same_password"
                ? "Nové heslo musí být jiné než původní."
                : "Heslo se nepodařilo uložit. Odkaz mohl vypršet; vyžádejte si novou obnovu hesla.",
          );
          return;
        }
        setPassword("");
        setConfirmation("");
        setPasswordSaved(true);
      } else if (resetRequested) {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/administrace?obnova=1`,
        });
        if (authError) {
          setError(
            authError.status === 429 || authError.code === "over_email_send_rate_limit"
              ? "Byl vyčerpán limit e-mailů. Zkuste to později; u výchozího odesílání Supabase může být potřeba počkat přibližně hodinu."
              : "E-mail pro obnovu hesla se nepodařilo odeslat. Zkuste to později.",
          );
          return;
        }
        setMessage(
          "Pokud účet s tímto e-mailem existuje, přijde vám odkaz pro nastavení nového hesla. Zkontrolujte i spam.",
        );
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) {
          setError(
            authError.code === "email_not_confirmed"
              ? "E-mail účtu ještě není potvrzený. Potvrďte jej odkazem z e-mailu."
              : authError.status === 429
                ? "Příliš mnoho pokusů o přihlášení. Zkuste to za chvíli."
                : "Nesprávný e-mail nebo heslo pro tento web. Heslo do dashboardu Supabase může být jiné.",
          );
          return;
        }
        onAuthenticated();
      }
    } catch {
      setError("Spojení se nezdařilo. Zkontrolujte připojení a zkuste to znovu.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/45 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-border bg-white p-7 shadow-lg">
        <img src="/images/logo-dipi.webp" alt="DIPISTAV" className="h-16 w-auto object-contain" />
        <h1 className="mt-6 text-3xl font-black tracking-tight">
          {recovery ? "Nové heslo" : resetRequested ? "Obnova hesla" : "Administrace"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {recovery
            ? "Nastavte si nové heslo pro přihlášení do administrace."
            : resetRequested
              ? "Zadejte e-mail svého účtu. Pošleme vám odkaz pro nastavení nového hesla."
              : "Přihlaste se pro správu objednávek, poptávek a komunikace se zákazníky."}
        </p>
        {passwordSaved ? (
          <div className="mt-6 space-y-4">
            <p role="status">Nové heslo je uložené. Příště se jím můžete přihlásit.</p>
            <Button className="w-full" onClick={onRecoveryComplete}>
              Pokračovat do administrace
            </Button>
          </div>
        ) : (
          <>
            <form className="mt-6 flex flex-col gap-4" onSubmit={login}>
              {!recovery ? (
                <label className="flex flex-col gap-1.5 text-sm font-bold">
                  E-mail
                  <Input
                    required
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              ) : null}
              {recovery || !resetRequested ? (
                <>
                  <label className="flex flex-col gap-1.5 text-sm font-bold">
                    {recovery ? "Nové heslo (alespoň 8 znaků)" : "Heslo"}
                    <Input
                      required
                      type="password"
                      autoComplete={recovery ? "new-password" : "current-password"}
                      minLength={recovery ? 8 : undefined}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </label>
                  {recovery ? (
                    <label className="flex flex-col gap-1.5 text-sm font-bold">
                      Zopakujte nové heslo
                      <Input
                        required
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        value={confirmation}
                        onChange={(event) => setConfirmation(event.target.value)}
                      />
                    </label>
                  ) : null}
                </>
              ) : null}
              <Button type="submit" disabled={loading || !isSupabaseConfigured}>
                {loading ? (
                  <LoaderCircle className="animate-spin" data-icon="inline-start" />
                ) : (
                  <LockKeyhole data-icon="inline-start" />
                )}{" "}
                {loading
                  ? "Pracuji…"
                  : recovery
                    ? "Uložit nové heslo"
                    : resetRequested
                      ? "Poslat odkaz pro obnovu"
                      : "Přihlásit se"}
              </Button>
              {error ? (
                <p className="text-sm font-bold text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              {message ? (
                <p className="text-sm text-muted-foreground" role="status">
                  {message}
                </p>
              ) : null}
            </form>
            {!recovery ? (
              <Button
                type="button"
                variant="link"
                className="mt-3 w-full"
                disabled={loading}
                onClick={() => {
                  setResetRequested(!resetRequested);
                  setError("");
                  setMessage("");
                  setPassword("");
                }}
              >
                {resetRequested ? "Zpět k přihlášení" : "Zapomenuté heslo"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="link"
                className="mt-3 w-full"
                disabled={loading}
                onClick={async () => {
                  await supabase?.auth.signOut();
                  onRecoveryComplete();
                }}
              >
                Zpět k přihlášení
              </Button>
            )}
          </>
        )}
        {mockEnabled && !recovery && !resetRequested ? (
          <div className="mt-6 rounded-2xl bg-muted p-4">
            <p className="text-sm font-bold">Vývojový náhled bez přihlašovacích údajů</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tlačítko existuje pouze v lokálním mock režimu a nebude produkční autentizací.
            </p>
            <Button type="button" variant="outline" className="mt-4 w-full" onClick={onPreview}>
              <ShieldCheck data-icon="inline-start" /> Otevřít náhled dashboardu
            </Button>
          </div>
        ) : null}
      </section>
    </main>
  );
}

type EntryRow = {
  id: string;
  reference: string;
  deleted_at: string | null;
  read_at: string | null;
  flow: FlowType;
  status: EntryStatus;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  postcode: string;
  company: AdminEntry["company"] | null;
  payment: AdminEntry["payment"] | null;
  title: string;
  total_czk: number | null;
  items: unknown;
  shipping: AdminEntry["shipping"];
};

function mapEntry(row: EntryRow): AdminEntry {
  const address = [row.street, [row.postcode, row.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  return {
    id: row.reference,
    databaseId: row.id,
    deletedAt: row.deleted_at,
    flow: row.flow,
    status: row.status,
    readAt: row.read_at,
    createdAt: new Intl.DateTimeFormat("cs-CZ", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(row.created_at)),
    customerName: `${row.first_name} ${row.last_name}`.trim(),
    email: row.email,
    phone: row.phone,
    address: address || "Osobní odběr – Všesulov",
    postcode: row.postcode,
    company: row.company ?? undefined,
    payment: row.payment ?? undefined,
    title: row.title,
    total: row.total_czk,
    items: Array.isArray(row.items)
      ? row.items.filter((item): item is string => typeof item === "string")
      : [],
    shipping: row.shipping,
  };
}

function AdministrationRoute() {
  const [previewSession, setPreviewSession] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [entries, setEntries] = useState<AdminEntry[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [flowFilter, setFlowFilter] = useState<"all" | FlowType>("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "all" | "deleted" | EntryStatus>(
    "active",
  );
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!supabase) {
      setSessionReady(true);
      return;
    }
    let active = true;
    const requested =
      passwordRecoveryRequested ||
      new URLSearchParams(window.location.search).get("obnova") === "1";
    setRecovery(requested);
    if (authLinkFailed)
      setLinkError("Odkaz je neplatný nebo vypršel. Vyžádejte si nový odkaz pro obnovu hesla.");
    const applySession = (session: { expires_at?: number } | null) => {
      setAuthenticated(Boolean(session));
      setSessionReady(true);
    };
    const client = supabase;
    const restoreSession = async (initial = false) => {
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (initial && requested && (!data.session || error)) {
        setRecovery(false);
        setLinkError("Odkaz je neplatný nebo vypršel. Vyžádejte si nový odkaz pro obnovu hesla.");
      }
      const expiresAtMs = (data.session?.expires_at ?? 0) * 1000;
      if (data.session && expiresAtMs - Date.now() < 120_000) {
        const refreshed = await client.auth.refreshSession();
        if (!active) return;
        applySession(refreshed.data.session);
        return;
      }
      applySession(data.session);
    };
    void restoreSession(true);
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") setRecovery(false);
      applySession(session);
    });
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void restoreSession();
    };
    const refreshTimer = window.setInterval(refreshIfVisible, 5 * 60_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      active = false;
      data.subscription.unsubscribe();
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, []);

  useEffect(() => {
    if (previewSession) {
      setEntries(MOCK_ADMIN_ENTRIES);
      setSelectedId("");
      return;
    }
    if (!authenticated || recovery || !supabase) {
      setEntries([]);
      setSelectedId("");
      return;
    }
    let active = true;
    setDataLoading(true);
    setDataError("");
    const client = supabase;
    let pending = false;
    const load = () => {
      if (pending) return;
      pending = true;
      void client
        .from("entries")
        .select(
          "id, reference, flow, status, deleted_at, read_at, created_at, first_name, last_name, email, phone, street, city, postcode, company, payment, title, total_czk, items, shipping",
        )
        .order("created_at", { ascending: false })
        .then(({ data, error }) => {
          pending = false;
          if (!active) return;
          setDataLoading(false);
          if (error) {
            setDataError(
              error.code === "42501"
                ? "Tento účet nemá oprávnění administrátora."
                : "Záznamy se nepodařilo načíst.",
            );
            return;
          }
          const nextEntries = ((data ?? []) as EntryRow[]).map(mapEntry);
          setDataError("");
          setEntries(nextEntries);
        });
    };
    load();
    const refresh = () => {
      if (!document.hidden) load();
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [authenticated, previewSession, recovery]);

  const filteredEntries = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("cs-CZ");
    return entries.filter((entry) => {
      if (Boolean(entry.deletedAt) !== (statusFilter === "deleted")) return false;
      const matchesFlow = flowFilter === "all" || entry.flow === flowFilter;
      const matchesStatus =
        statusFilter === "active"
          ? entry.status !== "done"
          : statusFilter === "deleted" || statusFilter === "all" || entry.status === statusFilter;
      const matchesQuery =
        !needle ||
        [entry.id, entry.customerName, entry.email, entry.title]
          .join(" ")
          .toLocaleLowerCase("cs-CZ")
          .includes(needle);
      return matchesFlow && matchesStatus && matchesQuery;
    });
  }, [entries, flowFilter, query, statusFilter]);

  const selected = filteredEntries.find((entry) => entry.id === selectedId);
  if (!sessionReady) {
    return (
      <main className="grid min-h-screen place-items-center">
        <LoaderCircle className="size-8 animate-spin" />
      </main>
    );
  }
  if (recovery || (!previewSession && !authenticated)) {
    return (
      <AdminLogin
        recovery={recovery}
        initialError={linkError}
        onRecoveryComplete={() => {
          window.history.replaceState(null, "", window.location.pathname);
          setRecovery(false);
          setLinkError("");
        }}
        onAuthenticated={() => setAuthenticated(true)}
        onPreview={() => setPreviewSession(true)}
      />
    );
  }

  async function selectEntry(id: string) {
    setSelectedId(id);
    const entry = entries.find((item) => item.id === id);
    if (!entry || entry.readAt) return;
    const readAt = new Date().toISOString();
    if (!previewSession) {
      if (!supabase) return;
      const { data, error } = await supabase
        .from("entries")
        .update({ read_at: readAt })
        .eq("id", entry.databaseId ?? id)
        .select("id")
        .single();
      if (error || !data) {
        setDataError("Přečtení záznamu se nepodařilo uložit. Otevřete jej znovu.");
        return;
      }
    }
    setEntries((current) => current.map((item) => (item.id === id ? { ...item, readAt } : item)));
  }

  async function changeStatus(entry: AdminEntry, nextStatus: EntryStatus) {
    if (!previewSession && supabase) {
      setDataError("");
      const { error } = await supabase
        .from("entries")
        .update({ status: nextStatus })
        .eq("id", entry.databaseId ?? entry.id);
      if (error) {
        setDataError("Stav záznamu se nepodařilo uložit.");
        return;
      }
    }
    setEntries((current) =>
      current.map((item) => (item.id === entry.id ? { ...item, status: nextStatus } : item)),
    );
  }

  async function changeDeleted(entry: AdminEntry, deleted: boolean) {
    const deletedAt = deleted ? new Date().toISOString() : null;
    setDataError("");
    try {
      if (!previewSession) {
        if (!supabase) throw new Error("Missing session");
        const { data, error } = await supabase
          .from("entries")
          .update({ deleted_at: deletedAt })
          .eq("id", entry.databaseId ?? entry.id)
          .select("id")
          .single();
        if (error || !data) throw error ?? new Error("Missing entry");
      }
      setEntries((current) =>
        current.map((item) => (item.id === entry.id ? { ...item, deletedAt } : item)),
      );
      return true;
    } catch {
      setDataError(
        deleted ? "Záznam se nepodařilo přesunout do smazaných." : "Záznam se nepodařilo obnovit.",
      );
      return false;
    }
  }

  async function logout() {
    if (previewSession) {
      setPreviewSession(false);
      return;
    }
    await supabase?.auth.signOut();
    setAuthenticated(false);
  }

  return (
    <AdminWorkspace
      entries={entries}
      filteredEntries={filteredEntries}
      selected={selected}
      preview={previewSession}
      loading={dataLoading}
      error={dataError}
      flowFilter={flowFilter}
      statusFilter={statusFilter}
      query={query}
      onFlowFilter={setFlowFilter}
      onStatusFilter={setStatusFilter}
      onQuery={setQuery}
      onSelect={selectEntry}
      onStatusChange={changeStatus}
      onDeletedChange={changeDeleted}
      onLogout={logout}
    />
  );
}
