"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowLeft, BookOpen, EyeOff, Quote, Sparkles } from "lucide-react";
import type { ActivityRecord } from "@august/shared";
import { notifyUniverseUpdated, runUniverseAction } from "@/lib/use-activity-hub";
import { formatWorkspaceDisplayTitle } from "@/lib/workspace-identity";

/**
 * Calm reading view for memory-only records (illness, temporary circumstances,
 * family memories, one-off purchases, rejections, or revoked intentions).
 * Zero productivity pressure, zero project controls, zero daily check-ins.
 */
export function MemoryOnlyWorkspace({
  activity,
  onRefresh,
}: {
  activity: ActivityRecord;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const displayTitle = formatWorkspaceDisplayTitle(activity.name);
  const entries = (activity.history || []).filter((h) => !h.quickActionId && !h.quickActionLabel);
  const earliest = entries[0] || activity.history[0] || null;
  const isTempCircumstance = entries.some(
    (h) =>
      (h.semanticContract as { continuity?: string } | null | undefined)?.continuity ===
      "temporary_circumstance",
  );

  async function runCorrection(action: "promote" | "hide_from_home" | "exclude_discovery", value: string, msg: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await runUniverseAction(action, activity.id, value);
      notifyUniverseUpdated();
      setNotice(msg);
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save that update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-testid="memory-only-workspace"
      className="mx-auto w-full max-w-[740px] px-5 py-7 md:px-10 md:py-10 space-y-7"
    >
      <div className="flex items-center justify-between gap-4 text-xs text-muted">
        <Link href="/memories" className="inline-flex items-center gap-1 hover:text-accent transition-colors">
          <ArrowLeft size={13} /> Memories
        </Link>
        <Link href="/universe" className="hover:text-accent transition-colors">
          Universe →
        </Link>
      </div>

      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <BookOpen size={12} />
          {isTempCircumstance ? "Personal circumstance · Memory" : "Saved memory"}
        </p>
        <h1 className="text-3xl md:text-[38px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
          {displayTitle}
        </h1>
        {earliest && (
          <p className="text-xs text-muted">
            Recorded {format(new Date(earliest.occurredAt), "d MMMM yyyy")}
          </p>
        )}
      </header>

      {/* Primary verbatim note & summary */}
      <section className="rounded-3xl border border-border/80 bg-surface p-6 space-y-4 shadow-[var(--paper-shadow)]">
        {activity.readableSummary && (
          <p className="text-base text-foreground leading-relaxed">{activity.readableSummary}</p>
        )}

        {earliest?.source.quote && (
          <blockquote className="rounded-2xl bg-[var(--surface-subtle)]/75 border-l-2 border-accent/60 px-4 py-3 text-sm text-foreground/85 italic space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] not-italic font-medium text-muted">
              <Quote size={11} /> Original note
            </span>
            <p>“{earliest.source.quote}”</p>
          </blockquote>
        )}

        {activity.relatedEntities.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs text-muted mr-1">Related:</span>
            {activity.relatedEntities.slice(0, 6).map((rel) => (
              <span
                key={rel}
                className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs text-foreground/85"
              >
                {rel}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Additional timeline notes if multiple exist */}
      {entries.length > 1 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Timeline
          </h2>
          <div className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-surface">
            {entries
              .slice()
              .reverse()
              .map((entry) => (
                <div key={entry.observationId} className="px-4 py-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-foreground">
                      {entry.summary || entry.intent || "Note"}
                    </p>
                    <span className="text-xs text-muted shrink-0">
                      {format(new Date(entry.occurredAt), "d MMM yyyy")}
                    </span>
                  </div>
                  {entry.source.quote && entry.source.quote !== entry.summary && (
                    <p className="text-xs text-muted italic">“{entry.source.quote}”</p>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Calm optional correction controls */}
      <section className="pt-2 border-t border-border/60 space-y-2.5">
        <p className="text-xs text-muted">
          Kept quietly in memory — no daily check-ins, tasks, or workspace clutter.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runCorrection(
                "promote",
                "promote",
                "Promoted to an active workspace.",
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer disabled:opacity-50"
          >
            <Sparkles size={12} /> Track as an ongoing activity
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runCorrection(
                "exclude_discovery",
                activity.excludedFromDiscovery ? "off" : "on",
                activity.excludedFromDiscovery
                  ? "Allowed in Discover again."
                  : "Excluded from Discover.",
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <EyeOff size={12} />
            {activity.excludedFromDiscovery ? "Include in Discover" : "Keep private from Discover"}
          </button>
        </div>
        {notice && (
          <p role="status" className="text-xs font-medium text-accent">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
