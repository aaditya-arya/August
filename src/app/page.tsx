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
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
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
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-10">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.16em] text-muted">
            {format(today, "EEEE, MMMM d")}
          </p>
          <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground mt-1.5 tracking-tight">
            Welcome back
          </h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link
            href="/journal"
            className="rounded-xl border border-border bg-surface px-4 py-2.5 text-foreground hover:border-accent transition-colors"
          >
            Open full Journal
          </Link>
          <Link
            href="/activities"
            className="rounded-xl border border-border bg-surface px-4 py-2.5 text-foreground hover:border-accent transition-colors"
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
          className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-base text-foreground flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={refresh}
            className="rounded-xl border border-border px-4 py-2 text-sm hover:border-accent cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-8" role="status">
          <Loader2 size={18} className="animate-spin" /> Loading your overview…
        </p>
      ) : data && snap ? (
        <>
          {data.sample && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 px-5 py-3.5 text-sm text-foreground">
              The Universe index tables are waiting for setup. Your journal entries remain safe in{" "}
              <Link href="/journal" className="underline text-accent font-medium">
                Journal
              </Link>.
            </div>
          )}

          {data.changes && data.changes.newObservationCount > 0 && (
            <section className="rounded-2xl border border-border bg-surface px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-base text-foreground">
                <Sparkles size={18} className="text-accent shrink-0" />
                <span>
                  <strong>{data.changes.newObservationCount}</strong> new{" "}
                  {data.changes.newObservationCount === 1 ? "update" : "updates"} across{" "}
                  <strong>{data.changes.updatedActivities.length}</strong>{" "}
                  {data.changes.updatedActivities.length === 1 ? "activity" : "activities"} since your last visit.
                </span>
              </div>
              <Link href="/history" className="text-sm font-medium text-accent hover:underline">
                View updates
              </Link>
            </section>
          )}

          {/* Needs Your Attention */}
          {snap.attentionItems.length > 0 && (
            <section aria-labelledby="attention-heading" className="space-y-4">
              <h2 id="attention-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                <Bell size={18} className="text-accent" /> Needs your attention ({snap.attentionItems.length})
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {snap.attentionItems.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-border bg-surface p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <Link
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="text-lg font-medium text-foreground hover:text-accent transition-colors block"
                      >
                        {item.title}
                      </Link>
                      <p className="text-[15px] leading-relaxed text-foreground/90">{item.summary}</p>
                      <p className="text-sm text-muted">{item.why}</p>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAttentionSource(openAttentionSource === item.id ? null : item.id)
                        }
                        className="text-sm text-accent hover:underline cursor-pointer"
                      >
                        {openAttentionSource === item.id ? "Hide source" : "Show source"}
                      </button>
                      {openAttentionSource === item.id && (
                        <div className="pt-1.5 space-y-2">
                          {item.sources.map((s) => (
                            <blockquote
                              key={s.observationId}
                              className="text-sm text-muted border-l-2 border-accent pl-3"
                            >
                              {s.quote}
                            </blockquote>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAttention(item.id, "resolved")}
                        className="rounded-xl border border-border px-3 py-1.5 text-sm text-foreground hover:border-accent cursor-pointer"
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
                        className="rounded-xl border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground cursor-pointer"
                      >
                        Defer 3d
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAttention(item.id, "dismissed")}
                        aria-label={`Dismiss ${item.title}`}
                        className="ml-auto rounded-xl p-2 text-muted hover:text-foreground cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* A. Pinned Activities */}
          {snap.pinnedActivities.length > 0 && (
            <section aria-labelledby="pinned-heading" className="space-y-4">
              <h2 id="pinned-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                <Pin size={18} className="text-accent" /> Pinned
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {snap.pinnedActivities.map((act) => (
                  <Link
                    key={act.activityId}
                    href={`/activities/${encodeURIComponent(act.activityId)}`}
                    className="group rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-lg font-medium text-foreground group-hover:text-accent transition-colors truncate">
                        {act.name}
                      </h3>
                      <span className="text-xs text-muted shrink-0">{formatGap(act.gapDays)}</span>
                    </div>
                    <p className="text-[15px] leading-relaxed text-muted line-clamp-2">{act.lastSummary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* B. Important Ongoing Activities */}
          <section aria-labelledby="ongoing-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="ongoing-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                <Activity size={18} className="text-accent" /> Ongoing activities
              </h2>
              <Link href="/activities" className="text-sm text-muted hover:text-accent inline-flex items-center gap-1.5">
                Manage ({snap.ongoingActivities.length + snap.pinnedActivities.length} active · {snap.universeEntityCount} in Universe) <ArrowRight size={14} />
              </Link>
            </div>
            {snap.ongoingActivities.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {snap.ongoingActivities.slice(0, 9).map((act) => (
                  <Link
                    key={act.activityId}
                    href={`/activities/${encodeURIComponent(act.activityId)}`}
                    className="group rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-lg font-medium text-foreground group-hover:text-accent transition-colors truncate">
                        {act.name}
                      </h3>
                      <span className="text-xs text-muted shrink-0">
                        {formatGap(act.gapDays)}
                      </span>
                    </div>
                    <p className="text-[15px] leading-relaxed text-muted line-clamp-3">{act.lastSummary}</p>
                    <div className="mt-auto pt-2 flex items-center gap-2.5 text-xs text-muted">
                      <span className="rounded-lg bg-accent/10 px-2.5 py-1 text-accent font-medium capitalize">
                        {act.nature.replace(/_/g, " ")}
                      </span>
                      {act.unresolvedIssueCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <AlertCircle size={13} /> {act.unresolvedIssueCount} open
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-border bg-surface p-6 text-base text-muted">
                No eligible ongoing activities yet. Capture a project above or promote an entity from{" "}
                <Link href="/activities" className="text-accent underline">
                  Activities
                </Link>.
              </p>
            )}
          </section>

          {/* C & F. Responsibilities & Finite Tasks */}
          {(snap.responsibilities.length > 0 || snap.finiteTasks.length > 0) && (
            <section aria-labelledby="resp-heading" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="resp-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-accent" /> Responsibilities &amp; finite tasks
                </h2>
                <Link href="/tasks" className="text-sm text-muted hover:text-accent inline-flex items-center gap-1.5">
                  Open Tasks <ArrowRight size={14} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[...snap.responsibilities, ...snap.finiteTasks].slice(0, 6).map((t) => (
                  <Link
                    key={t.activityId}
                    href={`/activities/${encodeURIComponent(t.activityId)}`}
                    className="rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-medium text-foreground truncate">{t.name}</span>
                      <span className="text-xs text-muted shrink-0">{formatGap(t.gapDays)}</span>
                    </div>
                    <p className="text-sm text-muted line-clamp-2">{t.lastSummary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* D & E. Recent Developments & Personal Discoveries */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
            <section aria-labelledby="devs-heading" className="xl:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="devs-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                  <Compass size={18} className="text-accent" /> Recent developments
                </h2>
                <Link href="/history" className="text-sm text-muted hover:text-accent inline-flex items-center gap-1">
                  Full history <ArrowRight size={14} />
                </Link>
              </div>
              {data.developments.items.length ? (
                <div className="space-y-3">
                  {data.developments.items.slice(0, 6).map((dev, idx) => (
                    <Link
                      key={`${dev.activityId}-${idx}`}
                      href={`/activities/${encodeURIComponent(dev.activityId)}`}
                      className="block rounded-2xl border border-border bg-surface p-4 md:p-5 hover:border-accent transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base font-medium text-foreground truncate">
                          {dev.activityName}
                        </span>
                        <span className="text-xs uppercase tracking-wide rounded-lg bg-border/40 px-2.5 py-0.5 text-muted shrink-0">
                          {dev.kind.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-sm md:text-[15px] leading-relaxed text-muted line-clamp-2">{dev.summary}</p>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted">
                  Recent developments will appear here as you write.
                </p>
              )}
            </section>

            <section aria-labelledby="disc-heading" className="xl:col-span-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="disc-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
                  <Sparkles size={18} className="text-accent" /> From your memory
                </h2>
                <Link href="/discover" className="text-sm text-muted hover:text-accent inline-flex items-center gap-1">
                  Discover <ArrowRight size={14} />
                </Link>
              </div>
              {snap.discoveries.length ? (
                <div className="space-y-3">
                  {snap.discoveries.slice(0, 5).map((d) => (
                    <Link
                      key={d.id}
                      href={`/activities/${encodeURIComponent(d.activityId)}`}
                      className="block rounded-2xl border border-border bg-surface p-4 md:p-5 hover:border-accent transition-colors space-y-1.5"
                    >
                      <span className="text-base font-medium text-foreground block truncate">{d.title}</span>
                      <p className="text-sm text-muted line-clamp-2">{d.summary}</p>
                      <p className="text-xs text-muted/80">{d.why}</p>
                    </Link>
                  ))}
                </div>
              ) : data.forgotten.length ? (
                <div className="space-y-3">
                  {data.forgotten.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-border bg-surface p-5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <Link
                          href={`/activities/${encodeURIComponent(item.activityId)}`}
                          className="text-base font-medium text-foreground hover:text-accent transition-colors block truncate"
                        >
                          {item.name}
                        </Link>
                        <p className="text-sm text-muted line-clamp-2">{item.summary}</p>
                        <p className="text-xs text-muted/80 flex items-center gap-1.5">
                          <Clock size={12} /> Last mentioned {item.gapDays}d ago
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDismissForgotten(item.id)}
                        disabled={busyId === item.id}
                        aria-label={`Dismiss ${item.name}`}
                        className="rounded-lg p-2 text-muted hover:text-foreground cursor-pointer shrink-0"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted">
                  Older discoveries, evolution highlights, and connections will surface here as your history grows.
                </p>
              )}
            </section>
          </div>

          {/* Recall from history */}
          <section aria-labelledby="memory-search-heading" className="space-y-4">
            <h2 id="memory-search-heading" className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
              <Search size={18} className="text-accent" /> Recall from your history
            </h2>
            <input
              type="search"
              value={query}
              onChange={(e) => void search(e.target.value)}
              placeholder="Search past decisions, projects, interests, or ideas…"
              className="w-full rounded-2xl border border-border bg-surface px-5 py-3.5 text-base text-foreground placeholder:text-muted/80 outline-none focus:border-accent transition-colors"
            />
            {searching ? (
              <p className="text-sm text-muted flex items-center gap-2">
                <Loader2 size={15} className="animate-spin" /> Searching…
              </p>
            ) : matches.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {matches.map((m) => (
                  <Link
                    key={m.activityId}
                    href={`/activities/${encodeURIComponent(m.activityId)}`}
                    className="rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-medium text-foreground truncate">{m.name}</span>
                      <span className="text-xs text-muted capitalize">{m.lifecycle}</span>
                    </div>
                    <p className="text-sm text-muted line-clamp-2">{m.excerpt}</p>
                  </Link>
                ))}
              </div>
            ) : query.trim() ? (
              <p className="text-sm text-muted">No matching memories found for “{query}”.</p>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
