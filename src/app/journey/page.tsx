"use client";
/* eslint-disable @next/next/no-img-element */

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Award, CheckCircle2, ChevronLeft, ChevronRight, Clock, Loader2, Sparkles, TrendingUp } from "lucide-react";
import type { PersonalMilestone } from "@august/shared";
import { WorkJourney, useBoard } from "@/components/WorkBoard";
import HistoryPage from "@/app/history/page";
import SundayReviewPage from "@/app/digest/page";
import { useActivities, useReopenOverview } from "@/lib/use-activity-hub";
import { useTasks } from "@/lib/use-tasks";
import { localDateKeyForTz, projectDayOutcomes } from "@/lib/activity-projection";
import { addDaysToDateKey } from "@/lib/reminders";

type JourneyTab = "timeline" | "progress" | "review";
type JourneyRange = "today" | "week" | "month" | "year" | "all";

const JOURNEY_RANGES: Array<{ key: JourneyRange; label: string; days: number }> = [
  { key: "today", label: "Today", days: 1 },
  { key: "week", label: "This week", days: 7 },
  { key: "month", label: "This month", days: 30 },
  { key: "year", label: "This year", days: 365 },
  { key: "all", label: "All time", days: 3650 },
];

function ProgressMilestonesTab() {
  const [range, setRange] = useState<JourneyRange>("month");
  const rangeDef = JOURNEY_RANGES.find((r) => r.key === range) || JOURNEY_RANGES[2];
  const { data: overview, loading: loadingOverview } = useReopenOverview(rangeDef.days);
  const { activities } = useActivities(true);
  const { tasks } = useTasks();
  const { board } = useBoard();
  const [milestones, setMilestones] = useState<PersonalMilestone[]>([]);
  const [loadingMilestones, setLoadingMilestones] = useState(true);
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);
  const [today] = useState(() => new Date());
  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);
  const [dayOffset, setDayOffset] = useState(0);
  const todayKey = useMemo(() => localDateKeyForTz(today, timezone), [today, timezone]);
  const selectedDayKey = useMemo(() => addDaysToDateKey(todayKey, dayOffset), [todayKey, dayOffset]);
  const isSelectedToday = selectedDayKey === todayKey;

  const todayOutcomes = useMemo(
    () =>
      projectDayOutcomes({
        activities,
        tasks,
        workItems: board.items,
        flows: board.flows,
        dateKey: selectedDayKey,
        now: today,
        timezone,
      }),
    [activities, tasks, board.items, board.flows, selectedDayKey, today, timezone],
  );

  useEffect(() => {
    let active = true;
    fetch("/api/universe?view=milestones", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { milestones: [] }))
      .then((json) => {
        if (active && Array.isArray(json?.milestones)) {
          setMilestones(json.milestones);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMilestones(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [nowMs] = useState(() => Date.now());
  const cutoffMs = useMemo(
    () => (range === "all" ? 0 : nowMs - rangeDef.days * 86400000),
    [nowMs, range, rangeDef.days],
  );

  const filteredMilestones = useMemo(
    () =>
      milestones.filter((m) => {
        if (range === "all") return true;
        const ms = Date.parse(m.at);
        return Number.isFinite(ms) ? ms >= cutoffMs : true;
      }),
    [milestones, range, cutoffMs],
  );

  const comparisons = (overview?.snapshot?.progressHighlights || []).filter((h) =>
    Boolean(h.comparison),
  );
  const decisionsAndPractices = useMemo(
    () =>
      (overview?.developments?.items || [])
        .filter((d) => d.kind === "decision" || d.kind === "progress")
        .slice(0, 8),
    [overview?.developments?.items],
  );
  const forgotten = (overview?.forgotten || []).slice(0, 4);
  const loading = loadingOverview && loadingMilestones;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 md:px-10 md:py-9 space-y-8">
      <header className="space-y-3">
        <div className="relative h-28 sm:h-36 w-full overflow-hidden rounded-[24px] shadow-[var(--paper-shadow)]">
          <img
            src={isSelectedToday ? "/art/evening.webp" : "/art/day.webp"}
            alt={`Valley panorama for ${selectedDayKey}`}
            width={1536}
            height={338}
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-[72%_52%]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1c1127]/72 via-[#1c1127]/35 to-transparent" />
          <div className="relative z-10 h-full flex flex-col justify-end p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/85">
              {isSelectedToday ? `Today · ${selectedDayKey}` : selectedDayKey}
            </p>
            <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-white tracking-tight">
              Progress &amp; Milestones
            </h1>
          </div>
        </div>
        <p className="text-sm md:text-base text-muted">
          Confirmed decisions, verified outcomes, and memories across your days.
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Progress time range">
          {JOURNEY_RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
                range === r.key
                  ? "bg-accent text-white dark:text-background"
                  : "august-pill"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted py-6" role="status">
          <Loader2 size={16} className="animate-spin text-accent" /> Loading progress…
        </p>
      ) : (
        <>
          {/* Day-by-day navigation clearly marking Today */}
          <section className="space-y-3" aria-label="Navigate days">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
                <Sparkles size={17} className="text-accent" />
                {isSelectedToday ? "Today" : selectedDayKey}
                {isSelectedToday && (
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                    Current day
                  </span>
                )}
              </h2>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() => setDayOffset((d) => d - 1)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:border-accent/45 cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                {!isSelectedToday && (
                  <button
                    type="button"
                    onClick={() => setDayOffset(0)}
                    className="min-h-[38px] rounded-xl bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-accent cursor-pointer"
                  >
                    Back to Today
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Next day"
                  disabled={dayOffset >= 0}
                  onClick={() => setDayOffset((d) => Math.min(0, d + 1))}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:border-accent/45 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {todayOutcomes.length > 0 ? (
              <div className="august-card rounded-2xl divide-y divide-border/60">
                {todayOutcomes.map((o) => (
                  <article key={o.id} className="p-4 sm:p-5 flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={15} className="text-[var(--sage-ink)] shrink-0" />
                        <Link
                          href={o.href}
                          className="text-[15px] font-medium text-foreground hover:text-accent truncate"
                        >
                          {o.title}
                        </Link>
                      </div>
                      <p className="text-xs text-muted pl-6">{o.detail}</p>
                    </div>
                    <span className="text-xs text-muted shrink-0">{o.timeLabel || selectedDayKey}</span>
                  </article>
                ))}
              </div>
            ) : (
              <p className="august-card rounded-2xl p-4 text-sm text-muted">
                No confirmed stars on {isSelectedToday ? "today" : selectedDayKey}. Quiet days and saved memories remain preserved in your timeline.
              </p>
            )}
          </section>

          {comparisons.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
                <TrendingUp size={17} className="text-[var(--sage-ink)]" /> How things moved forward
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {comparisons.map((item) => (
                  <Link
                    key={item.id}
                    href={`/activities/${encodeURIComponent(item.activityId)}`}
                    className="august-card august-card-interactive rounded-2xl p-5 space-y-2.5"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sage-ink)]">
                      {item.activityName}
                    </span>
                    {item.comparison && (
                      <div className="space-y-1.5 text-sm">
                        <p className="text-muted">
                          <span className="font-medium text-foreground/75">
                            {item.comparison.earlierLabel}:
                          </span>{" "}
                          {item.comparison.earlierText}
                        </p>
                        <p className="text-foreground font-medium">
                          <span className="text-[var(--sage-ink)]">
                            {item.comparison.nowLabel}:
                          </span>{" "}
                          {item.comparison.nowText}
                        </p>
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
              <Award size={17} className="text-accent" /> Confirmed milestones &amp; outcomes
            </h2>
            {filteredMilestones.length === 0 ? (
              <div className="august-card rounded-2xl p-6 text-sm text-muted">
                No confirmed milestones or outcomes in this time range. August only lists real breakthroughs supported by your notes or one-tap logs.
              </div>
            ) : (
              <div className="august-card rounded-2xl divide-y divide-border/60">
                {filteredMilestones.map((m) => (
                  <article key={m.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/activities/${encodeURIComponent(m.activityId)}`}
                          className="font-semibold text-foreground hover:text-accent"
                        >
                          {m.activityName}
                        </Link>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-medium capitalize ${
                            m.type === "outcome"
                              ? "bg-[var(--accent-soft)] text-accent"
                              : "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
                          }`}
                        >
                          {m.type}
                        </span>
                      </div>
                      <span className="text-muted">
                        {new Date(m.at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="text-[15px] text-foreground flex items-start gap-2">
                      <CheckCircle2
                        size={16}
                        className="mt-0.5 shrink-0 text-[var(--sage-ink)]"
                      />
                      <span>{m.summary}</span>
                    </p>
                    {m.source?.quote && m.source.quote.trim() !== m.summary.trim() && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={() => setOpenQuoteId(openQuoteId === m.id ? null : m.id)}
                          className="text-xs text-muted hover:text-accent cursor-pointer"
                        >
                          {openQuoteId === m.id ? "Hide source" : "Show source"}
                        </button>
                        {openQuoteId === m.id && (
                          <blockquote className="mt-1.5 text-xs text-muted border-l-2 border-accent pl-2.5">
                            {m.source.quote}
                          </blockquote>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {decisionsAndPractices.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
                <TrendingUp size={17} className="text-accent" /> Decisions, practices &amp; steps forward
              </h2>
              <div className="august-card rounded-2xl divide-y divide-border/60">
                {decisionsAndPractices.map((d) => (
                  <article key={`${d.activityId}:${d.source.observationId}`} className="p-4 sm:p-5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/activities/${encodeURIComponent(d.activityId)}`}
                          className="font-semibold text-foreground hover:text-accent"
                        >
                          {d.activityName}
                        </Link>
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 font-medium capitalize text-muted">
                          {d.kind === "decision" ? "Decision" : "Progress"}
                        </span>
                      </div>
                      <span className="text-muted">
                        {new Date(d.at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="text-[15px] text-foreground/90">{d.summary}</p>
                  </article>
                ))}
              </div>
            </section>
          )}

          {forgotten.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
                <Clock size={17} className="text-muted" /> Intentions without recorded follow-up
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {forgotten.map((f) => (
                  <Link
                    key={f.id}
                    href={`/activities/${encodeURIComponent(f.activityId)}`}
                    className="august-card august-card-interactive rounded-2xl p-5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{f.name}</span>
                      <span className="text-xs text-muted">{f.gapDays}d ago</span>
                    </div>
                    <p className="text-sm text-muted line-clamp-2">{f.summary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function JourneyContent() {
  const params = useSearchParams();
  const paramTab = params.get("tab");
  const initial: JourneyTab =
    paramTab === "review" ? "review" : paramTab === "progress" ? "progress" : "timeline";
  const [tab, setTab] = useState<JourneyTab>(initial);

  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-7 md:px-10 md:pt-8">
        <div
          className="inline-flex rounded-2xl bg-[var(--surface-subtle)] p-1"
          role="tablist"
          aria-label="Journey views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "timeline"}
            onClick={() => setTab("timeline")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "timeline"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Activity Timeline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "progress"}
            onClick={() => setTab("progress")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "progress"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Progress &amp; Milestones
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "review"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Sunday Review
          </button>
        </div>
      </div>

      {tab !== "review" && <div className="mx-auto max-w-[1320px] px-6 md:px-10"><WorkJourney/></div>}
      {tab === "timeline" ? (
        <HistoryPage />
      ) : tab === "progress" ? (
        <ProgressMilestonesTab />
      ) : (
        <SundayReviewPage />
      )}
    </div>
  );
}

export default function JourneyPage() {
  return (
    <Suspense fallback={null}>
      <JourneyContent />
    </Suspense>
  );
}
