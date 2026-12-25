"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  Pin,
  Search,
  Sparkles,
  X,
  AlertCircle,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import {
  runUniverseAction,
  useRelevantMemorySearch,
  useReopenOverview,
} from "@/lib/use-activity-hub";

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

export default function HomePage() {
  const { data, loading, error, refresh } = useReopenOverview(14);
  const { query, matches, loading: searching, search } = useRelevantMemorySearch();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openAttentionSource, setOpenAttentionSource] = useState<string | null>(null);
  const [today] = useState(() => new Date());

  async function handleDismissForgotten(id: string) {
    setBusyId(id);
    try {
      await runUniverseAction("dismiss_suggestion", id, "dismissed");
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleAttention(id: string, value: string) {
    setBusyId(id);
    try {
      await runUniverseAction("attention_state", id, value);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  const snap = data?.snapshot;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-10 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-muted">
            {format(today, "EEEE, MMMM d")}
          </p>
          <h1 className="text-3xl font-serif font-medium text-foreground mt-1">
            Welcome back
          </h1>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <Link
            href="/journal"
            className="rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent transition-colors"
          >
            Open full Journal
          </Link>
          <Link
            href="/activities"
            className="rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent transition-colors"
          >
            All Activities
          </Link>
        </div>
      </header>

      <section aria-label="Quick capture">
        <QuickCapture onSaved={refresh} />
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 text-sm text-foreground flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={refresh}
            className="rounded-xl border border-border px-3 py-1.5 text-xs hover:border-accent cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="flex items-center gap-2 text-sm text-muted py-8" role="status">
          <Loader2 size={16} className="animate-spin" /> Loading your overview…
        </p>
      ) : data && snap ? (
        <>
          {data.sample && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs text-foreground">
              Showing a read-only preview because the Universe index tables are not installed yet. Your journal entries remain safe in{" "}
              <Link href="/journal" className="underline text-accent">
                Journal
              </Link>.
            </div>
          )}

          {data.changes && data.changes.newObservationCount > 0 && (
            <section className="rounded-2xl border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Sparkles size={16} className="text-accent shrink-0" />
                <span>
                  <strong>{data.changes.newObservationCount}</strong> new{" "}
                  {data.changes.newObservationCount === 1 ? "update" : "updates"} across{" "}
                  <strong>{data.changes.updatedActivities.length}</strong>{" "}
                  {data.changes.updatedActivities.length === 1 ? "activity" : "activities"} since your last visit.
                </span>
              </div>
              <Link href="/activities" className="text-xs text-accent hover:underline">
                View updates
              </Link>
            </section>
          )}

          {/* Needs Your Attention */}
          {snap.attentionItems.length > 0 && (
            <section aria-labelledby="attention-heading" className="space-y-3">
              <h2 id="attention-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Bell size={16} className="text-accent" /> Needs your attention ({snap.attentionItems.length})
              </h2>
              <div className="space-y-2.5">
                {snap.attentionItems.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <Link
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="text-sm font-medium text-foreground hover:text-accent transition-colors block"
                      >
                        {item.title}
                      </Link>
                      <p className="text-xs text-foreground/90">{item.summary}</p>
                      <p className="text-[11px] text-muted">{item.why}</p>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAttentionSource(openAttentionSource === item.id ? null : item.id)
                        }
                        className="text-[11px] text-accent hover:underline cursor-pointer"
                      >
                        {openAttentionSource === item.id ? "Hide source" : "Show source"}
                      </button>
                      {openAttentionSource === item.id && (
                        <div className="pt-1 space-y-1">
                          {item.sources.map((s) => (
                            <blockquote
                              key={s.observationId}
                              className="text-xs text-muted border-l-2 border-accent pl-2.5"
                            >
                              {s.quote}
                            </blockquote>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAttention(item.id, "resolved")}
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-foreground hover:border-accent cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          handleAttention(
                            item.id,
                            `deferred:${new Date(Date.now() + 3 * 86400000).toISOString()}`,
                          )
                        }
                        className="rounded-lg border border-border px-2.5 py-1 text-[11px] text-muted hover:text-foreground cursor-pointer"
                      >
                        Defer 3d
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAttention(item.id, "dismissed")}
                        aria-label={`Dismiss ${item.title}`}
                        className="rounded-lg p-1 text-muted hover:text-foreground cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* A. Pinned Activities */}
          {snap.pinnedActivities.length > 0 && (
            <section aria-labelledby="pinned-heading" className="space-y-3">
              <h2 id="pinned-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Pin size={15} className="text-accent" /> Pinned
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {snap.pinnedActivities.map((act) => (
                  <Link
                    key={act.activityId}
                    href={`/activities/${encodeURIComponent(act.activityId)}`}
                    className="group rounded-2xl border border-border bg-surface p-4 hover:border-accent transition-colors flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-foreground group-hover:text-accent transition-colors truncate">
                        {act.name}
                      </h3>
                      <span className="text-[11px] text-muted shrink-0">{formatGap(act.gapDays)}</span>
                    </div>
                    <p className="text-xs text-muted line-clamp-2">{act.lastSummary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* B. Important Ongoing Activities */}
          <section aria-labelledby="ongoing-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="ongoing-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Activity size={16} className="text-accent" /> Ongoing activities
              </h2>
              <Link href="/activities" className="text-xs text-muted hover:text-accent inline-flex items-center gap-1">
                Manage ({snap.ongoingActivities.length + snap.pinnedActivities.length} active · {snap.universeEntityCount} in Universe) <ArrowRight size={12} />
              </Link>
            </div>
            {snap.ongoingActivities.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {snap.ongoingActivities.slice(0, 6).map((act) => (
                  <Link
                    key={act.activityId}
                    href={`/activities/${encodeURIComponent(act.activityId)}`}
                    className="group rounded-2xl border border-border bg-surface p-4 hover:border-accent transition-colors flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-foreground group-hover:text-accent transition-colors truncate">
                        {act.name}
                      </h3>
                      <span className="text-[11px] text-muted shrink-0">
                        {formatGap(act.gapDays)}
                      </span>
                    </div>
                    <p className="text-xs text-muted line-clamp-2">{act.lastSummary}</p>
                    <div className="mt-auto pt-1 flex items-center gap-2 text-[11px] text-muted">
                      <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-accent">
                        {act.nature.replace(/_/g, " ")}
                      </span>
                      {act.unresolvedIssueCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <AlertCircle size={11} /> {act.unresolvedIssueCount} open
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted">
                No eligible ongoing activities yet. Capture a project or promote an entity from{" "}
                <Link href="/activities" className="text-accent underline">
                  Activities
                </Link>.
              </p>
            )}
          </section>

          {/* C & F. Responsibilities & Finite Tasks */}
          {(snap.responsibilities.length > 0 || snap.finiteTasks.length > 0) && (
            <section aria-labelledby="resp-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="resp-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-accent" /> Responsibilities &amp; finite tasks
                </h2>
                <Link href="/tasks" className="text-xs text-muted hover:text-accent inline-flex items-center gap-1">
                  Open Tasks <ArrowRight size={12} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[...snap.responsibilities, ...snap.finiteTasks].slice(0, 4).map((t) => (
                  <Link
                    key={t.activityId}
                    href={`/activities/${encodeURIComponent(t.activityId)}`}
                    className="rounded-2xl border border-border bg-surface p-3.5 hover:border-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground truncate">{t.name}</span>
                      <span className="text-[10px] text-muted shrink-0">{formatGap(t.gapDays)}</span>
                    </div>
                    <p className="text-xs text-muted line-clamp-1">{t.lastSummary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* D & E. Recent Meaningful Developments & Personal Discoveries */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section aria-labelledby="devs-heading" className="space-y-3">
              <h2 id="devs-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Compass size={16} className="text-accent" /> Recent developments
              </h2>
              {data.developments.items.length ? (
                <div className="space-y-2.5">
                  {data.developments.items.slice(0, 6).map((dev, idx) => (
                    <Link
                      key={`${dev.activityId}-${idx}`}
                      href={`/activities/${encodeURIComponent(dev.activityId)}`}
                      className="block rounded-2xl border border-border bg-surface p-3.5 hover:border-accent transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground truncate">
                          {dev.activityName}
                        </span>
                        <span className="text-[10px] uppercase tracking-wide rounded-md bg-border/40 px-1.5 py-0.5 text-muted shrink-0">
                          {dev.kind.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-xs text-muted line-clamp-2">{dev.summary}</p>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-border bg-surface p-4 text-xs text-muted">
                  Recent developments will appear here as you write.
                </p>
              )}
            </section>

            <section aria-labelledby="disc-heading" className="space-y-3">
              <h2 id="disc-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Sparkles size={16} className="text-accent" /> From your memory &amp; Universe
              </h2>
              {snap.discoveries.length ? (
                <div className="space-y-2.5">
                  {snap.discoveries.slice(0, 5).map((d) => (
                    <Link
                      key={d.id}
                      href={`/activities/${encodeURIComponent(d.activityId)}`}
                      className="block rounded-2xl border border-border bg-surface p-3.5 hover:border-accent transition-colors space-y-1"
                    >
                      <span className="text-sm font-medium text-foreground block truncate">{d.title}</span>
                      <p className="text-xs text-muted line-clamp-2">{d.summary}</p>
                      <p className="text-[11px] text-muted/80">{d.why}</p>
                    </Link>
                  ))}
                </div>
              ) : data.forgotten.length ? (
                <div className="space-y-2.5">
                  {data.forgotten.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-border bg-surface p-4 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <Link
                          href={`/activities/${encodeURIComponent(item.activityId)}`}
                          className="text-sm font-medium text-foreground hover:text-accent transition-colors block truncate"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-muted line-clamp-2">{item.summary}</p>
                        <p className="text-[11px] text-muted/80 flex items-center gap-1">
                          <Clock size={11} /> Last mentioned {item.gapDays}d ago
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDismissForgotten(item.id)}
                        disabled={busyId === item.id}
                        aria-label={`Dismiss ${item.name}`}
                        className="rounded-lg p-1.5 text-muted hover:text-foreground cursor-pointer shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-border bg-surface p-4 text-xs text-muted">
                  Older discoveries, evolution highlights, and connections will surface here as your history grows.
                </p>
              )}
            </section>
          </div>

          {/* Recall from history */}
          <section aria-labelledby="memory-search-heading" className="space-y-3">
            <h2 id="memory-search-heading" className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Search size={16} className="text-accent" /> Recall from your history
            </h2>
            <input
              type="search"
              value={query}
              onChange={(e) => void search(e.target.value)}
              placeholder="Search past decisions, projects, interests, or ideas…"
              className="w-full rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground placeholder:text-muted/80 outline-none focus:border-accent transition-colors"
            />
            {searching ? (
              <p className="text-xs text-muted flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Searching…
              </p>
            ) : matches.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {matches.map((m) => (
                  <Link
                    key={m.activityId}
                    href={`/activities/${encodeURIComponent(m.activityId)}`}
                    className="rounded-2xl border border-border bg-surface p-3.5 hover:border-accent transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground truncate">{m.name}</span>
                      <span className="text-[10px] text-muted">{m.lifecycle}</span>
                    </div>
                    <p className="text-xs text-muted line-clamp-2">{m.excerpt}</p>
                  </Link>
                ))}
              </div>
            ) : query.trim() ? (
              <p className="text-xs text-muted">No matching memories found for “{query}”.</p>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
