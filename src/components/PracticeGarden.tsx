"use client";

import { useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  SKIP_REASON_OPTIONS,
  type PracticeDayCell,
  type PracticeGardenModel,
} from "@/lib/practice-workspace";

function formatInspectorDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(dt);
  } catch {
    return dateKey;
  }
}

function formatSessionTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

export function PracticeGarden({
  model,
  viewMode,
  onViewModeChange,
  monthOffset,
  onMonthOffsetChange,
  recentlyBloomedDay,
  onLogForDay,
  onCorrectEntry,
  busy = false,
}: {
  model: PracticeGardenModel;
  viewMode: "week" | "month";
  onViewModeChange: (mode: "week" | "month") => void;
  monthOffset: number;
  onMonthOffsetChange: (nextOffset: number) => void;
  recentlyBloomedDay: string | null;
  onLogForDay?: (
    dateKey: string,
    mode: "completed" | "not_done" | "intentional_rest" | "later",
  ) => void;
  onCorrectEntry?: (
    observationId: string,
    nextState: "completed" | "not_done" | "intentional_rest",
    reason?: string,
  ) => void;
  busy?: boolean;
}) {
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [correctingId, setCorrectingId] = useState<string | null>(null);

  const allVisibleCells = viewMode === "month" ? model.monthCells : model.weekCells;
  const selectedCell: PracticeDayCell | null =
    (selectedDayKey &&
      (allVisibleCells.find((c) => c.dateKey === selectedDayKey) ||
        model.weekCells.find((c) => c.dateKey === selectedDayKey) ||
        model.monthCells.find((c) => c.dateKey === selectedDayKey))) ||
    null;

  function renderSymbol(cell: PracticeDayCell, compact = false) {
    const isBlooming =
      recentlyBloomedDay === cell.dateKey &&
      (cell.status === "practised" || cell.status === "partial");
    if (cell.status === "practised") {
      return (
        <span
          className={`inline-flex items-center justify-center leading-none select-none ${
            compact ? "text-[18px]" : "text-[24px]"
          } ${isBlooming ? "garden-bloom" : ""}`}
        >
          {model.metaphor.bloomSymbol}
        </span>
      );
    }
    if (cell.status === "partial") {
      return (
        <span
          className={`inline-flex items-center justify-center leading-none select-none ${
            compact ? "text-[16px]" : "text-[21px]"
          } ${isBlooming ? "garden-bloom" : ""}`}
        >
          {model.metaphor.partialSymbol}
        </span>
      );
    }
    if (cell.status === "rest") {
      return (
        <span
          className={`inline-flex items-center justify-center leading-none select-none opacity-85 ${
            compact ? "text-[15px]" : "text-[19px]"
          }`}
        >
          {model.metaphor.restSymbol}
        </span>
      );
    }
    if (cell.status === "not_done") {
      return (
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center leading-none select-none text-muted/80 font-light ${
            compact ? "text-[15px]" : "text-[19px]"
          }`}
        >
          {model.metaphor.notDoneSymbol}
        </span>
      );
    }
    if (cell.status === "later") {
      return (
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center leading-none select-none text-amber-700/80 dark:text-amber-300/80 ${
            compact ? "text-[14px]" : "text-[18px]"
          }`}
        >
          {model.metaphor.laterSymbol}
        </span>
      );
    }
    if (cell.status === "future") {
      return <span aria-hidden="true" className="inline-block w-2 h-2" />;
    }
    return (
      <span
        aria-hidden="true"
        className={`font-medium leading-none select-none text-muted/50 ${
          compact ? "text-base" : "text-xl"
        }`}
      >
        ·
      </span>
    );
  }

  function cellStatusAria(cell: PracticeDayCell): string {
    switch (cell.status) {
      case "practised":
        return `${cell.sessionCount} ${cell.sessionCount === 1 ? "session" : "sessions"}${cell.totalMinutes ? `, ${cell.totalMinutes} min` : ""}`;
      case "partial":
        return "Partial session recorded";
      case "rest":
        return "Intentional rest day";
      case "not_done":
        return cell.notDoneEntries[0]?.reason
          ? `Not practised (${cell.notDoneEntries[0].reason})`
          : "Not practised";
      case "later":
        return "Deferred until later";
      case "future":
        return "Future day";
      default:
        return "No entry";
    }
  }

  return (
    <section
      aria-label={model.metaphor.isHealthRoutine ? "Session log" : "Practice garden"}
      className="rounded-3xl border border-border/75 bg-surface/90 p-5 md:p-6 space-y-5"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-[19px] font-serif font-medium text-foreground tracking-tight">
            {viewMode === "month" ? model.monthLabel : "Progress"}
          </h2>
          {model.weeklyRhythmLine && viewMode === "week" && (
            <p className="text-xs text-muted">{model.weeklyRhythmLine}</p>
          )}
          {viewMode === "month" && model.distinctPracticeDays > 0 && (
            <p className="text-xs text-muted">
              {model.monthCells.filter((c) => c.status === "practised" || c.status === "partial").length}{" "}
              {model.monthCells.filter((c) => c.status === "practised" || c.status === "partial").length === 1
                ? "day"
                : "days"}{" "}
              in {model.monthLabel.split(" ")[0]}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {viewMode === "month" && (
            <div className="inline-flex items-center rounded-xl border border-border/70 bg-[var(--surface-subtle)]/70 p-0.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => onMonthOffsetChange(monthOffset - 1)}
                className="p-1.5 rounded-lg text-muted hover:text-foreground cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                aria-label="Next month"
                disabled={monthOffset >= 0}
                onClick={() => onMonthOffsetChange(Math.min(0, monthOffset + 1))}
                className="p-1.5 rounded-lg text-muted hover:text-foreground cursor-pointer disabled:opacity-30"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          <div
            className="inline-flex items-center rounded-xl border border-border/70 bg-[var(--surface-subtle)]/70 p-0.5 text-xs"
            role="group"
            aria-label="Garden time range"
          >
            <button
              type="button"
              aria-pressed={viewMode === "week"}
              onClick={() => onViewModeChange("week")}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                viewMode === "week"
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              7 days
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "month"}
              onClick={() => onViewModeChange("month")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                viewMode === "month"
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Calendar size={12} /> Month
            </button>
          </div>
        </div>
      </div>

      {/* 7-day weekly view */}
      {viewMode === "week" ? (
        <div className="grid grid-cols-7 gap-2" role="grid" aria-label="Weekly practice view">
          {model.weekCells.map((cell) => {
            const isSelected = selectedDayKey === cell.dateKey;
            return (
              <button
                key={cell.dateKey}
                type="button"
                aria-label={`${cell.weekdayFull} ${cell.dayNumber}: ${cellStatusAria(cell)}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setCorrectingId(null);
                  setSelectedDayKey((prev) => (prev === cell.dateKey ? null : cell.dateKey));
                }}
                className={`group flex flex-col items-center justify-between gap-2 rounded-2xl py-3 px-1.5 transition-all cursor-pointer border ${
                  isSelected
                    ? "border-accent bg-[var(--accent-soft)]/55"
                    : cell.isToday
                      ? "border-accent/45 bg-[var(--surface-subtle)]/80"
                      : cell.status === "practised" || cell.status === "partial"
                        ? "border-border/50 bg-[var(--sage-soft)]/45 hover:border-accent/35"
                        : cell.status === "future"
                          ? "border-transparent bg-[var(--surface-subtle)]/25 opacity-75"
                          : "border-transparent bg-[var(--surface-subtle)]/40 hover:border-border/70"
                }`}
              >
                <span
                  className={`text-[11px] font-medium tracking-wide ${
                    cell.isToday ? "text-accent font-semibold" : "text-muted"
                  }`}
                >
                  {cell.weekdayShort}
                </span>

                <span className="h-8 flex items-center justify-center">
                  {renderSymbol(cell)}
                </span>

                <span
                  className={`text-[11px] tabular-nums ${
                    cell.isToday ? "text-foreground font-semibold" : "text-muted/75"
                  }`}
                >
                  {cell.dayNumber}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <span key={d} className="text-[11px] font-medium text-muted/80 py-1">
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label="Monthly practice view">
            {Array.from({ length: model.monthLeadingEmpty }).map((_, idx) => (
              <div key={`pad-${idx}`} aria-hidden="true" className="h-12" />
            ))}
            {model.monthCells.map((cell) => {
              const isSelected = selectedDayKey === cell.dateKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  aria-label={`${cell.weekdayFull} ${cell.dayNumber}: ${cellStatusAria(cell)}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setCorrectingId(null);
                    setSelectedDayKey((prev) => (prev === cell.dateKey ? null : cell.dateKey));
                  }}
                  className={`flex flex-col items-center justify-center gap-0.5 h-13 rounded-xl transition-all cursor-pointer border ${
                    isSelected
                      ? "border-accent bg-[var(--accent-soft)]/55"
                      : cell.isToday
                        ? "border-accent/50 bg-[var(--surface-subtle)]/85"
                        : cell.status === "practised" || cell.status === "partial"
                          ? "border-border/45 bg-[var(--sage-soft)]/45 hover:border-accent/35"
                          : cell.status === "future"
                            ? "border-transparent bg-transparent opacity-50"
                            : "border-transparent bg-[var(--surface-subtle)]/30 hover:border-border/65"
                  }`}
                >
                  <span
                    className={`text-[10px] tabular-nums leading-none ${
                      cell.isToday ? "text-accent font-semibold" : "text-muted/75"
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                  <span className="h-5 flex items-center justify-center">
                    {renderSymbol(cell, true)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Calm Semantic Legend — every state visually distinct */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted pt-1">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true">{model.metaphor.bloomSymbol}</span> Completed
          </span>
          {!model.metaphor.isHealthRoutine && (
            <>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true">{model.metaphor.partialSymbol}</span> Partial
              </span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true">{model.metaphor.restSymbol}</span> Rest day
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="text-muted/90">{model.metaphor.notDoneSymbol}</span> Not done
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="text-amber-700/80 dark:text-amber-300/80">{model.metaphor.laterSymbol}</span> Later
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="font-bold">·</span> No entry
          </span>
        </div>
      </div>

      {/* Inline Day Inspector (includes correction for ambiguous historical rest/not-done events!) */}
      {selectedCell && (
        <div
          role="region"
          aria-label={`Details for ${formatInspectorDate(selectedCell.dateKey)}`}
          className="rounded-2xl bg-[var(--surface-subtle)]/75 border border-border/70 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="text-base">
                {selectedCell.status === "practised"
                  ? model.metaphor.bloomSymbol
                  : selectedCell.status === "partial"
                    ? model.metaphor.partialSymbol
                    : selectedCell.status === "rest"
                      ? model.metaphor.restSymbol
                      : selectedCell.status === "not_done"
                        ? model.metaphor.notDoneSymbol
                        : selectedCell.status === "later"
                          ? model.metaphor.laterSymbol
                          : "·"}
              </span>
              <p className="text-sm font-semibold text-foreground">
                {formatInspectorDate(selectedCell.dateKey)}
                {selectedCell.isToday ? " · Today" : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDayKey(null)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>

          {selectedCell.sessions.length > 0 ? (
            <div className="space-y-2">
              {selectedCell.sessions.map((s) => (
                <div
                  key={s.observationId}
                  className="rounded-xl bg-surface/85 border border-border/60 px-3.5 py-2.5 text-sm space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {s.isPartial ? "Partial session" : "Recorded session"}
                      {s.durationMinutes ? ` · ${s.durationMinutes} min` : ""}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      {formatSessionTime(s.occurredAt)}
                    </span>
                  </div>
                  {s.note && <p className="text-xs text-muted leading-relaxed">{s.note}</p>}
                  {s.isJournalDerived && s.quote && s.quote !== s.note && (
                    <blockquote className="text-xs text-muted/90 border-l-2 border-accent/50 pl-2.5 italic mt-1">
                      “{s.quote}”
                    </blockquote>
                  )}
                </div>
              ))}
            </div>
          ) : selectedCell.restEntries.length > 0 ? (
            <div className="space-y-2 text-sm text-muted">
              <div className="flex items-center justify-between gap-2">
                <p className="text-foreground/90 font-medium">Intentional rest day</p>
                {onCorrectEntry && (
                  <button
                    type="button"
                    onClick={() =>
                      setCorrectingId(
                        correctingId === selectedCell.restEntries[0].observationId
                          ? null
                          : selectedCell.restEntries[0].observationId,
                      )
                    }
                    className="text-xs text-accent hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>
              {selectedCell.restEntries[0].note && (
                <p className="text-xs">{selectedCell.restEntries[0].note}</p>
              )}
              {correctingId === selectedCell.restEntries[0].observationId && onCorrectEntry && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onCorrectEntry(selectedCell.restEntries[0].observationId, "not_done");
                      setCorrectingId(null);
                    }}
                    className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs hover:border-accent cursor-pointer"
                  >
                    Mark as not done
                  </button>
                  {SKIP_REASON_OPTIONS.filter((r) => r !== "Rest day").map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onCorrectEntry(selectedCell.restEntries[0].observationId, "not_done", reason);
                        setCorrectingId(null);
                      }}
                      className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs hover:border-accent cursor-pointer"
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : selectedCell.notDoneEntries.length > 0 ? (
            <div className="space-y-2 text-sm text-muted">
              <div className="flex items-center justify-between gap-2">
                <p className="text-foreground/90 font-medium">
                  No practice recorded
                  {selectedCell.notDoneEntries[0].reason
                    ? ` · ${selectedCell.notDoneEntries[0].reason}`
                    : ""}
                </p>
                {onCorrectEntry && (
                  <button
                    type="button"
                    onClick={() =>
                      setCorrectingId(
                        correctingId === selectedCell.notDoneEntries[0].observationId
                          ? null
                          : selectedCell.notDoneEntries[0].observationId,
                      )
                    }
                    className="text-xs text-accent hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>
              {correctingId === selectedCell.notDoneEntries[0].observationId && onCorrectEntry && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {SKIP_REASON_OPTIONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onCorrectEntry(
                          selectedCell.notDoneEntries[0].observationId,
                          reason === "Rest day" ? "intentional_rest" : "not_done",
                          reason === "Rest day" ? undefined : reason,
                        );
                        setCorrectingId(null);
                      }}
                      className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs hover:border-accent cursor-pointer"
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : selectedCell.laterEntries.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">Deferred until later on this day.</p>
              {onLogForDay && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onLogForDay(selectedCell.dateKey, "completed")}
                  className="inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                >
                  <Plus size={12} /> Log session
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">
                {selectedCell.isFuture
                  ? "This day hasn't arrived yet."
                  : "No recorded entry for this day."}
              </p>
              {!selectedCell.isFuture && onLogForDay && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onLogForDay(selectedCell.dateKey, "completed")}
                    className="inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    <Plus size={12} /> Log session
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onLogForDay(selectedCell.dateKey, "not_done")}
                    className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
                  >
                    Not done
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedCell.reflections.length > 0 && (
            <div className="pt-1 border-t border-border/50 space-y-1">
              {selectedCell.reflections.map((r) => (
                <p key={r.observationId} className="text-xs text-muted">
                  {r.summary}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
