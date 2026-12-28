"use client";

import { useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Compass,
  CalendarDays,
  TrendingUp,
} from "lucide-react";
import type { ActivityProgressProfile } from "@august/shared";

type PeriodKey = "today" | "week" | "month";

const PERIOD_LABELS: Array<{ key: PeriodKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "7 days" },
  { key: "month", label: "30 days" },
];

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatPracticeDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

export function ActivityProgressCard({
  profile,
  activityName,
}: {
  profile: ActivityProgressProfile;
  activityName: string;
}) {
  const [period, setPeriod] = useState<PeriodKey>("week");

  const bucket = profile.periods[period];
  const hasJourney = profile.journeyNodes.length > 0;
  const hasActions = profile.actionBreakdown.length > 0;
  const practiceSessions = profile.practiceSessions ?? 0;
  const totalPracticeMinutes = profile.totalPracticeMinutes ?? 0;
  const hasPracticeDays = profile.practiceDays.length > 0 || practiceSessions > 0;
  const hasAnySignal =
    hasJourney ||
    hasActions ||
    hasPracticeDays ||
    profile.totals.milestones > 0 ||
    profile.totals.progressEvents > 0 ||
    profile.totals.outcomes > 0 ||
    profile.totals.decisions > 0 ||
    profile.totals.effortSessions > 0;

  if (!hasAnySignal) return null;

  const heading =
    profile.visualStyle === "capability_journey"
      ? "Confirmed capabilities"
      : profile.visualStyle === "funnel_activity"
        ? "Activity & outcomes"
        : profile.visualStyle === "learning_log"
          ? "Practice & progress"
          : "Progress over time";

  const allMetrics: Array<{ label: string; value: number; tone: "sage" | "accent" | "neutral" }> = [
    ...(practiceSessions > 0
      ? [{ label: practiceSessions === 1 ? "Session" : "Sessions", value: practiceSessions, tone: "sage" as const }]
      : []),
    ...(totalPracticeMinutes > 0
      ? [{ label: "Minutes", value: totalPracticeMinutes, tone: "sage" as const }]
      : []),
    { label: bucket.milestones === 1 ? "Milestone" : "Milestones", value: bucket.milestones, tone: "sage" },
    { label: "Progress", value: bucket.progress, tone: "sage" },
    { label: bucket.outcomes === 1 ? "Outcome" : "Outcomes", value: bucket.outcomes, tone: "accent" },
    { label: bucket.decisions === 1 ? "Decision" : "Decisions", value: bucket.decisions, tone: "neutral" },
    { label: bucket.effort === 1 ? "Effort session" : "Effort sessions", value: bucket.effort, tone: "neutral" },
  ];
  const metricPills = allMetrics.filter((m) => m.value > 0);

  return (
    <section
      aria-label={`Progress for ${activityName}`}
      className="august-card rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-serif font-medium text-foreground flex items-center gap-2">
          <TrendingUp size={17} className="text-[var(--sage-ink)]" />
          {heading}
        </h2>

        <div
          className="inline-flex rounded-xl bg-[var(--surface-subtle)] p-0.5 text-xs"
          role="tablist"
          aria-label="Progress time range"
        >
          {PERIOD_LABELS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                period === p.key
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Summary (real recorded counts — never fake percentages or streaks) */}
      {metricPills.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {metricPills.map((m) => (
            <div
              key={m.label}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium inline-flex items-baseline gap-1.5 ${
                m.tone === "sage"
                  ? "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
                  : m.tone === "accent"
                    ? "bg-[var(--accent-soft)] text-accent"
                    : "bg-[var(--surface-subtle)] text-foreground/85"
              }`}
            >
              <span className="text-sm font-semibold tabular-nums">{m.value}</span>
              <span>{m.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">
          No recorded updates in this window — missing days are never penalized.
        </p>
      )}

      {/* Capability / Milestone Journey (Software, Personal Projects, Learning milestones) */}
      {hasJourney && (
        <div className="space-y-2.5 pt-2 border-t border-border/60">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Recorded journey
          </p>
          <ol className="space-y-2.5">
            {profile.journeyNodes.map((node) => (
              <li key={node.id} className="flex items-start gap-2.5 text-sm">
                {node.state === "confirmed" ? (
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-[var(--sage-ink)]"
                    aria-label="Confirmed"
                  />
                ) : node.state === "investigating" ? (
                  <CircleDot
                    size={16}
                    className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-label="Under investigation"
                  />
                ) : (
                  <Compass
                    size={16}
                    className="mt-0.5 shrink-0 text-accent"
                    aria-label="Decision"
                  />
                )}
                <div className="min-w-0 flex-1 flex flex-wrap items-baseline justify-between gap-x-2">
                  <span
                    className={`leading-snug ${
                      node.state === "investigating"
                        ? "text-foreground/85"
                        : "text-foreground font-medium"
                    }`}
                  >
                    {node.label}
                  </span>
                  <span className="text-xs text-muted shrink-0">
                    {formatShortDate(node.at)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Action / Funnel Breakdown (Career applications, Markets checks, repeated logs) */}
      {hasActions && (
        <div className="space-y-2 pt-2 border-t border-border/60">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Action comparison
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted border-b border-border/50">
                  <th className="py-1.5 pr-3 font-medium">Action</th>
                  <th className="py-1.5 px-2 font-medium text-right">Today</th>
                  <th className="py-1.5 px-2 font-medium text-right">7d</th>
                  <th className="py-1.5 px-2 font-medium text-right">30d</th>
                  <th className="py-1.5 pl-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {profile.actionBreakdown.map((row) => (
                  <tr key={row.label}>
                    <td className="py-1.5 pr-3 font-medium text-foreground">{row.label}</td>
                    <td className="py-1.5 px-2 text-right tabular-nums text-foreground/90">
                      {row.today}
                    </td>
                    <td className="py-1.5 px-2 text-right tabular-nums text-muted">
                      {row.week}
                    </td>
                    <td className="py-1.5 px-2 text-right tabular-nums text-muted">
                      {row.month}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums font-medium text-foreground">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Calm Practice History (Learning activities — actual days without streaks) */}
      {hasPracticeDays && (
        <div className="space-y-2 pt-2 border-t border-border/60">
          <p className="text-xs font-medium uppercase tracking-wider text-muted flex items-center gap-1.5">
            <CalendarDays size={13} /> Recorded practice sessions ({profile.practiceSessions}) on {profile.practiceDays.length} days
          </p>
          <div className="flex flex-wrap gap-1.5">
            {profile.practiceDays.slice(-14).map((day) => (
              <span
                key={day}
                className="rounded-full bg-[var(--sage-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--sage-ink)]"
              >
                {formatPracticeDay(day)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
