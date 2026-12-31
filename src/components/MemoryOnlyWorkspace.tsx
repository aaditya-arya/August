"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowLeft, BookOpen, Check, EyeOff, Pin, PinOff, Quote, Sparkles } from "lucide-react";
import type { ActivityRecord } from "@august/shared";
import { notifyUniverseUpdated, runUniverseAction } from "@/lib/use-activity-hub";
import { formatWorkspaceDisplayTitle } from "@/lib/workspace-identity";
import {
  resolveWorkspaceMotif,
  WorkspaceArtCover,
  WorkspaceArtPicker,
} from "@/components/WorkspaceArt";

/**
 * Calm reading view for memory-only records (illness, temporary circumstances,
 * family memories, one-off purchases, rejections, or revoked intentions).
 * Zero productivity pressure, zero project controls, zero daily check-ins.
 */
function normalizeForCompare(text: string | null | undefined): string {
  return (text || "")
    .toLowerCase()
    .replace(/[“”"'`.,!?;:—–-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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
  const [showOriginal, setShowOriginal] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const displayTitle = formatWorkspaceDisplayTitle(activity.name);
  const entries = (activity.history || []).filter((h) => !h.quickActionId && !h.quickActionLabel);
  const earliest = entries[0] || activity.history[0] || null;
  const isTempCircumstance = entries.some(
    (h) =>
      (h.semanticContract as { continuity?: string } | null | undefined)?.continuity ===
      "temporary_circumstance",
  );

  async function runCorrection(
    action: "promote" | "hide_from_home" | "exclude_discovery" | "day_pin" | "wish_fulfilled",
    value: string,
    msg: string,
  ) {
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

  const isWish =
    activity.nature === "interest" ||
    entries.some((e) => {
      const c = e.semanticContract as { actionRequirement?: string } | null | undefined;
      return (
        c?.actionRequirement === "optional_possibility" ||
        e.semantics?.kind === "aspiration" ||
        e.semantics?.kind === "tentative_intention"
      );
    });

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

      <div className="relative">
        <WorkspaceArtCover
          motif={resolveWorkspaceMotif({
            id: activity.id,
            layout: "memory_only",
            nature: activity.nature,
            name: activity.name,
            kind: activity.kind,
            coverTheme: activity.coverTheme,
          })}
          hidden={activity.coverTheme === "none"}
        />
        <div className={activity.coverTheme === "none" ? "" : "absolute left-4 bottom-3 z-20"}>
          <WorkspaceArtPicker
            activityName={displayTitle}
            currentMotif={resolveWorkspaceMotif({
              id: activity.id,
              layout: "memory_only",
              nature: activity.nature,
              name: activity.name,
              kind: activity.kind,
              coverTheme: activity.coverTheme,
            })}
            coverTheme={activity.coverTheme}
            onChangeCoverTheme={async (next) => {
              await runUniverseAction("activity_meta", activity.id, JSON.stringify({ coverTheme: next }));
              onRefresh?.();
            }}
            trigger={
              <span className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-surface/90 backdrop-blur-sm border border-border/75 px-3 py-1 text-xs font-medium text-foreground hover:border-accent/50 shadow-xs">
                {activity.coverTheme === "none" ? "+ Add artwork" : "Change artwork"}
              </span>
            }
          />
        </div>
      </div>

      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <BookOpen size={12} />
          {isTempCircumstance
            ? "Personal circumstance · Memory"
            : isWish
              ? activity.wishFulfilled
                ? "Wish · Done"
                : "Saved for a free evening"
              : "Saved memory"}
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

      {/* Primary verbatim note (render ONCE when summary & original quote coincide!) */}
      {(() => {
        const summaryText = activity.readableSummary?.trim() || "";
        const quoteText = earliest?.source.quote?.trim() || "";
        const sameText =
          Boolean(summaryText && quoteText) &&
          normalizeForCompare(summaryText) === normalizeForCompare(quoteText);
        const primaryBody = quoteText || summaryText;
        const hasDifferentOriginal = Boolean(summaryText && quoteText && !sameText);

        return (
          <section className="rounded-3xl border border-border/80 bg-surface p-6 space-y-3.5 shadow-[var(--paper-shadow)]">
            {primaryBody && (
              <p className="text-base text-foreground leading-relaxed">
                {hasDifferentOriginal ? summaryText : primaryBody}
              </p>
            )}

            {hasDifferentOriginal && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent cursor-pointer"
                >
                  <Quote size={11} />
                  {showOriginal ? "Hide original note" : "Original note"}
                </button>
                {showOriginal && (
                  <blockquote className="rounded-2xl bg-[var(--surface-subtle)]/75 border-l-2 border-accent/60 px-4 py-3 text-sm text-foreground/85 italic">
                    “{quoteText}”
                  </blockquote>
                )}
              </div>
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
        );
      })()}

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

      {/* Calm actions — primary inline, secondary tucked under More */}
      <section className="pt-2 border-t border-border/60 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {isWish && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runCorrection(
                  "wish_fulfilled",
                  activity.wishFulfilled ? "off" : "on",
                  activity.wishFulfilled
                    ? "Restored so it can resurface again."
                    : "Marked done — won’t resurface again.",
                )
              }
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              <Check size={13} />
              {activity.wishFulfilled ? "Allow resurfacing again" : "Mark watched / done"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runCorrection(
                "exclude_discovery",
                activity.excludedFromDiscovery ? "off" : "on",
                activity.excludedFromDiscovery
                  ? "Allowed in resurfacing again."
                  : "Hidden from resurfacing (original note kept).",
              )
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer disabled:opacity-50"
          >
            <EyeOff size={13} />
            {activity.excludedFromDiscovery ? "Include in resurfacing" : "Hide from resurfacing"}
          </button>
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
          >
            More
          </button>
        </div>

        {moreOpen && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runCorrection(
                  "day_pin",
                  activity.pinnedToDay ? "unpin" : "pin",
                  activity.pinnedToDay
                    ? "Unpinned from your illustrated day."
                    : "Pinned to your illustrated day.",
                )
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer disabled:opacity-50"
            >
              {activity.pinnedToDay ? <PinOff size={12} /> : <Pin size={12} />}
              {activity.pinnedToDay ? "Unpin from illustrated day" : "Keep on illustrated day"}
            </button>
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
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer disabled:opacity-50"
            >
              <Sparkles size={12} /> Track as an ongoing activity
            </button>
          </div>
        )}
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
