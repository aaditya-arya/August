"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Loader2, Search } from "lucide-react";

type Entry = {
  id: string;
  activityId: string;
  activityName: string;
  nature: string;
  role: string;
  day: string;
  occurredAt: string;
  writtenAt: string;
  summary: string;
  status: string;
  attention: boolean;
  attentionCount: number | null;
  progress: boolean;
  outcome: boolean;
  source: { noteId: string; observationId: string; quote: string; occurredAt: string };
};

type DayGroup = { day: string; count: number; entries: Entry[] };

const RANGES = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["week", "7 days"],
  ["month", "30 days"],
  ["all", "All time"],
] as const;

const ROLES = ["", "milestone", "outcome", "decision", "issue", "resolution", "experiment", "intention", "observation", "experience"] as const;

function dayLabel(day: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (day === today) return "Today";
  if (day === yest) return "Yesterday";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function HistoryPage() {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>("week");
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [days, setDays] = useState<DayGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ view: "activity_history", limit: "200" });
      const now = new Date();
      if (range === "today") qs.set("from", new Date(now.toISOString().slice(0, 10) + "T00:00:00Z").toISOString());
      else if (range === "yesterday") {
        const y = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
        qs.set("from", `${y}T00:00:00Z`);
        qs.set("to", `${y}T23:59:59Z`);
      } else if (range === "week") qs.set("from", new Date(now.getTime() - 7 * 86400000).toISOString());
      else if (range === "month") qs.set("from", new Date(now.getTime() - 30 * 86400000).toISOString());
      if (role) qs.set("role", role);
      if (q.trim()) qs.set("q", q.trim());

      const res = await fetch(`/api/universe?${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load activity history.");
      const json = await res.json();
      setDays(json.days || []);
      setTotal(json.totalCount || 0);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "History unavailable.");
    } finally {
      setLoading(false);
    }
  }, [range, role, q]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">Global timeline</p>
        <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground flex items-center gap-3 tracking-tight">
          <Clock size={26} className="text-accent" /> Activity History
        </h1>
        <p className="text-base text-muted">
          Everything recorded across your days — quick logs, progress, decisions, issues, outcomes, and observations.
        </p>
      </header>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
          {RANGES.map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={range === val}
              onClick={() => setRange(val)}
              className={`rounded-xl px-4 py-2 text-sm font-medium cursor-pointer ${
                range === val
                  ? "bg-accent text-white"
                  : "border border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <label className="flex-1 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-4 py-2.5">
            <Search size={16} className="text-muted shrink-0" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter history by activity or text…"
              className="w-full bg-transparent text-base text-foreground outline-none"
            />
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Filter by event type"
            className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground outline-none"
          >
            <option value="">All event types</option>
            {ROLES.filter(Boolean).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">{error}</p>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-8">
          <Loader2 size={18} className="animate-spin" /> Loading timeline…
        </p>
      ) : days.length ? (
        <div className="space-y-8">
          <p className="text-sm text-muted">{total} recorded {total === 1 ? "entry" : "entries"}</p>
          {days.map((group) => (
            <section key={group.day} className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground border-b border-border pb-2 flex items-center justify-between">
                <span>{dayLabel(group.day)}</span>
                <span className="text-sm font-sans font-normal text-muted">{group.count}</span>
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {group.entries.map((e) => (
                  <article key={e.id} className="rounded-2xl border border-border bg-surface p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/activities/${encodeURIComponent(e.activityId)}`}
                        className="text-base font-medium text-foreground hover:text-accent transition-colors"
                      >
                        {e.activityName}
                      </Link>
                      <div className="flex items-center gap-2 text-xs text-muted">
                        <span className="rounded-lg bg-border/40 px-2 py-0.5 uppercase text-[11px]">{e.role}</span>
                        {e.progress && <span className="text-emerald-600 dark:text-emerald-400 font-medium">progress</span>}
                        {e.outcome && <span className="text-accent font-medium">outcome</span>}
                        {e.attentionCount && e.attentionCount > 1 && <span>×{e.attentionCount} reported</span>}
                        <span>{new Date(e.occurredAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                    </div>
                    <p className="text-[15px] leading-relaxed text-foreground/90">{e.summary}</p>
                    <button
                      type="button"
                      onClick={() => setOpenSource(openSource === e.id ? null : e.id)}
                      className="text-sm text-accent hover:underline cursor-pointer"
                    >
                      {openSource === e.id ? "Hide source" : "Show source"}
                    </button>
                    {openSource === e.id && (
                      <blockquote className="text-sm text-muted border-l-2 border-accent pl-3 pt-1">
                        {e.source.quote}
                      </blockquote>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center text-base text-muted">
          No recorded activity found for this filter.
        </div>
      )}
    </div>
  );
}
