"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Archive,
  CheckCircle2,
  Loader2,
  Pause,
  Pin,
  Play,
  Plus,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useActivityDetail,
} from "@/lib/use-activity-hub";

export default function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { detail, loading, error, refresh } = useActivityDetail(decodeURIComponent(id));
  const [busy, setBusy] = useState(false);
  const [newActionLabel, setNewActionLabel] = useState("");
  const [quickStatus, setQuickStatus] = useState<string | null>(null);

  async function act(
    action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude" | "promote" | "demote",
  ) {
    if (!detail) return;
    setBusy(true);
    try {
      await runUniverseAction(action, detail.activity.id, action);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function fireQuickAction(label: string) {
    if (!detail || busy) return;
    setBusy(true);
    setQuickStatus(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      // Deterministic per-minute idempotency key prevents accidental double-tap duplicates while allowing multiple logs per day.
      const minuteBucket = new Date().toISOString().slice(0, 16);
      const key = `qa-${detail.activity.id}-${label.toLowerCase()}-${minuteBucket}`;
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          content: `${detail.activity.name}: ${label}.`,
          currentTime: new Date().toISOString(),
          timezone: tz,
        }),
      });
      if (!res.ok) throw new Error("Could not record that action right now.");
      notifyUniverseUpdated();
      setQuickStatus(`Recorded "${label}"`);
      refresh();
      setTimeout(() => setQuickStatus(null), 3000);
    } catch (e) {
      setQuickStatus(e instanceof Error ? e.message : "Failed to record action.");
    } finally {
      setBusy(false);
    }
  }

  async function saveQuickActions(next: string[]) {
    if (!detail) return;
    setBusy(true);
    try {
      await runUniverseAction("quick_actions", detail.activity.id, JSON.stringify(next));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-muted flex items-center gap-2">
        <Loader2 size={16} className="animate-spin" /> Loading activity context…
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 space-y-4">
        <Link href="/activities" className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
          <ArrowLeft size={14} /> Back to Activities
        </Link>
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error || "Activity not found."}
        </p>
      </div>
    );
  }

  const { activity, parent, children, resumeContext } = detail;
  const activeQuickActions = activity.quickActions.length
    ? activity.quickActions
    : activity.suggestedQuickActions;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8 md:py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/activities" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-accent">
          <ArrowLeft size={14} /> All Activities
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.pinned ? "unpin" : "pin")}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
          >
            <Pin size={12} /> {activity.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.eligibility.eligible ? "demote" : "promote")}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
          >
            {activity.eligibility.eligible ? "Keep in Universe only" : "Promote to Home"}
          </button>
          {activity.lifecycle === "paused" || activity.lifecycle === "archived" || activity.lifecycle === "dormant" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => act("resume")}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
            >
              <Play size={12} /> Resume
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => act("pause")}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
            >
              <Pause size={12} /> Pause
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => act("conclude")}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
          >
            <CheckCircle2 size={12} /> Conclude
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act("archive")}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
          >
            <Archive size={12} /> Archive
          </button>
        </div>
      </div>

      <header className="space-y-2">
        {parent && (
          <Link
            href={`/activities/${encodeURIComponent(parent.id)}`}
            className="text-xs text-accent hover:underline"
          >
            Part of {parent.name}
          </Link>
        )}
        <h1 className="text-3xl font-serif font-medium text-foreground flex items-center gap-2">
          {activity.pinned && <Pin size={18} className="text-accent shrink-0" />}
          {activity.name}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="rounded-md bg-accent/10 px-2 py-0.5 text-accent">
            {activity.nature.replace(/_/g, " ")}
          </span>
          <span className="capitalize rounded-md bg-border/40 px-2 py-0.5">
            {activity.lifecycle}
          </span>
          <span>Relation: {activity.userRelation.replace(/_/g, " ")}</span>
          <span>· {activity.signals.attentionEvents} interactions</span>
          <span>· {activity.signals.progressEvents} progress</span>
          <span>· {activity.signals.outcomeEvents} outcomes</span>
        </div>
        {activity.inactivityNote && (
          <p className="text-xs text-muted">{activity.inactivityNote}</p>
        )}
      </header>

      {/* Configurable 1-Tap Quick Actions */}
      <section className="rounded-2xl border border-border bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-foreground">Quick actions (1-tap log)</p>
          {quickStatus && <span className="text-xs text-accent">{quickStatus}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {activeQuickActions.map((label) => (
            <div key={label} className="inline-flex items-center rounded-xl border border-border bg-background overflow-hidden">
              <button
                type="button"
                disabled={busy}
                onClick={() => fireQuickAction(label)}
                className="px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent/10 transition-colors cursor-pointer"
              >
                {label}
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={`Remove ${label}`}
                onClick={() => saveQuickActions(activeQuickActions.filter((a) => a !== label))}
                className="px-1.5 py-1.5 text-muted hover:text-foreground cursor-pointer"
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const label = newActionLabel.trim();
            if (!label || activeQuickActions.includes(label)) return;
            setNewActionLabel("");
            void saveQuickActions([...activeQuickActions, label]);
          }}
          className="flex items-center gap-2 pt-1"
        >
          <input
            type="text"
            value={newActionLabel}
            onChange={(e) => setNewActionLabel(e.target.value)}
            placeholder="Add custom quick action…"
            maxLength={48}
            className="flex-1 min-w-0 rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={busy || !newActionLabel.trim()}
            className="inline-flex items-center gap-1 rounded-xl border border-border px-2.5 py-1.5 text-xs text-foreground hover:border-accent cursor-pointer disabled:opacity-40"
          >
            <Plus size={12} /> Add
          </button>
        </form>
      </section>

      {/* Quick natural-language update */}
      <section className="space-y-2">
        <p className="text-xs font-medium text-muted">Log a natural-language update for {activity.name}</p>
        <QuickCapture
          compact
          prefix={activity.name}
          placeholder={`Update ${activity.name}…`}
          onSaved={refresh}
        />
      </section>

      {/* Resume Context */}
      {resumeContext && (
        <section className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-foreground">Where you left off</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted">Last doing</p>
              <p className="text-foreground mt-0.5">{resumeContext.lastDoing?.summary || "Not recorded"}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted">Last accomplished</p>
              <p className="text-foreground mt-0.5">{resumeContext.lastAccomplished?.summary || "No progress milestone recorded yet"}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted">Explicit next step</p>
              <p className="text-foreground mt-0.5">
                {resumeContext.plannedNext.status === "specified"
                  ? resumeContext.plannedNext.summary
                  : resumeContext.plannedNext.note}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted">Why / reasoning</p>
              <p className="text-foreground mt-0.5">{resumeContext.why?.summary || "Not stated"}</p>
            </div>
          </div>

          {resumeContext.notWorking.length > 0 && (
            <div className="pt-2 border-t border-border space-y-1.5">
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertCircle size={13} /> Unresolved issues
              </p>
              <ul className="list-disc pl-5 text-xs text-foreground space-y-1">
                {resumeContext.notWorking.map((n, i) => (
                  <li key={i}>{n.summary}</li>
                ))}
              </ul>
            </div>
          )}

          {resumeContext.suggestions.length > 0 && (
            <div className="pt-2 border-t border-border space-y-1.5">
              <p className="text-xs font-medium text-muted">Grounded suggestions (not confirmed commitments)</p>
              <ul className="list-disc pl-5 text-xs text-muted space-y-1">
                {resumeContext.suggestions.map((s, i) => (
                  <li key={i}>{s.text}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Nested child activities */}
      {children.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Sub-activities &amp; components</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {children.map((c) => (
              <Link
                key={c.id}
                href={`/activities/${encodeURIComponent(c.id)}`}
                className="rounded-xl border border-border bg-surface p-3.5 hover:border-accent transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground truncate">{c.name}</span>
                  <span className="text-[10px] capitalize text-muted">{c.lifecycle}</span>
                </div>
                <p className="text-xs text-muted line-clamp-2">{c.currentState || c.nature.replace(/_/g, " ")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Chronological history */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">History &amp; source evidence</h2>
        <div className="space-y-2.5">
          {activity.history.slice().reverse().map((h) => (
            <article
              key={h.observationId}
              className="rounded-xl border border-border bg-surface p-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {new Date(h.occurredAt).toLocaleString()}
                  {h.occurredDiffersFromWritten ? ` (written ${h.writtenAt.slice(0, 10)})` : ""}
                </span>
                <span className="rounded-md bg-border/40 px-1.5 py-0.5 text-[10px] uppercase">
                  {h.role}
                </span>
              </div>
              <p className="text-sm text-foreground">{h.source.quote}</p>
              <div className="flex flex-wrap gap-2 text-[11px] text-muted">
                {h.status && <span>State: {h.status}</span>}
                {h.progress && <span className="text-emerald-600 dark:text-emerald-400">Progress</span>}
                {h.outcome && <span className="text-accent">Outcome</span>}
                {h.attention && !h.progress && !h.outcome && <span>Attention</span>}
                {h.attentionCount && <span>×{h.attentionCount} reported</span>}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
