"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, List, Sparkles } from "lucide-react";
import type { DayOutcomePoint } from "@/lib/activity-projection";

// Fixed, aesthetically balanced steady coordinates so earlier stars NEVER jump as new outcomes arrive.
const STAR_SLOTS: ReadonlyArray<[number, number]> = [
  [44, 68],
  [104, 38],
  [162, 74],
  [218, 42],
  [252, 82],
  [82, 98],
];

export function DayConstellation({
  outcomes,
  suggestionLabel,
  onSuggestionClick,
}: {
  outcomes: DayOutcomePoint[];
  suggestionLabel?: string | null;
  onSuggestionClick?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);

  const visibleStars = outcomes.slice(0, STAR_SLOTS.length);
  const overflowCount = Math.max(0, outcomes.length - STAR_SLOTS.length);
  const activeSelectedId =
    selectedId && outcomes.some((o) => o.id === selectedId)
      ? selectedId
      : outcomes.at(-1)?.id || null;
  const selectedOutcome = outcomes.find((o) => o.id === activeSelectedId) || null;

  return (
    <section
      aria-labelledby="constellation-heading"
      data-testid="day-constellation"
      className="rounded-3xl border border-border/80 bg-surface p-5 space-y-3.5 shadow-[var(--paper-shadow)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2
            id="constellation-heading"
            className="text-xs font-semibold uppercase tracking-[0.12em] text-muted"
          >
            Today&apos;s light
          </h2>
          <p className="text-sm font-medium text-foreground">
            {outcomes.length === 0
              ? "Quiet start"
              : `${outcomes.length} ${outcomes.length === 1 ? "real step" : "real steps"} today`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {outcomes.length > 0 && (
            <button
              type="button"
              aria-pressed={showList}
              onClick={() => setShowList((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-[var(--surface-subtle)]/70 px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer"
            >
              <List size={12} />
              {showList ? "Map" : "List"}
            </button>
          )}
          <Link
            href="/journey"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent transition-colors"
          >
            Journey <ArrowRight size={12} />
          </Link>
        </div>
      </div>

      {outcomes.length === 0 ? (
        <div className="rounded-2xl bg-[var(--surface-subtle)]/55 border border-dashed border-border/80 px-4 py-5 text-center space-y-2.5">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-surface text-muted/70">
            <Sparkles size={15} />
          </div>
          <p className="text-sm text-muted">
            Confirmed milestones and completed steps appear here as you move through the day.
          </p>
          {suggestionLabel && onSuggestionClick && (
            <button
              type="button"
              onClick={onSuggestionClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent/35 bg-surface px-3 py-1.5 text-xs font-medium text-accent hover:bg-[var(--accent-soft)]/50 cursor-pointer"
            >
              Start with {suggestionLabel}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Interactive Constellation SVG */}
          {!showList && (
            <div className="relative rounded-2xl bg-[var(--surface-subtle)]/55 dark:bg-background/60 border border-border/60 px-2 py-2">
              <svg
                viewBox="0 0 286 122"
                role="img"
                aria-label={`Today's progress constellation with ${outcomes.length} recorded ${outcomes.length === 1 ? "outcome" : "outcomes"}`}
                className="w-full h-[116px] overflow-visible select-none"
              >
                {/* Chronological subtle connectors */}
                {visibleStars.map((pt, idx) => {
                  if (idx === 0) return null;
                  const [x1, y1] = STAR_SLOTS[idx - 1];
                  const [x2, y2] = STAR_SLOTS[idx];
                  return (
                    <line
                      key={`line-${pt.id}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="currentColor"
                      strokeOpacity={0.28}
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                      className="text-accent"
                    />
                  );
                })}

                {/* Selectable stars */}
                {visibleStars.map((pt, idx) => {
                  const [cx, cy] = STAR_SLOTS[idx];
                  const isSelected = pt.id === activeSelectedId;
                  return (
                    <g
                      key={pt.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${pt.title}, ${pt.timeLabel || "today"} — ${pt.workspaceName}`}
                      onClick={() => setSelectedId(pt.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(pt.id);
                        }
                      }}
                      className="cursor-pointer outline-none focus-visible:opacity-100"
                    >
                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={14}
                          fill="currentColor"
                          fillOpacity={0.14}
                          className="text-accent motion-reduce:transition-none transition-all duration-300"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 6.5 : 5}
                        fill="currentColor"
                        className="text-accent motion-reduce:transition-none transition-all duration-200"
                      />
                      <text
                        x={cx}
                        y={cy + 18}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill="currentColor"
                        className="text-foreground/80 font-medium"
                      >
                        {pt.title.length > 16 ? `${pt.title.slice(0, 15).trim()}…` : pt.title}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {overflowCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowList(true)}
                  className="absolute right-2.5 bottom-2 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent hover:bg-accent/20 cursor-pointer"
                >
                  +{overflowCount} more
                </button>
              )}
            </div>
          )}

          {/* Selected point inspector (in map mode) */}
          {!showList && selectedOutcome && (
            <div
              data-testid="constellation-inspector"
              className="rounded-2xl border border-border/70 bg-[var(--surface-subtle)]/40 px-3.5 py-3 space-y-1.5 text-sm"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-semibold text-foreground truncate">{selectedOutcome.title}</p>
                {selectedOutcome.timeLabel && (
                  <span className="text-[11px] text-muted shrink-0">
                    {selectedOutcome.timeLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">{selectedOutcome.detail}</p>
              {selectedOutcome.sourceQuote && (
                <p className="text-xs text-muted/85 italic line-clamp-2 border-l-2 border-accent/45 pl-2">
                  “{selectedOutcome.sourceQuote}”
                </p>
              )}
              <div className="pt-0.5">
                <Link
                  href={selectedOutcome.href}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Open {selectedOutcome.workspaceName} →
                </Link>
              </div>
            </div>
          )}

          {/* Accessible equivalent full chronological list (also always available via List toggle) */}
          {showList && (
            <ol
              aria-label="Today's recorded outcomes"
              className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-surface"
            >
              {outcomes.map((pt) => (
                <li key={pt.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      href={pt.href}
                      className="text-sm font-medium text-foreground hover:text-accent transition-colors block truncate"
                    >
                      {pt.title}
                    </Link>
                    <p className="text-xs text-muted">{pt.detail}</p>
                  </div>
                  {pt.timeLabel && (
                    <span className="text-[11px] text-muted shrink-0 pt-0.5">{pt.timeLabel}</span>
                  )}
                </li>
              ))}
            </ol>
          )}

          {/* Screen-reader always-present summary list */}
          {!showList && (
            <ol className="sr-only" aria-label="Today's outcomes list">
              {outcomes.map((pt) => (
                <li key={`sr-${pt.id}`}>
                  {pt.title} — {pt.detail} ({pt.timeLabel || "today"})
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
