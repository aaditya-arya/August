"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Clock,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import type { PersonalDiscovery } from "@august/shared";
import { runUniverseAction } from "@/lib/use-activity-hub";

const KIND_LABELS: Record<PersonalDiscovery["kind"], string> = {
  older_interest: "Earlier curiosity",
  evolution: "How it evolved",
  forgotten_milestone: "Past milestone",
  connection: "Cross-note thread",
};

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
    <div className="mx-auto w-full max-w-[1320px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="space-y-2">
        <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground flex items-center gap-3 tracking-tight">
          <Sparkles size={26} className="text-accent" /> Discover
        </h1>
        <p className="text-base text-muted">
          Forgotten interests, real shifts over time, and unexpected threads from your own history.
        </p>
      </header>

      {error ? (
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">{error}</p>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-8">
          <Loader2 size={18} className="animate-spin text-accent" /> Looking back through your notes…
        </p>
      ) : items.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {items.map((d) => (
            <article
              key={d.id}
              className="august-card rounded-2xl p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-accent font-medium">
                    {KIND_LABELS[d.kind] || d.kind}
                  </span>
                  <span>{new Date(d.at).toLocaleDateString()}</span>
                </div>
                <div className="space-y-1.5">
                  <Link
                    href={`/activities/${encodeURIComponent(d.activityId)}`}
                    className="text-xl font-serif font-medium text-foreground hover:text-accent transition-colors block"
                  >
                    {d.title}
                  </Link>
                  <p className="text-[15px] leading-relaxed text-foreground/90">{d.summary}</p>
                  <p className="text-sm text-muted">{d.why}</p>
                </div>

                {openSource === d.id && (
                  <div className="rounded-xl bg-[var(--surface-subtle)] p-4 space-y-2">
                    {d.sources.map((s) => (
                      <blockquote
                        key={s.observationId}
                        className="text-sm text-foreground/90 border-l-2 border-accent pl-3"
                      >
                        <p>{s.quote}</p>
                        <footer className="text-xs text-muted mt-1">
                          {new Date(s.occurredAt).toLocaleDateString()}
                        </footer>
                      </blockquote>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60">
                <div className="flex items-center gap-3 text-sm">
                  <Link
                    href={`/activities/${encodeURIComponent(d.activityId)}`}
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    Revisit <ArrowRight size={14} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setOpenSource(openSource === d.id ? null : d.id)}
                    className="text-muted hover:text-foreground cursor-pointer"
                  >
                    {openSource === d.id ? "Hide source" : "Source"}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => feedback(d.id, "save")}
                    title="Save"
                    aria-label={`Save ${d.title}`}
                    className="rounded-lg p-2 text-muted hover:text-accent hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Bookmark size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() =>
                      feedback(d.id, `remind:${new Date(Date.now() + 7 * 86400000).toISOString()}`)
                    }
                    title="Remind me in a week"
                    aria-label={`Remind later for ${d.title}`}
                    className="rounded-lg p-2 text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Clock size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => feedback(d.id, "not_relevant")}
                    title="Not relevant"
                    aria-label={`Dismiss ${d.title}`}
                    className="rounded-lg p-2 text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="august-card rounded-2xl p-10 text-center text-base text-muted">
          Nothing to resurface yet — August never invents filler. As your notes span more days, meaningful evolution, milestones, and older curiosities will appear here.
        </div>
      )}
    </div>
  );
}
