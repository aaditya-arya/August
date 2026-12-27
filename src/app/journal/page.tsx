"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Loader2, Search } from "lucide-react";
import { format } from "date-fns";
import { WritingComposer } from "@/components/WritingComposer";
import { LedgerEntry } from "@/components/LedgerEntry";
import { useJournalDraft } from "@/components/CloudDraftProvider";
import { WorkspaceIcon } from "@/components/WorkspaceIcon";
import { useActivities } from "@/lib/use-activity-hub";
import { getClassification, groupByCategory, type LedgerItem } from "@/lib/ledger";

const periods = [
  ["7", "7 days"],
  ["30", "30 days"],
  ["all", "All time"],
] as const;
type Period = (typeof periods)[number][0];

const GENTLE_PROMPTS = [
  { label: "What moved forward?", starter: "Today what moved forward: " },
  { label: "Something I decided", starter: "I decided to " },
  { label: "What's stuck", starter: "Still figuring out " },
  { label: "Random thought", starter: "Been thinking about " },
];

export default function JournalPage() {
  const [period, setPeriod] = useState<Period>("7");
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<LedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [today] = useState(() => new Date());

  const cloudDraft = useJournalDraft();
  const { activities } = useActivities(false);

  const quickWorkspaces = useMemo(
    () =>
      activities
        .filter(
          (a) =>
            a.eligibility.eligible &&
            !a.hiddenFromHome &&
            a.lifecycle !== "archived" &&
            a.lifecycle !== "concluded",
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.relevanceScore - a.relevanceScore)
        .slice(0, 5),
    [activities],
  );

  useEffect(() => {
    let controller: AbortController | null = null;
    const loadItems = (silent: boolean) => {
      controller?.abort();
      const next = new AbortController();
      controller = next;
      fetch(`/api/items?days=${period}`, { signal: next.signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Journal request failed");
          const data = await response.json();
          if (!next.signal.aborted) {
            setItems(data.items || []);
            setError(false);
          }
        })
        .catch(() => {
          if (!next.signal.aborted && !silent) setError(true);
        })
        .finally(() => {
          if (!next.signal.aborted) setLoading(false);
        });
    };
    loadItems(false);
    const refresh = () => {
      if (document.visibilityState === "visible") loadItems(true);
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [period, revision]);

  useEffect(() => {
    const filed = () => setRevision((value) => value + 1);
    window.addEventListener("august-ledger-changed", filed);
    return () => window.removeEventListener("august-ledger-changed", filed);
  }, []);

  const categories = useMemo(() => groupByCategory(items), [items]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (category && getClassification(item).category !== category) return false;
      if (!q) return true;
      return (
        item.content.toLowerCase().includes(q) ||
        (item.memory?.title || "").toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, category, query]);

  const draftIsEmpty = !cloudDraft.view.content.trim();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8 md:px-10 md:py-11 space-y-7">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
        </p>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-3xl md:text-[40px] leading-tight font-serif font-medium text-foreground tracking-tight">
            Journal
          </h1>
          <p className="text-sm text-muted">
            Write freely — August connects updates to your workspaces automatically.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Calm Writing Canvas + Optional Gentle Prompts */}
        <div className="lg:col-span-7 space-y-4">
          {draftIsEmpty && cloudDraft.view.ready && (
            <div className="flex flex-wrap items-center gap-2">
              {GENTLE_PROMPTS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => cloudDraft.edit(p.starter)}
                  className="rounded-full border border-border/80 bg-surface px-3.5 py-1.5 text-xs font-medium text-muted hover:text-accent hover:border-accent/40 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <WritingComposer />

          {quickWorkspaces.length > 0 && (
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted mr-1">Or jump straight to a workspace:</span>
              {quickWorkspaces.map((ws) => (
                <Link
                  key={ws.id}
                  href={`/activities/${encodeURIComponent(ws.id)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-foreground/85 hover:text-accent transition-colors"
                >
                  <WorkspaceIcon activity={ws} icon={ws.icon} size={13} className="text-muted" />
                  <span>{ws.name}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right: Accessible Recent Memories */}
        <section
          aria-labelledby="saved-moments"
          className="lg:col-span-5 space-y-4 lg:border-l lg:border-border/60 lg:pl-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="saved-moments"
              className="text-xl font-serif font-medium text-foreground tracking-tight"
            >
              Recent memories
            </h2>
            <div
              className="inline-flex rounded-xl bg-[var(--surface-subtle)] p-0.5 text-xs"
              role="group"
              aria-label="Filter moments by time"
            >
              {periods.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => {
                    if (period !== value) {
                      setPeriod(value);
                      setCategory(null);
                      setLoading(true);
                      setError(false);
                    }
                  }}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    period === value
                      ? "bg-surface text-foreground shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter saved memories…"
                className="w-full rounded-xl border border-border bg-surface pl-8.5 pr-3 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
            </div>
            {categories.length > 1 && (
              <select
                value={category ?? ""}
                aria-label="Filter by category"
                onChange={(event) => setCategory(event.target.value || null)}
                className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground outline-none"
              >
                <option value="">All ({items.length})</option>
                {categories.map((group) => (
                  <option key={group.category} value={group.category}>
                    {group.label} ({group.items.length})
                  </option>
                ))}
              </select>
            )}
          </div>

          {error ? (
            <div className="rounded-2xl border border-border p-5 text-sm text-muted space-y-2" role="alert">
              <p>Your saved moments couldn’t load.</p>
              <button
                type="button"
                onClick={() => {
                  setError(false);
                  setLoading(true);
                  setRevision((value) => value + 1);
                }}
                className="text-accent hover:underline cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : loading ? (
            <p className="flex items-center gap-2 text-sm text-muted py-6" role="status">
              <Loader2 size={16} className="animate-spin text-accent" /> Loading memories…
            </p>
          ) : visible.length ? (
            <div className="space-y-3.5 max-h-[68vh] overflow-y-auto pr-1">
              {visible.map((item) => (
                <LedgerEntry key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted space-y-2">
              <BookOpen size={20} className="mx-auto text-muted/70" aria-hidden="true" />
              <p>No saved memories in this view yet.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
