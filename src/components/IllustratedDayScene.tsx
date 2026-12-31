"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronRight,
  ExternalLink,
  EyeOff,
  List,
  Mountain,
  Quote,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { DayOutcomePoint } from "@/lib/activity-projection";
import type { DayMemoryPoint, DayScenePeriod } from "@/lib/home-ranking";

const PANORAMA_BY_PERIOD: Record<
  DayScenePeriod,
  {
    src: string;
    fallbackBg: string;
    scrimClass: string;
    alt: string;
  }
> = {
  dawn: {
    src: "/art/dawn.webp",
    fallbackBg: "linear-gradient(180deg, #5d4368 0%, #c9867b 58%, #f1c69d 100%)",
    scrimClass:
      "bg-gradient-to-b from-[#2b1a34]/55 via-[#2b1a34]/12 to-[#2b1a34]/55",
    alt: "Illustrated mountain valley at dawn with glowing cabin by the lake",
  },
  daylight: {
    src: "/art/day.webp",
    fallbackBg: "linear-gradient(180deg, #6ba4d6 0%, #a9cde8 55%, #7c9b84 100%)",
    scrimClass:
      "bg-gradient-to-b from-[#172638]/52 via-[#172638]/10 to-[#172638]/52",
    alt: "Illustrated mountain valley in daylight with sunlit cabin by the lake",
  },
  evening: {
    src: "/art/evening.webp",
    fallbackBg: "linear-gradient(180deg, #251b3d 0%, #5a355c 54%, #9e5c64 100%)",
    scrimClass:
      "bg-gradient-to-b from-[#181026]/55 via-[#181026]/12 to-[#181026]/60",
    alt: "Illustrated mountain valley at evening under a crescent moon with warm lit cabin",
  },
};

/**
 * Deterministic open-sky coordinates (percentage of panorama container) for selectable real
 * stars/glints. Deliberately positioned clear of left greeting text and the cabin (~73%).
 */
const REAL_MARKER_SLOTS: ReadonlyArray<{ left: string; top: string }> = [
  { left: "46%", top: "22%" },
  { left: "58%", top: "16%" },
  { left: "38%", top: "15%" },
  { left: "65%", top: "27%" },
  { left: "51%", top: "33%" },
  { left: "32%", top: "28%" },
  { left: "78%", top: "18%" },
  { left: "84%", top: "28%" },
];

type SelectedLandmark =
  | { kind: "star"; outcome: DayOutcomePoint }
  | { kind: "memory"; memory: DayMemoryPoint };

