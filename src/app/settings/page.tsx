"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ShieldCheck, Sparkles, User } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CalendarControl } from "@/components/CalendarConnection";
import { AndroidDownload } from "@/components/AndroidDownload";
import { runUniverseAction } from "@/lib/use-activity-hub";

type Preview = {
  totalActivities: number;
  legacyActivitiesCount: number;
  demotedFromHomeCount: number;
  keptOnHomeCount: number;
  legacyNoteIds: string[];
};

export default function SettingsPage() {
  const [email, setEmail] = useState<string | null>(null);
  const [lookup, setLookup] = useState(false);
  const [undoId, setUndoId] = useState<string | undefined>(undefined);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessRes, uRes] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/universe", { cache: "no-store" }),
      ]);
      if (sessRes.ok) {
        const s = await sessRes.json();
        setEmail(s.user?.email || null);
      }
      if (uRes.ok) {
        const u = await uRes.json();
        setLookup(Boolean(u.lookup));
        setUndoId(u.undo);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/session", { cache: "no-store" }),
      fetch("/api/universe", { cache: "no-store" }),
    ])
      .then(async ([sessRes, uRes]) => {
        if (sessRes.ok && active) {
          const s = await sessRes.json();
          setEmail(s.user?.email || null);
        }
        if (uRes.ok && active) {
          const u = await uRes.json();
          setLookup(Boolean(u.lookup));
          setUndoId(u.undo);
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

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-10 space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.16em] text-muted">Account &amp; controls</p>
        <h1 className="text-3xl font-serif font-medium text-foreground">Profile &amp; Settings</h1>
      </header>

      <section className="rounded-2xl border border-border bg-surface p-5 space-y-2">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <User size={16} className="text-accent" /> Account
        </h2>
        <p className="text-sm text-foreground">{email || "Signed in"}</p>
        <p className="text-xs text-muted">Data is isolated to your authenticated account with PostgreSQL RLS.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Appearance</h2>
        <ThemeToggle />
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Integrations &amp; Privacy</h2>
        <CalendarControl />
        <label className="flex items-center gap-3 text-sm pt-2 cursor-pointer">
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
          <ShieldCheck size={13} className="text-accent" /> Private journal passages are never sent to Wikipedia.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Sparkles size={16} className="text-accent" /> Memory Management &amp; Repair
        </h2>
        <p className="text-xs text-muted">
          Preview how existing legacy memories are classified under the updated eligibility &amp; summary engine, and optionally upgrade notes incrementally (3 at a time, preserving all corrections).
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={loadPreview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs text-foreground hover:border-accent cursor-pointer"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Preview legacy repair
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
              className="rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Undo last memory change
            </button>
          )}
        </div>
        {message && <p className="text-xs text-accent">{message}</p>}
        {preview && (
          <div className="rounded-xl border border-border bg-background p-4 space-y-2 text-xs">
            <p>Total tracked items: <strong>{preview.totalActivities}</strong></p>
            <p>Legacy items eligible for AI upgrade: <strong>{preview.legacyActivitiesCount}</strong> ({preview.legacyNoteIds.length} notes)</p>
            <p>Automatically demoted from Home (kept in Universe): <strong>{preview.demotedFromHomeCount}</strong></p>
            <p>Kept on Home as real activities: <strong>{preview.keptOnHomeCount}</strong></p>
            {preview.legacyNoteIds.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={runReinterpret}
                className="mt-2 rounded-xl bg-accent px-3 py-1.5 text-xs font-medium text-white cursor-pointer disabled:opacity-40"
              >
                Upgrade next 3 legacy notes
              </button>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">August for Android</h2>
        <AndroidDownload compact />
      </section>
    </div>
  );
}
