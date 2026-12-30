"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  Download,
  Eye,
  Loader2,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import type { ActivitySummary } from "@august/shared";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CalendarControl } from "@/components/CalendarConnection";
import { AndroidDownload } from "@/components/AndroidDownload";
import { useSignOut } from "@/components/AuthBoundary";
import { runUniverseAction } from "@/lib/use-activity-hub";
import {
  disableWebPushAlerts,
  enableWebPushAlerts,
  getPushClientStatus,
  sendTestPushNotification,
  type PushClientStatus,
} from "@/lib/push-client";

type Preview = {
  totalActivities: number;
  legacyActivitiesCount: number;
  demotedFromHomeCount: number;
  keptOnHomeCount: number;
  legacyNoteIds: string[];
};

export default function SettingsPage() {
  const { signOut, busy: signingOut } = useSignOut();
  const [email, setEmail] = useState<string | null>(null);
  const [preferredName, setPreferredName] = useState("");
  const [savedPreferredName, setSavedPreferredName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<string | null>(null);
  const [lookup, setLookup] = useState(false);
  const [quietMode, setQuietMode] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushClientStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [undoId, setUndoId] = useState<string | undefined>(undefined);
  const [pendingJobs, setPendingJobs] = useState(0);
  const [hiddenActivities, setHiddenActivities] = useState<ActivitySummary[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessRes, uRes, actRes] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/universe", { cache: "no-store" }),
        fetch("/api/universe?view=activities&includeArchived=1", { cache: "no-store" }),
      ]);
      if (sessRes.ok) {
        const s = await sessRes.json();
        setEmail(s.user?.email || null);
      }
      if (uRes.ok) {
        const u = await uRes.json();
        setLookup(Boolean(u.lookup));
        setUndoId(u.undo);
        setPendingJobs(Array.isArray(u.jobs) ? u.jobs.length : 0);
        const pref = typeof u.preferredName === "string" ? u.preferredName : "";
        setPreferredName(pref);
        setSavedPreferredName(pref);
      }
      if (actRes.ok) {
        const a = await actRes.json();
        const list: ActivitySummary[] = Array.isArray(a.activities) ? a.activities : [];
        setHiddenActivities(list.filter((x) => Boolean(x.hiddenFromHome)));
      }
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/session", { cache: "no-store" }),
      fetch("/api/universe", { cache: "no-store" }),
      fetch("/api/universe?view=activities&includeArchived=1", { cache: "no-store" }),
    ])
      .then(async ([sessRes, uRes, actRes]) => {
        if (sessRes.ok && active) {
          const s = await sessRes.json();
          setEmail(s.user?.email || null);
        }
        if (uRes.ok && active) {
          const u = await uRes.json();
          setLookup(Boolean(u.lookup));
          setQuietMode(Boolean(u.quietMode));
          setUndoId(u.undo);
          setPendingJobs(Array.isArray(u.jobs) ? u.jobs.length : 0);
          const pref = typeof u.preferredName === "string" ? u.preferredName : "";
          setPreferredName(pref);
          setSavedPreferredName(pref);
        }
        getPushClientStatus().then((st) => {
          if (active) setPushStatus(st);
        }).catch(() => {});
        if (actRes.ok && active) {
          const a = await actRes.json();
          const list: ActivitySummary[] = Array.isArray(a.activities) ? a.activities : [];
          setHiddenActivities(list.filter((x) => Boolean(x.hiddenFromHome)));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function loadPreview() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/universe?view=reinterpret_preview", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load memory preview.");
      setPreview(await res.json());
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Preview unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function runReinterpret() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await runUniverseAction("reinterpret", "", "apply:3");
      const count = Array.isArray(res.processed)
        ? res.processed.filter((p: { status: string }) => p.status === "reinterpreted").length
        : 0;
      setMessage(`Reinterpreted ${count} legacy notes (${res.remainingLegacyNotes ?? 0} remaining).`);
      await loadPreview();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Reinterpretation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExportData() {
    setExporting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/export", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not export your data right now.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `august-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage("Exported your notes, activities, and memory history as JSON.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    setDeletingAccount(true);
    setDeleteMessage(null);
    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirmation }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not delete your account.");
      window.location.replace("/");
    } catch (e) {
      setDeleteMessage(e instanceof Error ? e.message : "Could not delete your account.");
      setDeletingAccount(false);
    }
  }

  async function handleRetryPending() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await runUniverseAction("retry_pending", "", "retry");
      const left = typeof res?.remainingPending === "number" ? res.remainingPending : 0;
      setPendingJobs(left);
      setMessage(
        res?.organized
          ? `Organized a queued note (${left} remaining).`
          : left > 0
            ? `AI service is still unavailable (${left} saved notes remain queued safely).`
            : "All queued notes are organized.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePreferredName(nextRaw: string) {
    const clean = nextRaw.replace(/[\r\n\t]+/g, " ").trim().slice(0, 40);
    setSavingName(true);
    setNameFeedback(null);
    try {
      await runUniverseAction("user_pref", "preferred_name", clean);
      setPreferredName(clean);
      setSavedPreferredName(clean);
      try {
        if (clean) localStorage.setItem("august-preferred-name", clean);
        else localStorage.removeItem("august-preferred-name");
      } catch {}
      setNameFeedback(clean ? `Home will greet you as ${clean}.` : "Greeting name cleared.");
    } catch (e) {
      setNameFeedback(e instanceof Error ? e.message : "Could not save name.");
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">Account &amp; controls</p>
        <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
          Profile &amp; Settings
        </h1>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <User size={18} className="text-accent" /> Account
          </h2>
          <p className="text-base text-foreground">{email || "Signed in"}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSavePreferredName(preferredName);
            }}
            className="space-y-2 pt-2 border-t border-border/60"
          >
            <label htmlFor="preferred-name-input" className="block text-sm font-medium text-foreground">
              Preferred display name
            </label>
            <p className="text-xs text-muted">
              Used for your personal greeting on Home. Leave blank for a simple greeting without a name.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="preferred-name-input"
                type="text"
                maxLength={40}
                placeholder="e.g. Aaditya"
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                disabled={savingName}
                className="flex-1 min-w-[180px] rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={savingName || preferredName.trim() === savedPreferredName}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background hover:opacity-95 disabled:opacity-40 cursor-pointer"
              >
                {savingName ? "Saving…" : "Save"}
              </button>
              {savedPreferredName && (
                <button
                  type="button"
                  disabled={savingName}
                  onClick={() => void handleSavePreferredName("")}
                  className="rounded-xl border border-border px-3 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {nameFeedback && (
              <p role="status" className="text-xs text-accent">
                {nameFeedback}
              </p>
            )}
          </form>
          <p className="text-sm text-muted">
            Your data is stored in your authenticated Supabase account with per-user PostgreSQL Row Level Security.
          </p>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void signOut()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-accent/50 cursor-pointer"
          >
            <LogOut size={14} /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </section>

        {/* Reminders & Web Push Notifications */}
        <section id="reminders" className="august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <Bell size={18} className="text-accent" /> Reminders &amp; Phone Alerts
          </h2>
          <p className="text-sm text-muted">
            Status:{" "}
            <strong className="text-foreground">
              {pushStatus?.channelLabel || "Checking browser support…"}
            </strong>
          </p>
          {pushStatus?.state === "ios_install_required" && (
            <p className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs text-muted leading-relaxed">
              On iPhone or iPad, tap Safari&apos;s Share icon → <strong>Add to Home Screen</strong>, then open August from your Home Screen to receive push alerts.
            </p>
          )}
          {pushStatus?.state === "denied" && (
            <p className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              Browser notifications are blocked for this site. Re-enable notifications in site settings to get alerts when August is closed. In-app reminders remain active.
            </p>
          )}
          {pushStatus?.state === "unconfigured" && (
            <p className="text-xs text-muted leading-relaxed">
              Server VAPID push keys are not configured in this environment. Schedules remain active inside August.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {pushStatus?.subscribed ? (
              <>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    setPushFeedback(null);
                    try {
                      const res = await sendTestPushNotification();
                      setPushFeedback(res.message);
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
                >
                  {pushBusy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  Send test notification
                </button>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    setPushFeedback(null);
                    try {
                      await disableWebPushAlerts();
                      setPushStatus(await getPushClientStatus());
                      setPushFeedback("Push alerts disabled on this device.");
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                >
                  <BellOff size={13} /> Turn off on this device
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={pushBusy || pushStatus?.state !== "supported"}
                onClick={async () => {
                  setPushBusy(true);
                  setPushFeedback(null);
                  try {
                    const res = await enableWebPushAlerts();
                    setPushStatus(res.status);
                    setPushFeedback(
                      res.ok
                        ? "Push alerts enabled for this device."
                        : res.error || "Could not enable push alerts.",
                    );
                  } finally {
                    setPushBusy(false);
                  }
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background disabled:opacity-45 cursor-pointer"
              >
                {pushBusy ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />}
                Enable push notifications
              </button>
            )}
          </div>
          {pushFeedback && <p role="status" className="text-xs font-medium text-accent">{pushFeedback}</p>}

          {pushStatus && pushStatus.devices.length > 0 && (
            <div className="pt-2 border-t border-border/60 space-y-1.5 text-xs">
              <p className="font-medium text-muted">Registered devices ({pushStatus.devices.length})</p>
              <ul className="space-y-1">
                {pushStatus.devices.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-foreground/90">
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone size={12} className="text-muted" /> {d.deviceLabel}
                    </span>
                    <span className="text-muted">{d.platform}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <label className="flex items-start gap-2.5 pt-2 border-t border-border/60 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={quietMode}
              disabled={busy}
              onChange={async (e) => {
                const next = e.target.checked;
                setBusy(true);
                try {
                  await runUniverseAction("quiet_mode", "quiet_mode", next ? "on" : "off");
                  setQuietMode(next);
                } finally {
                  setBusy(false);
                }
              }}
              className="mt-0.5"
            />
            <span className="text-muted leading-relaxed">
              <strong className="text-foreground inline-flex items-center gap-1">
                <Moon size={11} /> Quiet mode
              </strong>{" "}
              — pause memory &amp; wish resurfacing on Home while keeping due reminders active.
            </span>
          </label>
        </section>

        <section className="lg:col-span-2 rounded-2xl border border-rose-500/40 bg-rose-500/[0.03] p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <Trash2 size={18} className="text-rose-600 dark:text-rose-400" /> Delete account and cloud data
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            This permanently deletes your August sign-in and its account-owned notes, extracted memories,
            tasks, activities, and settings from Supabase. This cannot be undone. It does not erase
            downloaded exports or drafts stored on your devices, revoke Google access, or delete events
            already added to your Google Calendar. Supabase backups may retain deleted data according to
            the project&apos;s backup-retention policy.
          </p>
          <label className="block max-w-sm space-y-2 text-sm text-foreground">
            <span>Type DELETE to confirm</span>
            <input
              type="text"
              autoComplete="off"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              disabled={deletingAccount}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
          <button
            type="button"
            disabled={deleteConfirmation !== "DELETE" || deletingAccount}
            onClick={() => void handleDeleteAccount()}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-rose-500 dark:text-white dark:hover:bg-rose-600"
          >
            {deletingAccount ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            Permanently delete my account
          </button>
          {deleteMessage && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{deleteMessage}</p>}
        </section>

        <section className="august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground">Appearance</h2>
          <ThemeToggle />
        </section>

        {/* Part 12 — Honest Privacy, AI Transparency & Data Control */}
        <section className="lg:col-span-2 august-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
              <ShieldCheck size={19} className="text-accent" /> Privacy, AI &amp; Data Control
            </h2>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportData()}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background disabled:opacity-40 cursor-pointer"
            >
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              Export all my data (JSON)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-4 space-y-1.5">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Lock size={14} className="text-accent" /> Where your data lives
              </p>
              <p className="text-muted leading-relaxed">
                Notes, tasks, and activities sync to your authenticated Supabase cloud database so Web and Android stay in sync. It is not on-device-only storage.
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-4 space-y-1.5">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles size={14} className="text-accent" /> External AI processing
              </p>
              <p className="text-muted leading-relaxed">
                When you save a normal note, its text is sent to Google Gemini to extract memories and activities. Choose <strong>Save without AI</strong> in Quick Capture to store a note without calling Gemini. One-tap activity actions never call Gemini.
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-4 space-y-1.5">
              <p className="font-semibold text-foreground">No silent monitoring</p>
              <p className="text-muted leading-relaxed">
                August only knows what you explicitly record or authorize (such as optional Google Calendar sync or Wikipedia title lookup). Nothing is monitored in the background.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/universe"
              className="august-pill rounded-xl px-4 py-2 text-sm font-medium"
            >
              Review AI interpretations
            </Link>
            <Link
              href="/memories"
              className="august-pill rounded-xl px-4 py-2 text-sm font-medium"
            >
              Browse &amp; delete notes
            </Link>
            {pendingJobs > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRetryPending()}
                className="august-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
                Organize queued notes ({pendingJobs})
              </button>
            )}
          </div>

          {hiddenActivities.length > 0 && (
            <div className="pt-3 border-t border-border/60 space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                Hidden from Home ({hiddenActivities.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {hiddenActivities.map((act) => (
                  <div
                    key={act.id}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-foreground">{act.name}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await runUniverseAction("hide_from_home", act.id, "off");
                          await load();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer"
                    >
                      <Eye size={12} /> Show on Home
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground">Connected Services</h2>
          <CalendarControl />
          <label className="flex items-center gap-3 text-sm md:text-base pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={lookup}
              disabled={busy}
              onChange={async (e) => {
                const next = e.target.checked;
                setBusy(true);
                try {
                  await runUniverseAction("lookup", "", next ? "on" : "off");
                  setLookup(next);
                } finally {
                  setBusy(false);
                }
              }}
            />
            <span>Allow opt-in public title lookups on Wikipedia for ambiguous entries</span>
          </label>
          <p className="text-xs text-muted flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-accent" /> Private journal passages are never sent to Wikipedia.
          </p>
        </section>

        <section className="august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground">August for Android</h2>
          <AndroidDownload compact />
        </section>

        <section className="lg:col-span-2 august-card rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <Sparkles size={18} className="text-accent" /> Memory Management &amp; Repair
          </h2>
          <p className="text-sm md:text-base text-muted">
            Preview how existing legacy memories are classified under the updated eligibility &amp; summary engine, and optionally upgrade notes incrementally (3 at a time, preserving all corrections).
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={loadPreview}
              className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Preview legacy repair
            </button>
            {undoId && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await runUniverseAction("undo", undoId);
                    setMessage("Undid your last Universe change.");
                    await load();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl border border-border px-4 py-2 text-sm text-muted hover:text-foreground cursor-pointer"
              >
                Undo last memory change
              </button>
            )}
          </div>
          {message && <p className="text-sm text-accent font-medium">{message}</p>}
          {preview && (
            <div className="rounded-xl border border-border bg-background p-5 space-y-2 text-sm">
              <p>Total tracked items: <strong>{preview.totalActivities}</strong></p>
              <p>Legacy items eligible for AI upgrade: <strong>{preview.legacyActivitiesCount}</strong> ({preview.legacyNoteIds.length} notes)</p>
              <p>Automatically demoted from Home (kept in Universe): <strong>{preview.demotedFromHomeCount}</strong></p>
              <p>Kept on Home as real activities: <strong>{preview.keptOnHomeCount}</strong></p>
              {preview.legacyNoteIds.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={runReinterpret}
                  className="mt-3 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white cursor-pointer disabled:opacity-40"
                >
                  Upgrade next 3 legacy notes
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