export function IllustratedDayScene({
  period,
  dateLabel,
  greetingText,
  outcomes,
  memories,
  dueReminderCount = 0,
  loading = false,
  onBellClick,
  onUnpinMemory,
  onHideMemory,
}: {
  period: DayScenePeriod;
  dateLabel: string;
  greetingText: string;
  outcomes: DayOutcomePoint[];
  memories: DayMemoryPoint[];
  dueReminderCount?: number;
  loading?: boolean;
  onBellClick?: () => void;
  onUnpinMemory?: (activityId: string) => void;
  onHideMemory?: (activityId: string) => void;
}) {
  const [selected, setSelected] = useState<SelectedLandmark | null>(null);
  const [showList, setShowList] = useState(false);

  const art = PANORAMA_BY_PERIOD[period];
  const visibleStars = outcomes.slice(0, REAL_MARKER_SLOTS.length);
  const overflowStars = Math.max(0, outcomes.length - REAL_MARKER_SLOTS.length);
  const hasAnyMarkers = outcomes.length > 0 || memories.length > 0;

  const primaryMoment = memories[0] || null;
  const primaryStar = outcomes[0] || null;

  function openRevisit() {
    if (primaryMoment) {
      setSelected({ kind: "memory", memory: primaryMoment });
    } else if (primaryStar) {
      setSelected({ kind: "star", outcome: primaryStar });
    } else {
      setShowList(true);
    }
  }

  return (
    <section
      aria-label="Your illustrated day"
      data-testid="illustrated-day-scene"
      className="relative w-full"
    >
      <div
        className="relative w-full overflow-hidden rounded-none md:rounded-[28px] shadow-[var(--paper-shadow)]"
        style={{ background: art.fallbackBg }}
      >
        {!showList ? (
          <div className="relative h-[196px] sm:h-[256px] lg:h-[288px] w-full select-none">
            {/* Real supplied 1536×338 valley panorama, cabin focal point near 73% */}
            <img
              src={art.src}
              alt={art.alt}
              width={1536}
              height={338}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover object-[73%_54%] sm:object-[71%_54%]"
            />

            {/* Local contrast scrim so live HTML controls remain crisp in dawn, day, and evening */}
            <div className={`pointer-events-none absolute inset-0 ${art.scrimClass}`} />
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-[72%] sm:w-[58%]"
              style={{
                background:
                  "linear-gradient(90deg, rgba(24,14,32,0.52) 0%, rgba(24,14,32,0.22) 65%, rgba(24,14,32,0) 100%)",
              }}
            />

            {/* Top bar integrated right onto the valley sky */}
            <div className="relative z-20 flex items-center justify-between gap-3 px-4 pt-3.5 sm:px-7 sm:pt-5">
              <div className="flex items-center gap-2.5">
                <Link
                  href="/"
                  className="md:hidden font-serif italic font-semibold text-[24px] leading-none text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]"
                >
                  August
                </Link>
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-black/32 backdrop-blur-md border border-white/18 px-3 py-1 text-xs font-medium text-white/95">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: "#F2C672" }}
                    aria-hidden="true"
                  />
                  Today · {dateLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                {hasAnyMarkers && (
                  <button
                    type="button"
                    onClick={() => setShowList(true)}
                    aria-label="View today's markers as a text list"
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-black/32 hover:bg-black/45 backdrop-blur-md border border-white/18 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <List size={13} />
                    <span className="hidden sm:inline">List</span>
                  </button>
                )}

                <Link
                  href="/journey"
                  className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-black/32 hover:bg-black/45 backdrop-blur-md border border-white/18 px-3 py-1.5 text-xs font-medium text-white transition-colors"
                >
                  <Calendar size={13} />
                  <span>Journey</span>
                  <ArrowRight size={12} />
                </Link>

                {onBellClick ? (
                  <button
                    type="button"
                    onClick={onBellClick}
                    aria-label={
                      dueReminderCount > 0
                        ? `Reminders (${dueReminderCount} due now)`
                        : "Reminders and notifications"
                    }
                    className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-black/32 hover:bg-black/45 backdrop-blur-md border border-white/18 text-white transition-colors cursor-pointer"
                  >
                    <Bell size={18} />
                    {dueReminderCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 h-2.5 w-2.5 rounded-full bg-[#F5B959] ring-2 ring-[#251b3d]"
                      />
                    )}
                  </button>
                ) : (
                  <Link
                    href="/settings#reminders"
                    aria-label="Reminders and notifications"
                    className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-black/32 hover:bg-black/45 backdrop-blur-md border border-white/18 text-white transition-colors"
                  >
                    <Bell size={18} />
                    {dueReminderCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 h-2.5 w-2.5 rounded-full bg-[#F5B959] ring-2 ring-[#251b3d]"
                      />
                    )}
                  </Link>
                )}
              </div>
            </div>

            {/* Selectable REAL markers (clearly distinct from decorative painted sky!) */}
            {visibleStars.map((outcome, idx) => {
              const slot = REAL_MARKER_SLOTS[idx];
              const isSelected = selected?.kind === "star" && selected.outcome.id === outcome.id;
              return (
                <button
                  key={outcome.id}
                  type="button"
                  data-testid="real-day-star"
                  aria-label={`${period === "daylight" ? "Glint" : "Star"}: ${outcome.title} — ${outcome.detail}`}
                  onClick={() => setSelected({ kind: "star", outcome })}
                  style={{ left: slot.left, top: slot.top }}
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-white ${
                    isSelected ? "scale-125" : "hover:scale-115"
                  }`}
                >
                  <span
                    className="relative flex h-6 w-6 items-center justify-center rounded-full"
                    style={{
                      background:
                        period === "daylight"
                          ? "radial-gradient(circle, rgba(255,250,224,0.95) 0%, rgba(255,222,138,0.45) 55%, rgba(255,222,138,0) 75%)"
                          : "radial-gradient(circle, rgba(255,244,200,0.95) 0%, rgba(242,193,98,0.45) 55%, rgba(242,193,98,0) 75%)",
                    }}
                  >
                    {period === "daylight" ? (
                      <Sun size={13} className="text-[#FFFDF2] drop-shadow-[0_0_6px_rgba(255,232,150,0.9)]" />
                    ) : (
                      <Sparkles size={13} className="text-[#FFF8DA] drop-shadow-[0_0_8px_rgba(246,204,114,0.95)]" />
                    )}
                  </span>
                </button>
              );
            })}

            {/* Cabin warm highlight marker when a personal moment is present (never scored!) */}
            {primaryMoment && (
              <button
                type="button"
                data-testid="real-day-cabin-moment"
                aria-label={`Saved personal moment: ${primaryMoment.title}`}
                onClick={() => setSelected({ kind: "memory", memory: primaryMoment })}
                style={{ left: "73%", top: "63%" }}
                className="absolute z-20 -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer group focus-visible:outline-2 focus-visible:outline-white"
                title={`Saved moment: ${primaryMoment.title}`}
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full bg-[#FFE29C]/85 ring-4 ring-[#F6C86B]/35 group-hover:scale-125 transition-transform shadow-[0_0_16px_rgba(255,224,138,0.95)]"
                />
              </button>
            )}

            {/* Editorial date, greeting & Revisit a moment pill over the left focal zone */}
            <div className="relative z-10 flex flex-col justify-end px-4 pt-3 pb-10 sm:px-7 sm:pt-5 sm:pb-12">
              <p className="md:hidden text-[13px] font-medium text-white/90 tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.35)]">
                {dateLabel}
              </p>
              <h1 className="font-serif font-semibold text-[30px] sm:text-[38px] lg:text-[42px] leading-[1.08] tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.38)] mt-0.5">
                {greetingText}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {hasAnyMarkers ? (
                  <button
                    type="button"
                    onClick={openRevisit}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-black/38 hover:bg-black/52 backdrop-blur-md border border-white/22 px-3.5 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <Mountain size={13} className="text-[#F5CF86]" />
                    <span>
                      {primaryMoment
                        ? "Revisit a moment"
                        : `${outcomes.length} ${outcomes.length === 1 ? "moment" : "moments"} today`}
                    </span>
                    <ChevronRight size={13} className="opacity-80" />
                  </button>
                ) : !loading ? (
                  <Link
                    href="/journey"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-black/36 hover:bg-black/50 backdrop-blur-md border border-white/22 px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
                  >
                    <Mountain size={13} className="text-[#F5CF86]" />
                    <span>Revisit a moment</span>
                    <ChevronRight size={13} className="opacity-80" />
                  </Link>
                ) : null}

                {hasAnyMarkers && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-black/28 backdrop-blur-sm px-3 py-1 text-[11.5px] font-medium text-white/90">
                    {outcomes.length > 0 && (
                      <span>
                        {outcomes.length} {period === "daylight" ? "glint" : "star"}
                        {outcomes.length === 1 ? "" : "s"}
                      </span>
                    )}
                    {outcomes.length > 0 && memories.length > 0 && <span aria-hidden="true">·</span>}
                    {memories.length > 0 && (
                      <span>
                        {memories.length} saved {memories.length === 1 ? "moment" : "moments"}
                      </span>
                    )}
                    {overflowStars > 0 && <span>(+{overflowStars} in list)</span>}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Equivalent keyboard-accessible text list for ALL real stars & moments */
          <div className="bg-surface text-foreground px-5 pt-5 pb-10 space-y-3 border border-border/80 md:rounded-[28px]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  Today · {dateLabel}
                </p>
                <h2 className="text-lg font-serif font-medium text-foreground">
                  Markers in your day
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowList(false)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
              >
                <Mountain size={13} /> Back to scene
              </button>
            </div>

            {outcomes.length === 0 && memories.length === 0 ? (
              <p className="text-sm text-muted">
                No markers recorded yet today — write a line below or visit{" "}
                <Link href="/journey" className="text-accent hover:underline">
                  Journey
                </Link>{" "}
                to revisit earlier days.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {outcomes.map((o) => (
                  <li key={o.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: "star", outcome: o })}
                      className="min-h-[40px] text-left min-w-0 flex-1 hover:text-accent transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-medium text-foreground block truncate">
                        ✦ {o.title}
                      </span>
                      <span className="text-xs text-muted block truncate">{o.detail}</span>
                    </button>
                    <Link
                      href={o.href}
                      className="min-h-[40px] inline-flex items-center px-2.5 text-xs font-medium text-accent hover:underline shrink-0"
                    >
                      Open →
                    </Link>
                  </li>
                ))}
                {memories.map((m) => (
                  <li key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: "memory", memory: m })}
                      className="min-h-[40px] text-left min-w-0 flex-1 hover:text-accent transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-medium text-foreground block truncate">
                        • {m.title}
                      </span>
                      <span className="text-xs text-muted block truncate">
                        {m.dateLabel} · {m.summary}
                      </span>
                    </button>
                    <Link
                      href={m.href}
                      className="min-h-[40px] inline-flex items-center px-2.5 text-xs font-medium text-accent hover:underline shrink-0"
                    >
                      Open →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Selected Landmark Detail Sheet */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selected.kind === "star" ? selected.outcome.title : selected.memory.title}
          data-testid="day-landmark-sheet"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  {selected.kind === "star"
                    ? `Confirmed today · ${dateLabel}`
                    : `Saved moment · ${selected.memory.dateLabel}`}
                </p>
                <h3 className="text-xl font-serif font-medium text-foreground">
                  {selected.kind === "star" ? selected.outcome.title : selected.memory.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close detail"
                onClick={() => setSelected(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {selected.kind === "star" ? (
              <div className="space-y-3">
                <p className="text-sm text-foreground leading-relaxed">
                  {selected.outcome.detail}
                </p>
                {selected.outcome.sourceQuote && (
                  <blockquote className="rounded-2xl bg-[var(--surface-subtle)]/80 border border-border/60 px-3.5 py-2.5 text-xs text-muted italic flex items-start gap-2">
                    <Quote size={12} className="shrink-0 mt-0.5 text-accent/70" />
                    <span>“{selected.outcome.sourceQuote}”</span>
                  </blockquote>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Link
                    href={selected.outcome.href}
                    onClick={() => setSelected(null)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                  >
                    Open {selected.outcome.workspaceName} <ArrowRight size={13} />
                  </Link>
                  <Link
                    href="/journey"
                    onClick={() => setSelected(null)}
                    className="min-h-[44px] inline-flex items-center px-3 text-xs font-medium text-muted hover:text-accent"
                  >
                    View Journey
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {(() => {
                  const summaryStr = (selected.memory.summary || "").trim();
                  const quoteStr = (selected.memory.sourceQuote || "").trim();
                  const norm = (s: string) =>
                    s.toLowerCase().replace(/[“”"'`.,!?;:—–-]+/g, " ").replace(/\s+/g, " ").trim();
                  const same = Boolean(summaryStr && quoteStr && norm(summaryStr) === norm(quoteStr));
                  return (
                    <>
                      <p className="text-sm text-foreground leading-relaxed">
                        {same ? quoteStr : summaryStr || quoteStr}
                      </p>
                      {!same && quoteStr && (
                        <blockquote className="rounded-2xl bg-[var(--surface-subtle)]/80 border border-border/60 px-3.5 py-2.5 text-xs text-muted italic flex items-start gap-2">
                          <Quote size={12} className="shrink-0 mt-0.5 text-accent/70" />
                          <span>“{quoteStr}”</span>
                        </blockquote>
                      )}
                    </>
                  );
                })()}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    href={selected.memory.href}
                    onClick={() => setSelected(null)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                  >
                    Open note <ArrowRight size={13} />
                  </Link>
                  {selected.memory.realLinkUrl && (
                    <a
                      href={selected.memory.realLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:border-accent/45"
                    >
                      <ExternalLink size={12} /> {selected.memory.realLinkLabel || "Open saved link"}
                    </a>
                  )}
                  {selected.memory.pinnedToDay && onUnpinMemory && (
                    <button
                      type="button"
                      onClick={() => {
                        onUnpinMemory(selected.memory.activityId);
                        setSelected(null);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                    >
                      Unpin
                    </button>
                  )}
                  {onHideMemory && (
                    <button
                      type="button"
                      onClick={() => {
                        onHideMemory(selected.memory.activityId);
                        setSelected(null);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                    >
                      <EyeOff size={12} /> Hide
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
