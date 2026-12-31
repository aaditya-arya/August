"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Moon,
  Pause,
  Play,
  Plus,
  Send,
  Smartphone,
  Sun,
  Sunrise,
  Trash2,
  X,
} from "lucide-react";
import {
  formatSlotTime,
  localDateKeyInTz,
  sanitizeClockSlots,
  type DailyReminderSummary,
  type LockScreenDetail,
  type QuietHours,
} from "@/lib/reminders";
import {
  DAY_PART_ORDER,
  formatDayPart,
  formatDayPartsList,
  parseDayPartTiming,
  resolveDateKeyFromOffset,
  sanitizeDayParts,
  type DayPart,
} from "@/lib/day-parts";
import {
  enableWebPushAlerts,
  getDeviceInAppOnlyLabel,
  getPushClientStatus,
  sendTestPushNotification,
  type PushClientStatus,
} from "@/lib/push-client";

const REUSABLE_PRESET_WINDOWS: Array<{ label: string; slots: string[] }> = [
  { label: "9 am · 2 pm · 7 pm", slots: ["09:00", "14:00", "19:00"] },
  { label: "9 am · 7 pm", slots: ["09:00", "19:00"] },
  { label: "9 am", slots: ["09:00"] },
];

export function ReminderSheet({
  summary,
  existingReusableWindows = [],
  onSaved,
  onClose,
}: {
  summary: DailyReminderSummary;
  existingReusableWindows?: Array<{ label: string; slots: string[] }>;
  onSaved: (noticeText: string, undoChangeId?: string) => void;
  onClose: () => void;
}) {
  const targetCount = summary.timesPerDay && summary.timesPerDay >= 1 ? summary.timesPerDay : null;
  const hasExistingExact = Boolean(summary.schedule?.slots && summary.schedule.slots.length > 0);

  const [selectedDayParts, setSelectedDayParts] = useState<DayPart[]>(() =>
    sanitizeDayParts(summary.dayParts?.length ? summary.dayParts : summary.schedule?.dayParts),
  );
  const [naturalInput, setNaturalInput] = useState("");
  const [exactOpen, setExactOpen] = useState<boolean>(hasExistingExact);
  const [slots, setSlots] = useState<string[]>(() =>
    hasExistingExact ? [...(summary.schedule?.slots || [])] : [],
  );
  const [lockScreenDetail, setLockScreenDetail] = useState<LockScreenDetail>(
    summary.schedule?.lockScreenDetail || "minimal",
  );
  const [quietEnabled, setQuietEnabled] = useState<boolean>(Boolean(summary.schedule?.quietHours));
  const [quietStart, setQuietStart] = useState<string>(summary.schedule?.quietHours?.start || "22:00");
  const [quietEnd, setQuietEnd] = useState<string>(summary.schedule?.quietHours?.end || "07:00");
  const [busy, setBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushClientStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPushClientStatus().then((st) => {
      if (active) setPushStatus(st);
    });
    return () => {
      active = false;
    };
  }, []);

  const timezone = summary.timezone || "UTC";
  const inAppFallbackLabel = pushStatus?.channelLabel || getDeviceInAppOnlyLabel();

  function toggleDayPart(part: DayPart) {
    setSelectedDayParts((prev) =>
      prev.includes(part)
        ? prev.filter((p) => p !== part)
        : DAY_PART_ORDER.filter((p) => p === part || prev.includes(p)),
    );
    setError(null);
  }

  function applyNaturalLanguage(raw: string) {
    setNaturalInput(raw);
    const parsed = parseDayPartTiming(raw, { isEstablishedRoutine: Boolean(targetCount || summary.frequencyLabel) });
    if (parsed.parts.length > 0 && (parsed.action === "set_recurring" || parsed.action === "set_single_date")) {
      setSelectedDayParts(parsed.parts);
    }
    if (parsed.exactSlots.length > 0) {
      setSlots(parsed.exactSlots);
      setExactOpen(true);
    }
  }

  async function saveSchedule() {
    let nextDayParts = sanitizeDayParts(selectedDayParts);
    let nextSlots = exactOpen ? sanitizeClockSlots(slots) : [];
    let dayPartDate: string | null = null;

    if (naturalInput.trim()) {
      const parsed = parseDayPartTiming(naturalInput, {
        isEstablishedRoutine: Boolean(targetCount || summary.frequencyLabel),
      });
      if (parsed.exactSlots.length > 0) {
        nextSlots = sanitizeClockSlots([...nextSlots, ...parsed.exactSlots]);
      }
      if (parsed.parts.length > 0 && (parsed.action === "set_recurring" || parsed.action === "set_single_date")) {
        nextDayParts = sanitizeDayParts(parsed.parts);
        if (parsed.action === "set_single_date") {
          const todayDk = localDateKeyInTz(new Date(), timezone);
          dayPartDate = resolveDateKeyFromOffset(todayDk, parsed.targetDateOffsetDays);
        }
      }
    }

    if (nextDayParts.length === 0 && nextSlots.length === 0) {
      setError("Pick Morning, Afternoon, Night, or set an exact time.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const quietHours: QuietHours | null = quietEnabled ? { start: quietStart, end: quietEnd } : null;
      const effectiveCount = nextSlots.length || nextDayParts.length;
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_schedule",
          activityId: summary.activityId,
          status: "active",
          timesPerDay: targetCount || effectiveCount,
          frequencyLabel:
            summary.frequencyLabel ||
            (effectiveCount >= 2 ? `${effectiveCount} times a day` : "Daily"),
          slots: nextSlots,
          dayParts: nextDayParts,
          dayPartDate,
          timezone,
          lockScreenDetail,
          quietHours,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save timing preference.");

      if (nextSlots.length > 0) {
        const formatted = nextSlots.map(formatSlotTime).join(", ");
        const channelNote =
          json.channel === "web_push" ? "Push & in-app" : inAppFallbackLabel;
        onSaved(
          `Reminders set for ${formatted} (${timezone} · ${channelNote}).`,
          typeof json.changeId === "string" ? json.changeId : undefined,
        );
      } else {
        const partsLabel = formatDayPartsList(nextDayParts);
        onSaved(
          `${partsLabel} saved · No timed alert set.`,
          typeof json.changeId === "string" ? json.changeId : undefined,
        );
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save reminder.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusAction(action: "pause" | "pause_today" | "resume" | "stop") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          activityId: summary.activityId,
          timezone,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update reminder state.");
      const msg =
        action === "stop"
          ? "Reminders stopped — your notes and history stay intact."
          : action === "pause_today"
            ? "Paused remaining reminders for today."
            : action === "pause"
              ? "Reminders paused."
              : "Reminders resumed.";
      onSaved(msg, typeof json.changeId === "string" ? json.changeId : undefined);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update reminder.");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnablePush() {
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await enableWebPushAlerts();
      setPushStatus(res.status);
      setPushMsg(
        res.ok
          ? "Browser/desktop alerts enabled for this device."
          : res.error || "Could not enable alerts on this device.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function handleTestPush() {
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await sendTestPushNotification();
      setPushMsg(res.message);
    } finally {
      setPushBusy(false);
    }
  }

  const reusable = [...existingReusableWindows, ...REUSABLE_PRESET_WINDOWS].slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Timing & reminders for ${summary.activityName}`}
      data-testid="reminder-sheet"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent flex items-center gap-1.5">
              <Bell size={12} /> Timing &amp; reminders
            </p>
            <h2 className="text-xl font-serif font-medium text-foreground">
              {summary.activityName}
            </h2>
            <p className="text-xs text-muted">
              {summary.frequencyLabel ? `${summary.frequencyLabel} · ` : ""}
              {timezone}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close reminder sheet"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Default V2.1 broad timing selector: Morning, Afternoon, Night */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-foreground">Part of the day</p>
            {targetCount === 3 && selectedDayParts.length < 3 && (
              <button
                type="button"
                onClick={() => setSelectedDayParts(["morning", "afternoon", "night"])}
                className="text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                Select all three
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Part of the day">
            {DAY_PART_ORDER.map((part) => {
              const active = selectedDayParts.includes(part);
              const Icon = part === "morning" ? Sunrise : part === "afternoon" ? Sun : Moon;
              return (
                <button
                  key={part}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDayPart(part)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "border-accent bg-[var(--accent-soft)] text-accent"
                      : "border-border bg-background text-foreground hover:border-accent/45"
                  }`}
                >
                  <Icon size={15} />
                  <span>{formatDayPart(part)}</span>
                </button>
              );
            })}
          </div>
          {selectedDayParts.length > 0 && (!exactOpen || slots.length === 0) && (
            <p className="text-[11px] text-muted">
              {formatDayPartsList(selectedDayParts)} · No timed alert set (no arbitrary clock times invented).
            </p>
          )}
        </div>

        {/* Natural-language alternative (English & Hinglish) */}
        <div className="space-y-1">
          <label htmlFor="natural-timing-input" className="text-xs font-medium text-muted block">
            Or type in your own words
          </label>
          <input
            id="natural-timing-input"
            type="text"
            value={naturalInput}
            onChange={(e) => applyNaturalLanguage(e.target.value)}
            placeholder="e.g. subah aur raat, kal subah, or roz 7 pm"
            className="w-full min-h-[44px] rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/75 focus:border-accent outline-none"
          />
        </div>

        {/* Optional deliberate exact clock times */}
        <div className="rounded-2xl border border-border/75 bg-background/60 p-3 space-y-2.5">
          <button
            type="button"
            aria-expanded={exactOpen}
            onClick={() => {
              setExactOpen((v) => {
                const next = !v;
                if (next && slots.length === 0) {
                  setSlots(
                    targetCount === 3
                      ? ["09:00", "14:00", "19:00"]
                      : targetCount === 2
                        ? ["09:00", "19:00"]
                        : ["09:00"],
                  );
                }
                return next;
              });
            }}
            className="w-full min-h-[36px] flex items-center justify-between gap-2 text-xs font-semibold text-foreground cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} className="text-accent" />
              Set exact clock times (optional)
            </span>
            {exactOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {exactOpen && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {reusable.map((win) => (
                  <button
                    key={win.label}
                    type="button"
                    onClick={() => setSlots([...win.slots])}
                    className="min-h-[34px] rounded-xl border border-border bg-[var(--surface-subtle)]/75 px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                  >
                    {win.slots.map(formatSlotTime).join(" · ")}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted">Chosen times ({slots.length})</span>
                  {slots.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setSlots((prev) => [...prev, "19:00"])}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                    >
                      <Plus size={12} /> Add time
                    </button>
                  )}
                </div>
                {slots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1 flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5">
                      <Clock size={14} className="text-muted shrink-0" />
                      <input
                        type="time"
                        aria-label={`Reminder time ${idx + 1}`}
                        value={slot}
                        onChange={(e) => {
                          const next = [...slots];
                          next[idx] = e.target.value;
                          setSlots(next);
                        }}
                        className="flex-1 bg-transparent text-sm font-medium text-foreground outline-none min-h-[36px]"
                      />
                      <span className="text-xs text-muted">{formatSlotTime(slot)}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove time ${idx + 1}`}
                      onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Lock screen & quiet hours only relevant for timed alerts */}
              <div className="space-y-2 pt-2 border-t border-border/60 text-xs">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-foreground">Minimal lock-screen text (“August · You have a reminder”)</span>
                  <input
                    type="checkbox"
                    checked={lockScreenDetail === "minimal"}
                    onChange={(e) => setLockScreenDetail(e.target.checked ? "minimal" : "detailed")}
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <Moon size={12} className="text-muted" /> Quiet hours
                  </span>
                  <input
                    type="checkbox"
                    checked={quietEnabled}
                    onChange={(e) => setQuietEnabled(e.target.checked)}
                  />
                </label>
                {quietEnabled && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="time"
                      aria-label="Quiet hours start"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                      className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground min-h-[36px]"
                    />
                    <span className="text-muted">to</span>
                    <input
                      type="time"
                      aria-label="Quiet hours end"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                      className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground min-h-[36px]"
                    />
                  </div>
                )}
              </div>

              {/* Honest device delivery channel */}
              <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground inline-flex items-center gap-1.5">
                    <Smartphone size={13} className="text-accent" />
                    {inAppFallbackLabel}
                  </span>
                </div>
                {pushStatus?.state === "ios_install_required" && (
                  <p className="text-muted leading-relaxed">
                    On iPhone/iPad: tap Share → Add to Home Screen, then open August from the Home Screen to enable alerts.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {pushStatus?.state === "supported" && !pushStatus.subscribed && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleEnablePush()}
                      className="min-h-[36px] rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                    >
                      {pushBusy ? "Enabling…" : "Enable browser alerts"}
                    </button>
                  )}
                  {pushStatus?.subscribed && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleTestPush()}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
                    >
                      <Send size={12} /> Send test notification
                    </button>
                  )}
                </div>
                {pushMsg && <p className="text-accent font-medium">{pushMsg}</p>}
              </div>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 font-medium">
            {error}
          </p>
        )}

        {/* Primary save button */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveSchedule()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white dark:text-background disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {exactOpen && slots.length > 0 ? "Save reminder times" : "Save timing"}
          </button>
        </div>

        {/* Pause / Resume / Stop controls when a schedule exists */}
        {summary.schedule && (
          <div className="pt-2 border-t border-border/70 flex flex-wrap items-center gap-2 text-xs">
            {summary.schedule.status === "active" ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusAction("pause_today")}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/50 cursor-pointer"
                >
                  <Pause size={12} /> Pause today
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusAction("pause")}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/50 cursor-pointer"
                >
                  <Pause size={12} /> Pause
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatusAction("resume")}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/50 cursor-pointer"
              >
                <Play size={12} /> Resume
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStatusAction("stop")}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-rose-500/35 px-3 py-1.5 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer ml-auto"
            >
              <BellOff size={12} /> Stop reminders
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
