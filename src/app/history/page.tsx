"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ChevronUp, Clock, Loader2, Search } from "lucide-react";

type Entry = {
  id: string;
  activityId: string;
  activityName: string;
  nature: string;
  role: string;
  eventCategory?: string;
  isBackgroundFact?: boolean;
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

type BackgroundNote = {
  noteId: string;
  day: string;
  occurredAt: string;
  subjectCount: number;
  subjectNames: string[];
  activityIds: string[];
  quote: string;
};

type DayGroup = {
  day: string;
  count: number;
  eventCount?: number;
  entries: Entry[];
  backgroundNotes?: BackgroundNote[];
};

const RANGES = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["year", "This year"],
  ["all", "All time"],
] as const;

const ROLES = [
  "",
  "milestone",
  "outcome",
  "decision",
  "issue",
  "resolution",
  "experiment",
  "intention",
  "observation",
  "experience",
] as const;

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
  const [eventCount, setEventCount] = useState(0);
  const [bgNoteCount, setBgNoteCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<string | null>(null);
  const [expandedBgNote, setExpandedBgNote] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ view: "activity_history", limit: "250" });
      const now = new Date();
      if (range === "today") {
        qs.set("from", new Date(now.toISOString().slice(0, 10) + "T00:00:00Z").toISOString());
      } else if (range === "week") {
        qs.set("from", new Date(now.getTime() - 7 * 86400000).toISOString());
      } else if (range === "month") {
        qs.set("from", new Date(now.getTime() - 30 * 86400000).toISOString());
      } else if (range === "year") {
        qs.set("from", new Date(now.getTime() - 365 * 86400000).toISOString());
      }
      if (role) qs.set("role", role);
      if (q.trim()) qs.set("q", q.trim());

      const res = await fetch(`/api/universe?${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load activity history.");
      const json = await res.json();
      setDays(json.days || []);
      setEventCount(typeof json.eventCount === "number" ? json.eventCount : json.totalCount || 0);
      setBgNoteCount(typeof json.backgroundNoteCount === "number" ? json.backgroundNoteCount : 0);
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
    <div className="mx-auto w-full max-w-[1320px] px-6 py-7 md:px-10 md:py-9 space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl md:text-4xl font-serif font-medium text-foreground flex items-center gap-3 tracking-tight">
          <Clock size={24} className="text-accent" /> Activity Timeline
        </h1>
        <p className="text-sm md:text-base text-muted">
          Recorded actions, progress, decisions, and outcomes — kept distinct from background journal introductions.
        </p>
      </header>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Time range">
          {RANGES.map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={range === val}
              onClick={() => setRange(val)}
              className={`rounded-xl px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
                range === val
                  ? "bg-accent text-white dark:text-background"
                  : "august-pill"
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
              placeholder="Filter timeline by activity or text…"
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
          <Loader2 size={18} className="animate-spin text-accent" /> Loading timeline…
        </p>
      ) : days.length ? (
        <div className="space-y-8">
          <p className="text-sm text-muted">
            {eventCount} recorded {eventCount === 1 ? "activity event" : "activity events"}
            {bgNoteCount > 0 && (
              <>
                {" · "}
                {bgNoteCount} {bgNoteCount === 1 ? "journal note" : "journal notes"} with background context
              </>
            )}
          </p>

          {days.map((group) => (
            <section key={group.day} className="space-y-3.5">
              <h2 className="text-lg font-serif font-medium text-foreground border-b border-border/70 pb-2 flex items-center justify-between">
                <span>{dayLabel(group.day)}</span>
                <span className="text-xs font-sans font-normal text-muted">
                  {group.entries.length} {group.entries.length === 1 ? "event" : "events"}
                  {(group.backgroundNotes?.length || 0) > 0
                    ? ` · ${group.backgroundNotes!.length} journal ${group.backgroundNotes!.length === 1 ? "entry" : "entries"}`
                    : ""}
                </span>
              </h2>

              {/* Collapsed background/intro journal entries (never inflated into 17 activities!) */}
              {(group.backgroundNotes || []).length > 0 && (
                <div className="space-y-2.5">
                  {group.backgroundNotes!.map((bn) => {
                    const expanded = Boolean(expandedBgNote[bn.noteId]);
                    return (
                      <div
                        key={bn.noteId}
                        className="rounded-2xl border border-border/70 bg-[var(--surface-subtle)]/55 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium text-foreground flex items-center gap-2">
                            <BookOpen size={15} className="text-accent shrink-0" />
                            <span>
                              1 journal entry · {bn.subjectCount} understood{" "}
                              {bn.subjectCount === 1 ? "subject" : "subjects"}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBgNote((prev) => ({
                                ...prev,
                                [bn.noteId]: !prev[bn.noteId],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-accent cursor-pointer"
                          >
                            {expanded ? (
                              <>
                                Hide subjects <ChevronUp size={13} />
                              </>
                            ) : (
                              <>
                                Show subjects <ChevronDown size={13} />
                              </>
                            )}
                          </button>
                        </div>
                        {expanded && (
                          <div className="space-y-2.5 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              {bn.subjectNames.map((name, idx) => (
                                <Link
                                  key={`${bn.noteId}-${name}`}
                                  href={`/activities/${encodeURIComponent(bn.activityIds[idx] || "")}`}
                                  className="august-pill rounded-full px-3 py-1 text-xs font-medium"
                                >
                                  {name}
                                </Link>
                              ))}
                            </div>
                            {bn.quote && (
                              <blockquote className="text-xs text-muted border-l-2 border-accent pl-3">
                                {bn.quote}
                              </blockquote>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {group.entries.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {group.entries.map((e) => (
                    <article key={e.id} className="august-card rounded-2xl p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/activities/${encodeURIComponent(e.activityId)}`}
                          className="text-base font-medium text-foreground hover:text-accent transition-colors"
                        >
                          {e.activityName}
                        </Link>
                        <div className="flex items-center gap-2 text-xs text-muted">
                          {e.progress && (
                            <span className="rounded-full bg-[var(--sage-soft)] px-2.5 py-0.5 text-[var(--sage-ink)] font-medium">
                              {e.eventCategory === "milestone" ? "Milestone" : "Progress"}
                            </span>
                          )}
                          {e.outcome && (
                            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-accent font-medium">
                              Outcome
                            </span>
                          )}
                          {e.eventCategory === "effort" && !e.progress && (
                            <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-amber-700 dark:text-amber-300 font-medium">
                              Effort
                            </span>
                          )}
                          {e.attentionCount && e.attentionCount > 1 && <span>×{e.attentionCount}</span>}
                          <span>
                            {new Date(e.occurredAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>
                      <p className="text-[15px] leading-relaxed text-foreground/90">{e.summary}</p>
                      <button
                        type="button"
                        onClick={() => setOpenSource(openSource === e.id ? null : e.id)}
                        className="text-xs text-muted hover:text-accent cursor-pointer"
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
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="august-card rounded-2xl p-10 text-center text-base text-muted">
          No recorded activity found for this time range.
        </div>
      )}
    </div>
  );
}
