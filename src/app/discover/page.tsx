"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Clock,
  Compass,
  Loader2,
  Sparkles,
  ThumbsUp,
  X,
} from "lucide-react";
import type { PersonalDiscovery } from "@august/shared";
import { runUniverseAction } from "@/lib/use-activity-hub";

export default function DiscoverPage() {
  const [items, setItems] = useState<PersonalDiscovery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/universe?view=discoveries", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load discoveries.");
      const json = await res.json();
      setItems(json.items || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Discover unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/universe?view=discoveries", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load discoveries.");
        return res.json();
      })
      .then((json) => {
        if (active) {
          setItems(json.items || []);
          setError(null);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Discover unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const onUpdate = () => void load();
    window.addEventListener("universe-updated", onUpdate);
    return () => {
      active = false;
      window.removeEventListener("universe-updated", onUpdate);
    };
  }, [load]);

  async function feedback(id: string, value: string) {
    setBusyId(id);
    try {
      await runUniverseAction("discovery_feedback", id, value);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8 md:py-10 space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.16em] text-muted">From your own history</p>
        <h1 className="text-3xl font-serif font-medium text-foreground flex items-center gap-2">
          <Sparkles size={22} className="text-accent" /> Discover
        </h1>
        <p className="text-sm text-muted">
          Connections, older interests, evolution, and milestones grounded strictly in your saved memories.
        </p>
      </header>

      {error ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : loading ? (
        <p className="flex items-center gap-2 text-sm text-muted py-6">
          <Loader2 size={16} className="animate-spin" /> Loading discoveries…
        </p>
      ) : items.length ? (
        <div className="space-y-3">
          {items.map((d) => (
            <article key={d.id} className="rounded-2xl border border-border bg-surface p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wide rounded-md bg-accent/10 px-2 py-0.5 text-accent">
                  {d.kind.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-muted">{new Date(d.at).toLocaleDateString()}</span>
              </div>
              <div className="space-y-1">
                <Link
                  href={`/activities/${encodeURIComponent(d.activityId)}`}
                  className="text-lg font-serif font-medium text-foreground hover:text-accent transition-colors block"
                >
                  {d.title}
                </Link>
                <p className="text-sm text-foreground/90">{d.summary}</p>
                <p className="text-xs text-muted">{d.why}</p>
              </div>

              {openSource === d.id && (
                <div className="rounded-xl border border-border bg-background p-3 space-y-2">
                  {d.sources.map((s) => (
                    <blockquote key={s.observationId} className="text-xs text-foreground/90 border-l-2 border-accent pl-3">
                      <p>{s.quote}</p>
                      <footer className="text-[10px] text-muted mt-1">{new Date(s.occurredAt).toLocaleString()}</footer>
                    </blockquote>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setOpenSource(openSource === d.id ? null : d.id)}
                  className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:border-accent cursor-pointer"
                >
                  {openSource === d.id ? "Hide source" : "Show source"}
                </button>
                <Link
                  href={`/search?q=${encodeURIComponent(d.title.split(" connects")[0])}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground"
                >
                  <Compass size={12} /> Explore related
                </Link>
                <Link
                  href={`/activities/${encodeURIComponent(d.activityId)}`}
                  className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground"
                >
                  Revisit
                </Link>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => feedback(d.id, "save")}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <Bookmark size={12} /> Save
                </button>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => feedback(d.id, "more_like_this")}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <ThumbsUp size={12} /> More like this
                </button>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() =>
                    feedback(d.id, `remind:${new Date(Date.now() + 7 * 86400000).toISOString()}`)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <Clock size={12} /> Remind later
                </button>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => feedback(d.id, "not_relevant")}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <X size={12} /> Not relevant
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
          No discoveries yet — August never fabricates filler. Write a few entries across days and your evolving connections, milestones, and older interests will appear here.
        </div>
      )}
    </div>
  );
}
