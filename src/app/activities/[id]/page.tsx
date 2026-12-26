"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
  Plus,
  X,
  Zap,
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingActions, setEditingActions] = useState(false);
  const [newActionLabel, setNewActionLabel] = useState("");
  const [quickStatus, setQuickStatus] = useState<string | null>(null);
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);

  async function act(
    action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude" | "promote" | "demote",
  ) {
    if (!detail) return;
    setBusy(true);
    setMenuOpen(false);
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
      setQuickStatus(`Logged “${label}” — saved to ${detail.activity.name}.`);
      refresh();
      setTimeout(() => setQuickStatus(null), 3500);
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
      <div className="mx-auto max-w-[1320px] px-6 py-12 text-base text-muted flex items-center gap-2.5">
        <Loader2 size={18} className="animate-spin text-accent" /> Loading context…
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-12 space-y-4">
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
    <div className="mx-auto w-full max-w-[1320px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      {/* Top bar */}
      <div className="relative flex items-center justify-between gap-4">
        <Link href="/activities" className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent">
          <ArrowLeft size={16} /> Activities
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.pinned ? "unpin" : "pin")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium cursor-pointer ${
              activity.pinned ? "bg-[var(--accent-soft)] text-accent" : "august-pill"
            }`}
          >
            <Pin size={14} /> {activity.pinned ? "Pinned" : "Pin"}
          </button>
          <button
            type="button"
            aria-label="Manage activity"
            onClick={() => setMenuOpen((v) => !v)}
            className="august-pill rounded-xl p-2 cursor-pointer"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        {menuOpen && (
          <div className="august-card absolute right-0 top-12 z-20 w-56 rounded-xl p-1.5 space-y-0.5 text-sm">
            <button
              type="button"
              disabled={busy}
              onClick={() => act(activity.eligibility.eligible ? "demote" : "promote")}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {activity.eligibility.eligible ? "Keep in Universe only" : "Show on Home"}
            </button>
            {activity.lifecycle === "paused" || activity.lifecycle === "archived" || activity.lifecycle === "dormant" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => act("resume")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume activity
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => act("pause")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => act("conclude")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <CheckCircle2 size={14} /> Mark concluded
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act("archive")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Archive size={14} /> Archive
            </button>
          </div>
        )}
      </div>

      {/* Title */}
      <header className="space-y-2">
        {parent && (
          <Link
            href={`/activities/${encodeURIComponent(parent.id)}`}
            className="text-sm font-medium text-accent hover:underline"
          >
            Part of {parent.name}
          </Link>
        )}
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
            {activity.name}
          </h1>
          {activity.lifecycle !== "active" && (
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs capitalize text-muted">
              {activity.lifecycle}
            </span>
          )}
        </div>
        {activity.inactivityNote && (
          <p className="text-sm text-muted">{activity.inactivityNote}</p>
        )}
      </header>

      {/* Main layout: Context Continuation front & center + 1-tap logging */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-5 space-y-6">
          {resumeContext && (
            <section className="august-card rounded-2xl p-6 space-y-5">
              <h2 className="text-xl font-serif font-medium text-foreground">Where you left off</h2>
              <div className="space-y-4 text-[15px]">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">Latest</p>
                  <p className="text-foreground mt-1 leading-relaxed">
                    {resumeContext.lastDoing?.summary || "Nothing recorded yet."}
                  </p>
                </div>
                {resumeContext.lastAccomplished && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[var(--sage-ink)]">
                      Last win
                    </p>
                    <p className="text-foreground mt-1 leading-relaxed">
                      {resumeContext.lastAccomplished.summary}
                    </p>
                  </div>
                )}
                {resumeContext.plannedNext.status === "specified" && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-accent">
                      Planned next
                    </p>
                    <p className="text-foreground mt-1 leading-relaxed">
                      {resumeContext.plannedNext.summary}
                    </p>
                  </div>
                )}
                {resumeContext.why && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted">Why</p>
                    <p className="text-foreground/90 mt-1 leading-relaxed">
                      {resumeContext.why.summary}
                    </p>
                  </div>
                )}
              </div>

              {resumeContext.notWorking.length > 0 && (
                <div className="pt-4 border-t border-border/70 space-y-2">
                  <p className="text-sm font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertCircle size={15} /> Still open
                  </p>
                  <ul className="space-y-1.5 text-sm text-foreground/90">
                    {resumeContext.notWorking.map((n, i) => (
                      <li key={i} className="leading-relaxed">
                        · {n.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {resumeContext.decisions.length > 0 && (
                <div className="pt-4 border-t border-border/70 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">
                    Key decisions
                  </p>
                  <ul className="space-y-1.5 text-sm text-foreground/90">
                    {resumeContext.decisions.slice(-3).map((d, i) => (
                      <li key={i} className="leading-relaxed">
                        · {d.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {children.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground">Related threads</h2>
              <div className="space-y-2.5">
                {children.map((c) => (
                  <Link
                    key={c.id}
                    href={`/activities/${encodeURIComponent(c.id)}`}
                    className="august-card august-card-interactive block rounded-2xl p-4 space-y-1"
                  >
                    <span className="text-base font-medium text-foreground block truncate">
                      {c.name}
                    </span>
                    <p className="text-sm text-muted line-clamp-2">{c.readableSummary || c.currentState}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: 1-tap actions + Quick Update + Clean Timeline */}
        <div className="xl:col-span-7 space-y-6">
          <section className="august-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">One-tap log</h2>
              <button
                type="button"
                onClick={() => setEditingActions((v) => !v)}
                className="text-xs font-medium text-muted hover:text-accent cursor-pointer"
              >
                {editingActions ? "Done" : "Customize"}
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {activeQuickActions.map((label) => (
                <div key={label} className="inline-flex items-center rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fireQuickAction(label)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-foreground hover:bg-[var(--accent-soft)] hover:text-accent transition-colors cursor-pointer"
                  >
                    <Zap size={13} className="opacity-70" />
                    {label}
                  </button>
                  {editingActions && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Remove ${label}`}
                      onClick={() => saveQuickActions(activeQuickActions.filter((a) => a !== label))}
                      className="pr-3 py-2 text-muted hover:text-foreground cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {quickStatus && (
              <p
                role="status"
                className="rounded-xl bg-[var(--sage-soft)] px-3.5 py-2 text-sm font-medium text-[var(--sage-ink)] flex items-center gap-2"
              >
                <Check size={15} /> {quickStatus}
              </p>
            )}

            {editingActions && (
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
                  placeholder="Add a 1-tap action…"
                  maxLength={48}
                  className="flex-1 min-w-0 rounded-xl border border-border bg-background px-4 py-2 text-sm text-foreground outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={busy || !newActionLabel.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background cursor-pointer disabled:opacity-40"
                >
                  <Plus size={14} /> Add
                </button>
              </form>
            )}
          </section>

          <QuickCapture
            prefix={activity.name}
            placeholder={`Add a quick update for ${activity.name}…`}
            onSaved={refresh}
          />

          <section className="space-y-3">
            <h2 className="text-xl font-serif font-medium text-foreground">History</h2>
            <div className="august-card rounded-2xl divide-y divide-border/60">
              {activity.history.slice().reverse().map((h) => (
                <article key={h.observationId} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {new Date(h.occurredAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {" · "}
                      {new Date(h.occurredAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      {h.progress && (
                        <span className="rounded-full bg-[var(--sage-soft)] px-2.5 py-0.5 text-[var(--sage-ink)] font-medium">
                          Progress
                        </span>
                      )}
                      {h.outcome && (
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-accent font-medium">
                          Outcome
                        </span>
                      )}
                      {h.attentionCount && h.attentionCount > 1 && (
                        <span>×{h.attentionCount}</span>
                      )}
                    </div>
                  </div>
                  <p className="text-[15px] leading-relaxed text-foreground">{h.summary || h.source.quote}</p>
                  {h.source.quote && h.summary && h.source.quote.trim() !== h.summary.trim() && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenQuoteId(openQuoteId === h.observationId ? null : h.observationId)
                        }
                        className="text-xs text-muted hover:text-accent cursor-pointer"
                      >
                        {openQuoteId === h.observationId ? "Hide original note" : "Original note"}
                      </button>
                      {openQuoteId === h.observationId && (
                        <blockquote className="mt-2 text-sm text-muted border-l-2 border-accent pl-3">
                          {h.source.quote}
                        </blockquote>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
