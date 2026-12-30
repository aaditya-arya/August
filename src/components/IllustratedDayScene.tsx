"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  EyeOff,
  List,
  Mountain,
  PinOff,
  Sparkles,
  X,
} from "lucide-react";
import type { DayOutcomePoint } from "@/lib/activity-projection";
import type { DayMemoryPoint, DayScenePeriod } from "@/lib/home-ranking";

// Deterministic, fixed star coordinates across the upper sky so earlier stars NEVER jump on refresh.
const SELECTABLE_STAR_SLOTS: ReadonlyArray<[number, number]> = [
  [168, 42],
  [276, 30],
  [394, 48],
  [514, 34],
  [634, 46],
  [736, 32],
];

// Decorative ambient twilight stars — tiny, low-opacity, strictly non-interactive (aria-hidden).
const DECORATIVE_STARS: ReadonlyArray<[number, number, number]> = [
  [64, 24, 1.1],
  [112, 54, 0.9],
  [222, 18, 1.0],
  [338, 22, 1.2],
  [454, 20, 0.9],
  [574, 52, 1.1],
  [688, 19, 1.0],
  [796, 42, 1.2],
  [842, 26, 0.9],
];

// Fixed cabin window slots for saved personal moments & memories (NOT called achievements!).
const CABIN_WINDOW_SLOTS: ReadonlyArray<{ x: number; y: number; w: number; h: number }> = [
  { x: 642, y: 121, w: 12, h: 13 },
  { x: 660, y: 121, w: 12, h: 13 },
  { x: 651, y: 105, w: 11, h: 9 },
];

type Palette = {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunMoonFill: string;
  sunMoonGlow: string;
  hillFar: string;
  hillMid: string;
  hillNear: string;
  lakeTop: string;
  lakeBottom: string;
  cabinBody: string;
  cabinRoof: string;
  mist: string;
  showDecorativeStars: boolean;
  isMoon: boolean;
};

const PALETTES: Record<DayScenePeriod, Palette> = {
  dawn: {
    skyTop: "#4e3954",
    skyMid: "#a86f7c",
    skyHorizon: "#f2cfb1",
    sunMoonFill: "#fff4dc",
    sunMoonGlow: "#f5c68f",
    hillFar: "#816075",
    hillMid: "#5b485c",
    hillNear: "#3c3242",
    lakeTop: "#d7a592",
    lakeBottom: "#67576e",
    cabinBody: "#2d212b",
    cabinRoof: "#462b38",
    mist: "#f7dec6",
    showDecorativeStars: true,
    isMoon: false,
  },
  daylight: {
    skyTop: "#cfd9df",
    skyMid: "#e5e3da",
    skyHorizon: "#f7ecda",
    sunMoonFill: "#fff9ec",
    sunMoonGlow: "#f5dfba",
    hillFar: "#9eb0a5",
    hillMid: "#718b7e",
    hillNear: "#455d53",
    lakeTop: "#89a5ad",
    lakeBottom: "#557480",
    cabinBody: "#5e3d35",
    cabinRoof: "#7c3b4c",
    mist: "#faf5eb",
    showDecorativeStars: false,
    isMoon: false,
  },
  evening: {
    skyTop: "#1a1526",
    skyMid: "#3b2442",
    skyHorizon: "#8f4e5d",
    sunMoonFill: "#f7e5be",
    sunMoonGlow: "#d8a657",
    hillFar: "#382540",
    hillMid: "#291c33",
    hillNear: "#191322",
    lakeTop: "#5f3c55",
    lakeBottom: "#231a30",
    cabinBody: "#16101c",
    cabinRoof: "#2a1b2b",
    mist: "#b0767e",
    showDecorativeStars: true,
    isMoon: true,
  },
};

type SelectedLandmark =
  | { kind: "star"; outcome: DayOutcomePoint }
  | { kind: "memory"; memory: DayMemoryPoint };

