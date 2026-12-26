"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Pin,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useReopenOverview,
} from "@/lib/use-activity-hub";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

const STARTER_CHIPS = [
  "Finished an update on ",
  "Still stuck on ",
  "Decided to ",
];

export default function HomePage() {
  const { data, loading, error, refresh } = useReopenOverview(14);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openAttentionSource, setOpenAttentionSource] = useState<string | null>(null);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [captureDraft, setCaptureDraft] = useState("");
  const [tapReward, setTapReward] = useState<string | null>(null);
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

  async function handleAttention(id: string, value: string, label?: string) {
    setBusyId(id);
    try {
      await runUniverseAction("attention_state", id, value);
      if (value === "resolved" && label) {
        setTapReward(`Marked “${label}” resolved.`);
        setTimeout(() => setTapReward(null), 3500);
      }
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleOneTapLog(
    e: React.MouseEvent,
    activityId: string,
    activityName: string,
    actionLabel: string,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const keyId = `${activityId}:${actionLabel}`;
    if (busyId === keyId) return;
    setBusyId(keyId);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const minuteBucket = new Date().toISOString().slice(0, 16);
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `home-tap-${activityId}-${actionLabel.toLowerCase()}-${minuteBucket}`,
        },
        body: JSON.stringify({
          content: `${activityName}: ${actionLabel}.`,
          currentTime: new Date().toISOString(),
          timezone: tz,
        }),
      });
      if (res.ok) {
        setTapReward(`Logged “${actionLabel}” for ${activityName}.`);
        notifyUniverseUpdated();
        refresh();
        setTimeout(() => setTapReward(null), 3500);
      }
    } finally {
      setBusyId(null);
    }
  }

  const snap = data?.snapshot;

  const focusActivities = useMemo(() => {
    if (!snap) return [];
    const seen = new Set<string>();
    const combined = [...snap.pinnedActivities, ...snap.ongoingActivities];
    return combined.filter((a) => {
      if (seen.has(a.activityId)) return false;
      seen.add(a.activityId);
      return true;
    });
  }, [snap]);

  const momentumText = useMemo(() => {
    if (!data) return null;
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayCount = data.developments.items.filter(
      (i) => i.at.slice(0, 10) === todayKey || i.writtenAt.slice(0, 10) === todayKey,
    ).length;
    const winsCount =
      data.developments.counts.milestones +
      data.developments.counts.outcomes +
      data.developments.counts.progressEvents;
    const parts: string[] = [];
    if (todayCount > 0) parts.push(`${todayCount} ${todayCount === 1 ? "update" : "updates"} today`);
    if (winsCount > 0) parts.push(`${winsCount} ${winsCount === 1 ? "step forward" : "steps forward"} recently`);
    return parts.length ? parts.join(" · ") : null;
  }, [data]);

  const isBrandNew =
    Boolean(snap) &&
    focusActivities.length === 0 &&
    (snap?.attentionItems.length ?? 0) === 0 &&
    (data?.developments.items.length ?? 0) === 0 &&
    (snap?.discoveries.length ?? 0) === 0;

  const visibleAttention = snap
    ? showAllAttention
      ? snap.attentionItems
      : snap.attentionItems.slice(0, 3)
    : [];

  return (
    <div className="mx-auto w-full max-w-[1320px] px-6 py-8 md:px-10 md:py-10 space-y-10">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-muted">
            {format(today, "EEEE, MMMM d")}
          </p>
          <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
            {greetingForHour(today.getHours())}
          </h1>
          {momentumText && (
            <p className="text-sm font-medium text-[var(--sage-ink)] inline-flex items-center gap-1.5 pt-1">
              <CheckCircle2 size={15} /> {momentumText}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2.5 text-sm">
          <Link
            href="/journal"
            className="august-pill rounded-xl px-4 py-2.5 font-medium"
          >
            Write in Journal
          </Link>
          <Link
            href="/tasks"
            className="august-pill rounded-xl px-4 py-2.5 font-medium"
          >
            Tasks
          </Link>
        </div>
      </header>

      {/* Capture + Instant 1-tap reward */}
      <section aria-label="Quick capture" className="space-y-3">
        <QuickCapture
          value={captureDraft}
          onValueChange={setCaptureDraft}
          onSaved={refresh}
        />

        {tapReward && (
          <div
            role="status"
            className="rounded-xl bg-[var(--sage-soft)] px-4 py-2.5 text-sm font-medium text-[var(--sage-ink)] flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <Check size={16} /> {tapReward}
            </span>
            <button
              type="button"
              onClick={() => setTapReward(null)}
              className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {error ? (
        <div
          role="alert"
          className="august-card rounded-2xl p-6 text-base text-foreground flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={refresh}
            className="august-pill rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-10" role="status">
          <Loader2 size={18} className="animate-spin text-accent" /> Gathering where you left off…
        </p>
      ) : data && snap ? (
        <>
          {data.sample && (
            <div className="august-card rounded-2xl px-5 py-4 text-sm text-muted">
              Memory indexing is still initializing. Your notes remain safe in{" "}
              <Link href="/journal" className="underline text-accent font-medium">
                Journal
              </Link>
              .
            </div>
          )}

          {/* Brand-new frictionless onboarding — never asks for personal disclosure */}
          {isBrandNew ? (
            <section className="august-card rounded-3xl p-8 md:p-10 space-y-6">
              <div className="max-w-2xl space-y-2.5">
                <h2 className="text-2xl md:text-3xl font-serif font-medium text-foreground">
                  Start with a single sentence.
                </h2>
                <p className="text-base leading-relaxed text-muted">
                  You don’t need to set up folders, projects, or a profile. Just drop one quick update, decision, or thought above — August keeps the thread so you can pick it back up anytime.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setCaptureDraft(chip)}
                    className="august-pill rounded-full px-4 py-2 text-sm font-medium cursor-pointer"
                  >
                    “{chip}…”
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <>
              {/* 1. Needs Your Attention — calm, concise, max 3 */}
              {visibleAttention.length > 0 && (
                <section aria-labelledby="attention-heading" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="attention-heading"
                      className="text-xl font-serif font-medium text-foreground flex items-center gap-2.5"
                    >
                      <Bell size={18} className="text-accent" /> Needs your attention
                    </h2>
                    {snap.attentionItems.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllAttention((v) => !v)}
                        className="text-sm text-muted hover:text-accent cursor-pointer"
                      >
                        {showAllAttention ? "Show fewer" : `Show all (${snap.attentionItems.length})`}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {visibleAttention.map((item) => (
                      <div
                        key={item.id}
                        className="august-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/activities/${encodeURIComponent(item.activityId)}`}
                              className="text-base font-semibold text-foreground hover:text-accent transition-colors truncate"
                            >
                              {item.activityName}
                            </Link>
                            {item.gapDays !== null && (
                              <span className="text-xs text-muted shrink-0">
                                {formatGap(item.gapDays)}
                              </span>
                            )}
                          </div>
                          <p className="text-[15px] leading-relaxed text-foreground/90 line-clamp-3">
                            {item.summary}
                          </p>
                          {openAttentionSource === item.id && (
                            <div className="pt-2 space-y-2">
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
                        <div className="flex items-center gap-2 pt-3 border-t border-border/60">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleAttention(item.id, "resolved", item.activityName)}
                            className="august-pill rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
                          >
                            Done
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
                            className="rounded-lg px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                          >
                            Later
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenAttentionSource(
                                openAttentionSource === item.id ? null : item.id,
                              )
                            }
                            className="rounded-lg px-2.5 py-1.5 text-xs text-muted hover:text-accent cursor-pointer"
                          >
                            {openAttentionSource === item.id ? "Hide" : "Source"}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleAttention(item.id, "dismissed")}
                            aria-label={`Dismiss ${item.title}`}
                            className="ml-auto rounded-lg p-1.5 text-muted hover:text-foreground cursor-pointer"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 2. Where You Left Off — Pinned + Active Ongoing with 1-tap actions */}
              {focusActivities.length > 0 && (
                <section aria-labelledby="ongoing-heading" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="ongoing-heading"
                      className="text-xl font-serif font-medium text-foreground"
                    >
                      Where you left off
                    </h2>
                    <Link
                      href="/activities"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      All activities <ArrowRight size={14} />
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {focusActivities.slice(0, 6).map((act) => {
                      const quickPills = (act.quickActions || []).slice(0, 2);
                      return (
                        <Link
                          key={act.activityId}
                          href={`/activities/${encodeURIComponent(act.activityId)}`}
                          className="august-card august-card-interactive group rounded-2xl p-6 flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-lg font-semibold text-foreground group-hover:text-accent transition-colors flex items-center gap-2 min-w-0">
                              {act.pinned && <Pin size={14} className="text-accent shrink-0" />}
                              <span className="truncate">{act.name}</span>
                            </h3>
                            <span className="text-xs text-muted shrink-0">
                              {formatGap(act.gapDays)}
                            </span>
                          </div>

                          <p className="text-[15px] leading-relaxed text-muted line-clamp-2">
                            {act.lastSummary}
                          </p>

                          {(act.plannedNext || act.unresolvedIssueCount > 0) && (
                            <div className="text-xs text-muted/90 space-y-1">
                              {act.unresolvedIssueCount > 0 && (
                                <p className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                                  <AlertCircle size={13} /> {act.unresolvedIssueCount} open{" "}
                                  {act.unresolvedIssueCount === 1 ? "issue" : "issues"}
                                </p>
                              )}
                              {act.plannedNext && (
                                <p className="truncate text-foreground/80">
                                  Next: {act.plannedNext}
                                </p>
                              )}
                            </div>
                          )}

                          {quickPills.length > 0 && (
                            <div className="mt-auto pt-3 flex flex-wrap items-center gap-2">
                              {quickPills.map((label) => {
                                const tapKey = `${act.activityId}:${label}`;
                                return (
                                  <button
                                    key={label}
                                    type="button"
                                    disabled={busyId === tapKey}
                                    onClick={(e) =>
                                      void handleOneTapLog(e, act.activityId, act.name, label)
                                    }
                                    className="august-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium cursor-pointer"
                                  >
                                    {busyId === tapKey ? (
                                      <Loader2 size={11} className="animate-spin" />
                                    ) : (
                                      <Zap size={11} className="opacity-70" />
                                    )}
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 3. Quiet Progress & One Meaningful Rediscovery */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                <section aria-labelledby="devs-heading" className="xl:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2
                      id="devs-heading"
                      className="text-xl font-serif font-medium text-foreground"
                    >
                      Recent progress &amp; updates
                    </h2>
                    <Link
                      href="/history"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      Timeline <ArrowRight size={14} />
                    </Link>
                  </div>
                  {data.developments.items.length ? (
                    <div className="august-card rounded-2xl divide-y divide-border/60">
                      {data.developments.items.slice(0, 5).map((dev, idx) => (
                        <Link
                          key={`${dev.activityId}-${idx}`}
                          href={`/activities/${encodeURIComponent(dev.activityId)}`}
                          className="block px-5 py-4 hover:bg-[var(--surface-subtle)]/60 first:rounded-t-2xl last:rounded-b-2xl transition-colors"
                        >
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-base font-medium text-foreground truncate">
                              {dev.activityName}
                            </span>
                            <span className="text-xs text-muted shrink-0">
                              {new Date(dev.at).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                          </div>
                          <p className="text-[15px] leading-relaxed text-muted mt-1 line-clamp-2">
                            {dev.summary}
                          </p>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="august-card rounded-2xl p-6 text-sm text-muted">
                      Concrete progress, decisions, and sessions appear here as you log updates.
                    </p>
                  )}
                </section>

                <section aria-labelledby="disc-heading" className="xl:col-span-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2
                      id="disc-heading"
                      className="text-xl font-serif font-medium text-foreground flex items-center gap-2"
                    >
                      <Sparkles size={17} className="text-accent" /> Worth revisiting
                    </h2>
                    <Link
                      href="/discover"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      Discover <ArrowRight size={14} />
                    </Link>
                  </div>
                  {snap.discoveries.length ? (
                    <div className="space-y-3">
                      {snap.discoveries.slice(0, 3).map((d) => (
                        <Link
                          key={d.id}
                          href={`/activities/${encodeURIComponent(d.activityId)}`}
                          className="august-card august-card-interactive block rounded-2xl p-5 space-y-1.5"
                        >
                          <span className="text-base font-semibold text-foreground block truncate">
                            {d.title}
                          </span>
                          <p className="text-sm leading-relaxed text-muted line-clamp-2">
                            {d.summary}
                          </p>
                          <p className="text-xs text-muted/80">{d.why}</p>
                        </Link>
                      ))}
                    </div>
                  ) : data.forgotten.length ? (
                    <div className="space-y-3">
                      {data.forgotten.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className="august-card rounded-2xl p-5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <Link
                              href={`/activities/${encodeURIComponent(item.activityId)}`}
                              className="text-base font-semibold text-foreground hover:text-accent transition-colors block truncate"
                            >
                              {item.name}
                            </Link>
                            <p className="text-sm text-muted line-clamp-2">{item.summary}</p>
                            <p className="text-xs text-muted/80 flex items-center gap-1.5 pt-0.5">
                              <Clock size={12} /> Last touched {item.gapDays}d ago
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDismissForgotten(item.id)}
                            disabled={busyId === item.id}
                            aria-label={`Dismiss ${item.name}`}
                            className="rounded-lg p-1.5 text-muted hover:text-foreground cursor-pointer shrink-0"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="august-card rounded-2xl p-6 text-sm text-muted">
                      Older interests, milestones, and cross-project connections appear here once your history grows.
                    </p>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
