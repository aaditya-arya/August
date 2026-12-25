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
      <div className="mx-auto max-w-[1440px] px-6 py-12 text-base text-muted flex items-center gap-2.5">
        <Loader2 size={18} className="animate-spin" /> Loading activity context…
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-12 space-y-4">
        <Link href="/activities" className="inline-flex items-center gap-2 text-base text-accent hover:underline">
          <ArrowLeft size={16} /> Back to Activities
        </Link>
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">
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
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/activities" className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent">
          <ArrowLeft size={16} /> All Activities
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.pinned ? "unpin" : "pin")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
          >
            <Pin size={14} /> {activity.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.eligibility.eligible ? "demote" : "promote")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
          >
            {activity.eligibility.eligible ? "Keep in Universe only" : "Promote to Home"}
          </button>
          {activity.lifecycle === "paused" || activity.lifecycle === "archived" || activity.lifecycle === "dormant" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => act("resume")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
            >
              <Play size={14} /> Resume
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => act("pause")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
            >
              <Pause size={14} /> Pause
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => act("conclude")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
          >
            <CheckCircle2 size={14} /> Conclude
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act("archive")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground hover:border-accent cursor-pointer"
          >
            <Archive size={14} /> Archive
          </button>
        </div>
      </div>

      <header className="space-y-3">
        {parent && (
          <Link
            href={`/activities/${encodeURIComponent(parent.id)}`}
            className="text-sm text-accent hover:underline"
          >
            Part of {parent.name}
          </Link>
        )}
        <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground flex items-center gap-3 tracking-tight">
          {activity.pinned && <Pin size={22} className="text-accent shrink-0" />}
          {activity.name}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
          <span className="rounded-lg bg-accent/10 px-3 py-1 text-accent font-medium capitalize">
            {activity.nature.replace(/_/g, " ")}
          </span>
          <span className="capitalize rounded-lg bg-border/40 px-3 py-1">
            {activity.lifecycle}
          </span>
          <span>Relation: {activity.userRelation.replace(/_/g, " ")}</span>
          <span>· {activity.signals.attentionEvents} interactions</span>
          <span>· {activity.signals.progressEvents} progress</span>
          <span>· {activity.signals.outcomeEvents} outcomes</span>
        </div>
        {activity.inactivityNote && (
          <p className="text-sm text-muted">{activity.inactivityNote}</p>
        )}
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left: Quick Actions, Quick Update, Chronological History */}
        <div className="xl:col-span-7 space-y-6">
          <section className="rounded-2xl border border-border bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">Quick actions (1-tap log)</h2>
              {quickStatus && <span className="text-sm text-accent font-medium">{quickStatus}</span>}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {activeQuickActions.map((label) => (
                <div key={label} className="inline-flex items-center rounded-xl border border-border bg-background overflow-hidden">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fireQuickAction(label)}
                    className="px-4 py-2 text-sm font-medium text-foreground hover:bg-accent/10 transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Remove ${label}`}
                    onClick={() => saveQuickActions(activeQuickActions.filter((a) => a !== label))}
                    className="px-2 py-2 text-muted hover:text-foreground cursor-pointer"
                  >
                    <X size={13} />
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
              className="flex items-center gap-2.5 pt-1"
            >
              <input
                type="text"
                value={newActionLabel}
                onChange={(e) => setNewActionLabel(e.target.value)}
                placeholder="Add custom quick action…"
                maxLength={48}
                className="flex-1 min-w-0 rounded-xl border border-border bg-background px-4 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={busy || !newActionLabel.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm text-foreground hover:border-accent cursor-pointer disabled:opacity-40"
              >
                <Plus size={14} /> Add
              </button>
            </form>
          </section>

          <section className="space-y-2.5">
            <p className="text-sm font-medium text-muted">Log a natural-language update for {activity.name}</p>
            <QuickCapture
              prefix={activity.name}
              placeholder={`Update ${activity.name}…`}
              onSaved={refresh}
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-serif font-medium text-foreground">History &amp; source evidence</h2>
            <div className="space-y-3">
              {activity.history.slice().reverse().map((h) => (
                <article
                  key={h.observationId}
                  className="rounded-2xl border border-border bg-surface p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {new Date(h.occurredAt).toLocaleString()}
                      {h.occurredDiffersFromWritten ? ` (written ${h.writtenAt.slice(0, 10)})` : ""}
                    </span>
                    <span className="rounded-lg bg-border/40 px-2.5 py-0.5 text-xs uppercase">
                      {h.role}
                    </span>
                  </div>
                  <p className="text-base leading-relaxed text-foreground">{h.source.quote}</p>
                  <div className="flex flex-wrap gap-2.5 text-xs text-muted">
                    {h.status && <span>State: {h.status}</span>}
                    {h.progress && <span className="text-emerald-600 dark:text-emerald-400 font-medium">Progress</span>}
                    {h.outcome && <span className="text-accent font-medium">Outcome</span>}
                    {h.attention && !h.progress && !h.outcome && <span>Attention</span>}
                    {h.attentionCount && <span>×{h.attentionCount} reported</span>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Resume Context + Sub-activities */}
        <div className="xl:col-span-5 space-y-6">
          {resumeContext && (
            <section className="rounded-2xl border border-border bg-surface p-6 space-y-5">
              <h2 className="text-xl font-serif font-medium text-foreground">Where you left off</h2>
              <div className="space-y-4 text-base">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Last doing</p>
                  <p className="text-foreground mt-1 leading-relaxed">{resumeContext.lastDoing?.summary || "Not recorded"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Last accomplished</p>
                  <p className="text-foreground mt-1 leading-relaxed">{resumeContext.lastAccomplished?.summary || "No progress milestone recorded yet"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Explicit next step</p>
                  <p className="text-foreground mt-1 leading-relaxed">
                    {resumeContext.plannedNext.status === "specified"
                      ? resumeContext.plannedNext.summary
                      : resumeContext.plannedNext.note}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Why / reasoning</p>
                  <p className="text-foreground mt-1 leading-relaxed">{resumeContext.why?.summary || "Not stated"}</p>
                </div>
              </div>

              {resumeContext.notWorking.length > 0 && (
                <div className="pt-4 border-t border-border space-y-2">
                  <p className="text-sm font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertCircle size={15} /> Unresolved issues
                  </p>
                  <ul className="list-disc pl-5 text-sm text-foreground space-y-1.5">
                    {resumeContext.notWorking.map((n, i) => (
                      <li key={i}>{n.summary}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resumeContext.suggestions.length > 0 && (
                <div className="pt-4 border-t border-border space-y-2">
                  <p className="text-sm font-medium text-muted">Grounded suggestions (not confirmed commitments)</p>
                  <ul className="list-disc pl-5 text-sm text-muted space-y-1.5">
                    {resumeContext.suggestions.map((s, i) => (
                      <li key={i}>{s.text}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {children.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-serif font-medium text-foreground">Sub-activities &amp; components</h2>
              <div className="space-y-3">
                {children.map((c) => (
                  <Link
                    key={c.id}
                    href={`/activities/${encodeURIComponent(c.id)}`}
                    className="block rounded-2xl border border-border bg-surface p-4 hover:border-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-medium text-foreground truncate">{c.name}</span>
                      <span className="text-xs capitalize text-muted">{c.lifecycle}</span>
                    </div>
                    <p className="text-sm text-muted line-clamp-2">{c.currentState || c.nature.replace(/_/g, " ")}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