export function IllustratedDayScene({
  period,
  dateLabel,
  outcomes,
  memories,
  onUnpinMemory,
  onHideMemory,
}: {
  period: DayScenePeriod;
  dateLabel: string;
  outcomes: DayOutcomePoint[];
  memories: DayMemoryPoint[];
  onUnpinMemory?: (activityId: string) => void;
  onHideMemory?: (activityId: string) => void;
}) {
  const [selected, setSelected] = useState<SelectedLandmark | null>(null);
  const [showList, setShowList] = useState(false);

  const pal = PALETTES[period];
  const visibleStars = outcomes.slice(0, SELECTABLE_STAR_SLOTS.length);
  const overflowStars = Math.max(0, outcomes.length - SELECTABLE_STAR_SLOTS.length);
  const litMemories = memories.slice(0, CABIN_WINDOW_SLOTS.length);
  const totalInteractive = outcomes.length + memories.length;

  const activeSelected: SelectedLandmark | null = (() => {
    if (!selected) return null;
    if (selected.kind === "star") {
      const fresh = outcomes.find((o) => o.id === selected.outcome.id);
      return fresh ? { kind: "star", outcome: fresh } : null;
    }
    const fresh = memories.find((m) => m.id === selected.memory.id);
    return fresh ? { kind: "memory", memory: fresh } : null;
  })();

  const statusCaption = (() => {
    const parts: string[] = [];
    if (outcomes.length > 0) {
      parts.push(`${outcomes.length} ${outcomes.length === 1 ? "lit star" : "lit stars"}`);
    }
    if (memories.length > 0) {
      parts.push(`${memories.length} ${memories.length === 1 ? "saved moment" : "saved moments"}`);
    }
    return parts.length > 0 ? parts.join(" · ") : "A quiet day — yours to keep";
  })();

  return (
    <section
      aria-label="Illustrated day landscape"
      data-testid="illustrated-day-scene"
      data-scene-period={period}
      className="space-y-2.5"
    >
      <div className="relative overflow-hidden rounded-[26px] border border-border/75 bg-surface shadow-[var(--paper-shadow)]">
        {/* Top quiet overlay bar: Today marker + Journey navigation + Scene/List toggle */}
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 sm:py-3 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-background/82 dark:bg-[#141219]/78 backdrop-blur-md border border-border/60 px-3 py-1 text-[11px] font-medium text-foreground shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#d6a34a]" aria-hidden="true" />
            <span>Today · {dateLabel}</span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {totalInteractive > 0 && (
              <button
                type="button"
                aria-pressed={showList}
                onClick={() => setShowList((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-background/82 dark:bg-[#141219]/78 backdrop-blur-md border border-border/60 px-3 py-1 text-[11px] font-medium text-foreground hover:border-accent/50 transition-colors cursor-pointer"
              >
                {showList ? <Mountain size={12} /> : <List size={12} />}
                <span>{showList ? "Scene" : "List"}</span>
              </button>
            )}
            <Link
              href="/journey"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-background/82 dark:bg-[#141219]/78 backdrop-blur-md border border-border/60 px-3 py-1 text-[11px] font-medium text-foreground hover:text-accent transition-colors"
            >
              <Calendar size={11} />
              <span>Journey</span>
              <ArrowRight size={11} />
            </Link>
          </div>
        </div>

        {/* Layered Hand-Crafted Landscape SVG */}
        {!showList ? (
          <div className="relative h-[134px] sm:h-[184px] lg:h-[208px] w-full select-none">
            <svg
              viewBox="0 0 900 220"
              preserveAspectRatio="xMidYMid slice"
              role="img"
              aria-label={`Illustrated ${period} landscape for ${dateLabel}. ${statusCaption}.`}
              className="h-full w-full block"
            >
              <defs>
                <linearGradient id={`sky-${period}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pal.skyTop} />
                  <stop offset="56%" stopColor={pal.skyMid} />
                  <stop offset="100%" stopColor={pal.skyHorizon} />
                </linearGradient>
                <radialGradient id={`celestial-${period}`} cx="38%" cy="32%" r="24%">
                  <stop offset="0%" stopColor={pal.sunMoonGlow} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={pal.sunMoonGlow} stopOpacity="0" />
                </radialGradient>
                <linearGradient id={`lake-${period}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pal.lakeTop} />
                  <stop offset="100%" stopColor={pal.lakeBottom} />
                </linearGradient>
                <radialGradient id="star-halo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f7dc94" stopOpacity="0.95" />
                  <stop offset="50%" stopColor="#e5b357" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#e5b357" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="cabin-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f7cf78" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#f7cf78" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Sky & ambient celestial glow */}
              <rect width="900" height="220" fill={`url(#sky-${period})`} />
              <rect width="900" height="220" fill={`url(#celestial-${period})`} />

              {/* Sun or Crescent Moon */}
              {pal.isMoon ? (
                <g aria-hidden="true">
                  <circle cx="340" cy="64" r="14" fill={pal.sunMoonFill} opacity="0.92" />
                  <circle cx="346" cy="60" r="12.5" fill={pal.skyTop} opacity="0.88" />
                </g>
              ) : (
                <circle cx="340" cy="70" r="17" fill={pal.sunMoonFill} opacity="0.88" aria-hidden="true" />
              )}

              {/* Decorative non-interactive ambient twilight stars (distinct from selectable stars!) */}
              {pal.showDecorativeStars && (
                <g aria-hidden="true" data-decorative-stars="true">
                  {DECORATIVE_STARS.map(([cx, cy, r], idx) => (
                    <circle
                      key={`dec-${idx}`}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="#fff6e0"
                      opacity={0.34}
                    />
                  ))}
                </g>
              )}

              {/* Far mountain ridge */}
              <path
                d="M0 144 Q120 96 248 122 T520 104 T770 116 L900 104 L900 220 L0 220 Z"
                fill={pal.hillFar}
                opacity="0.86"
              />

              {/* Soft valley mist */}
              <ellipse cx="420" cy="140" rx="340" ry="18" fill={pal.mist} opacity="0.16" />

              {/* Mid rolling hills */}
              <path
                d="M0 156 Q165 118 332 146 T672 132 T900 144 L900 220 L0 220 Z"
                fill={pal.hillMid}
              />

              {/* Pine tree silhouettes along the mid ridge */}
              <g fill={pal.hillNear} opacity="0.72" aria-hidden="true">
                <path d="M582 136 L588 118 L594 136 Z M596 138 L603 114 L610 138 Z M614 137 L619 122 L624 137 Z" />
                <path d="M700 136 L706 116 L712 136 Z M716 139 L724 114 L732 139 Z M736 140 L741 124 L746 140 Z" />
                <path d="M84 152 L91 130 L98 152 Z M102 154 L108 136 L114 154 Z" />
              </g>

              {/* Foreground slopes & winding reflective lake */}
              <path
                d="M0 168 Q210 146 420 168 T900 156 L900 220 L0 220 Z"
                fill={pal.hillNear}
              />
              <path
                d="M126 220 Q258 170 402 184 Q518 196 632 174 Q712 162 790 220 Z"
                fill={`url(#lake-${period})`}
                opacity="0.94"
              />
              {/* Lake shimmer & lantern reflection */}
              <g stroke="#f8e8c6" strokeLinecap="round" fill="none" opacity="0.34" aria-hidden="true">
                <path d="M276 192 Q324 189 372 193" strokeWidth="1.5" />
                <path d="M438 198 Q494 195 548 199" strokeWidth="1.3" />
                <path d="M626 184 Q656 182 686 185" strokeWidth="1.6" />
                <path d="M636 194 Q658 193 678 195" strokeWidth="1.2" />
              </g>

              {/* Cozy Hillside Cabin */}
              <g aria-hidden="true">
                {litMemories.length > 0 && (
                  <circle cx="656" cy="126" r="42" fill="url(#cabin-glow)" />
                )}
                {/* Chimney & gentle wisp */}
                <rect x="670" y="96" width="8" height="16" fill={pal.cabinRoof} />
                <path
                  d="M674 94 Q678 86 673 79 Q670 73 676 68"
                  stroke={pal.mist}
                  strokeOpacity="0.45"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="round"
                />
                {/* Cabin roof & walls */}
                <polygon points="622,115 656,92 690,115" fill={pal.cabinRoof} />
                <rect x="630" y="114" width="52" height="32" rx="2" fill={pal.cabinBody} />
                {/* Default warm home hearth glow even on a quiet day */}
                <rect
                  x="642"
                  y="121"
                  width="12"
                  height="13"
                  rx="1.5"
                  fill={litMemories.length > 0 ? "#f7cf73" : "#d8a860"}
                  opacity={litMemories.length > 0 ? 0.96 : 0.42}
                />
                <rect
                  x="660"
                  y="121"
                  width="12"
                  height="13"
                  rx="1.5"
                  fill={litMemories.length > 1 ? "#f7cf73" : "#d8a860"}
                  opacity={litMemories.length > 1 ? 0.96 : 0.34}
                />
              </g>

              {/* Interactive Lit Cabin Windows (Saved Personal Moments / Wishes) */}
              {litMemories.map((mem, idx) => {
                const win = CABIN_WINDOW_SLOTS[idx];
                const isSel = activeSelected?.kind === "memory" && activeSelected.memory.id === mem.id;
                return (
                  <g
                    key={mem.id}
                    role="button"
                    tabIndex={0}
                    data-testid={`day-window-${idx}`}
                    aria-pressed={isSel}
                    aria-label={`Saved moment: ${mem.title} (${mem.dateLabel})`}
                    onClick={() => setSelected({ kind: "memory", memory: mem })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected({ kind: "memory", memory: mem });
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {/* Generous hit target */}
                    <circle cx={win.x + win.w / 2} cy={win.y + win.h / 2} r={22} fill="transparent" />
                    {isSel && (
                      <rect
                        x={win.x - 3}
                        y={win.y - 3}
                        width={win.w + 6}
                        height={win.h + 6}
                        rx="3"
                        fill="none"
                        stroke="#fff5d4"
                        strokeWidth="2"
                      />
                    )}
                    <rect
                      x={win.x}
                      y={win.y}
                      width={win.w}
                      height={win.h}
                      rx="1.5"
                      fill="#fae094"
                      className="motion-reduce:transition-none transition-opacity duration-300"
                    />
                  </g>
                );
              })}

              {/* Interactive Selectable Lit Stars (Confirmed Decisions & Milestones ONLY) */}
              {visibleStars.map((pt, idx) => {
                const [cx, cy] = SELECTABLE_STAR_SLOTS[idx];
                const isSel = activeSelected?.kind === "star" && activeSelected.outcome.id === pt.id;
                return (
                  <g
                    key={pt.id}
                    role="button"
                    tabIndex={0}
                    data-testid={`day-star-${idx}`}
                    aria-pressed={isSel}
                    aria-label={`Lit star: ${pt.title} — ${pt.workspaceName} (${pt.timeLabel || "today"})`}
                    onClick={() => setSelected({ kind: "star", outcome: pt })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected({ kind: "star", outcome: pt });
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {/* Generous touch target */}
                    <circle cx={cx} cy={cy} r={24} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSel ? 18 : 13}
                      fill="url(#star-halo)"
                      className="motion-reduce:transition-none transition-all duration-300"
                    />
                    {/* Distinct 4-point compass star silhouette (clearly distinct from tiny decorative dots) */}
                    <path
                      d={`M${cx} ${cy - (isSel ? 9 : 7.5)} L${cx + 2.4} ${cy - 2.4} L${cx + (isSel ? 9 : 7.5)} ${cy} L${cx + 2.4} ${cy + 2.4} L${cx} ${cy + (isSel ? 9 : 7.5)} L${cx - 2.4} ${cy + 2.4} L${cx - (isSel ? 9 : 7.5)} ${cy} L${cx - 2.4} ${cy - 2.4} Z`}
                      fill="#fff7dc"
                      stroke="#d6a34a"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Bottom whisper bar inside landscape: caption + clickable memory postcard chips */}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/55 via-black/25 to-transparent px-3.5 py-2 sm:px-5 sm:py-2.5 text-white">
              <p className="text-[11.5px] sm:text-xs font-medium tracking-wide text-white/95 truncate">
                {statusCaption}
                {overflowStars > 0 ? ` (+${overflowStars} more)` : ""}
              </p>

              <div className="flex items-center gap-1.5 shrink-0">
                {memories.slice(0, 2).map((mem) => (
                  <button
                    key={`chip-${mem.id}`}
                    type="button"
                    onClick={() => setSelected({ kind: "memory", memory: mem })}
                    className="inline-flex items-center gap-1 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-sm px-2.5 py-0.5 text-[11px] font-medium text-white transition-colors cursor-pointer max-w-[160px] truncate"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f7cf73] shrink-0" aria-hidden="true" />
                    <span className="truncate">{mem.title}</span>
                  </button>
                ))}
                {outcomes.slice(0, 1).map((pt) => (
                  <button
                    key={`star-chip-${pt.id}`}
                    type="button"
                    onClick={() => setSelected({ kind: "star", outcome: pt })}
                    className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#d6a34a]/30 hover:bg-[#d6a34a]/45 backdrop-blur-sm px-2.5 py-0.5 text-[11px] font-medium text-[#fff5dc] transition-colors cursor-pointer max-w-[180px] truncate"
                  >
                    <Sparkles size={10} className="shrink-0" />
                    <span className="truncate">{pt.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Equivalent Accessible Text List for all stars & lit cabin windows */
          <div
            data-testid="day-scene-text-list"
            className="pt-12 pb-4 px-4 sm:px-5 space-y-3 bg-surface"
          >
            {outcomes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Lit stars today ({outcomes.length})
                </p>
                <ol className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-background/50">
                  {outcomes.map((pt) => (
                    <li key={pt.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelected({ kind: "star", outcome: pt })}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className="text-sm font-medium text-foreground group-hover:text-accent truncate">
                          ✦ {pt.title}
                        </p>
                        <p className="text-xs text-muted truncate">{pt.detail}</p>
                      </button>
                      <span className="text-[11px] text-muted shrink-0">{pt.timeLabel || "Today"}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {memories.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Saved moments &amp; postcards ({memories.length})
                </p>
                <ul className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-background/50">
                  {memories.map((mem) => (
                    <li key={mem.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelected({ kind: "memory", memory: mem })}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className="text-sm font-medium text-foreground group-hover:text-accent truncate">
                          {mem.title}
                        </p>
                        <p className="text-xs text-muted truncate">{mem.summary}</p>
                      </button>
                      <span className="text-[11px] text-muted shrink-0">{mem.dateLabel}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Small Sheet for the selected lit star or cabin window / postcard */}
      {activeSelected && (
        <div
          role="region"
          aria-label="Selected day moment"
          data-testid="day-landmark-sheet"
          className="rounded-2xl border border-border/80 bg-surface p-4 shadow-[var(--paper-shadow)] space-y-2.5"
        >
          {activeSelected.kind === "star" ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#a37625] dark:text-[#e6be72]">
                    Lit star · {activeSelected.outcome.timeLabel || "Today"}
                  </p>
                  <p className="text-base font-serif font-medium text-foreground">
                    {activeSelected.outcome.title}
                  </p>
                  <p className="text-xs text-muted">{activeSelected.outcome.detail}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close detail"
                  onClick={() => setSelected(null)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              {activeSelected.outcome.sourceQuote && (
                <blockquote className="rounded-xl bg-[var(--surface-subtle)]/70 border-l-2 border-[#d6a34a] px-3 py-2 text-xs text-foreground/85 italic">
                  “{activeSelected.outcome.sourceQuote}”
                </blockquote>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <Link
                  href={activeSelected.outcome.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  Open {activeSelected.outcome.workspaceName} <ArrowRight size={12} />
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                    {activeSelected.memory.kind === "wish" ? "Saved postcard" : "Personal moment"} · {activeSelected.memory.dateLabel}
                  </p>
                  <p className="text-base font-serif font-medium text-foreground">
                    {activeSelected.memory.title}
                  </p>
                  <p className="text-xs text-muted">{activeSelected.memory.summary}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close moment"
                  onClick={() => setSelected(null)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              {activeSelected.memory.sourceQuote && (
                <blockquote className="rounded-xl bg-[var(--surface-subtle)]/70 border-l-2 border-accent/60 px-3 py-2 text-xs text-foreground/85 italic">
                  “{activeSelected.memory.sourceQuote}”
                </blockquote>
              )}
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-xs">
                <Link
                  href={activeSelected.memory.href}
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  Open note <ArrowRight size={12} />
                </Link>
                {activeSelected.memory.realLinkUrl && (
                  <a
                    href={activeSelected.memory.realLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-foreground hover:text-accent"
                  >
                    {activeSelected.memory.realLinkLabel || "Open link"} <ExternalLink size={11} />
                  </a>
                )}
                {activeSelected.memory.pinnedToDay && onUnpinMemory && (
                  <button
                    type="button"
                    onClick={() => {
                      onUnpinMemory(activeSelected.memory.activityId);
                      setSelected(null);
                    }}
                    className="ml-auto inline-flex items-center gap-1 text-muted hover:text-foreground cursor-pointer"
                  >
                    <PinOff size={12} /> Unpin
                  </button>
                )}
                {onHideMemory && (
                  <button
                    type="button"
                    onClick={() => {
                      onHideMemory(activeSelected.memory.activityId);
                      setSelected(null);
                    }}
                    className="inline-flex items-center gap-1 text-muted hover:text-foreground cursor-pointer"
                  >
                    <EyeOff size={12} /> Hide from day
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Always-present screen-reader equivalent list */}
      {!showList && totalInteractive > 0 && (
        <div className="sr-only">
          {outcomes.length > 0 && (
            <ol aria-label="Lit stars today">
              {outcomes.map((pt) => (
                <li key={`sr-star-${pt.id}`}>
                  {pt.title} — {pt.detail} ({pt.timeLabel || "today"})
                </li>
              ))}
            </ol>
          )}
          {memories.length > 0 && (
            <ul aria-label="Saved moments today">
              {memories.map((mem) => (
                <li key={`sr-mem-${mem.id}`}>
                  {mem.title} — {mem.summary} ({mem.dateLabel})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
