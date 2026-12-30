"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  Clock,
  Loader2,
  Moon,
  Pause,
  Play,
  Plus,
  Send,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import {
  formatSlotTime,
  sanitizeClockSlots,
  type DailyReminderSummary,
  type LockScreenDetail,
  type QuietHours,
} from "@/lib/reminders";
import {
  enableWebPushAlerts,
  getPushClientStatus,
  sendTestPushNotification,
  type PushClientStatus,
} from "@/lib/push-client";

const REUSABLE_PRESET_WINDOWS: Array<{ label: string; slots: string[] }> = [
  { label: "Morning · Afternoon · Evening", slots: ["09:00", "14:00", "19:00"] },
  { label: "Morning · Evening", slots: ["09:00", "19:00"] },
  { label: "Morning only", slots: ["09:00"] },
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
  const initialSlots = (() => {
    if (summary.schedule?.slots && summary.schedule.slots.length > 0) {
      return [...summary.schedule.slots];
    }
    if (targetCount === 3) return ["09:00", "14:00", "19:00"];
    if (targetCount === 2) return ["09:00", "19:00"];
    return ["09:00"];
  })();

  const [slots, setSlots] = useState<string[]>(initialSlots);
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

  async function saveSchedule() {
    const clean = sanitizeClockSlots(slots);
    if (!clean.length) {
      setError("Pick at least one valid reminder time.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const quietHours: QuietHours | null = quietEnabled ? { start: quietStart, end: quietEnd } : null;
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_schedule",
          activityId: summary.activityId,
          status: "active",
          timesPerDay: targetCount || clean.length,
          frequencyLabel:
            summary.frequencyLabel ||
            (clean.length >= 2 ? `${clean.length} times a day` : "Daily"),
          slots: clean,
          timezone,
          lockScreenDetail,
          quietHours,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save reminder schedule.");
      const formatted = clean.map(formatSlotTime).join(", ");
      const channelNote =
        json.channel === "web_push" ? "Push & in-app" : "In August only · No phone alert";
      onSaved(
        `Reminders set for ${formatted} (${timezone} · ${channelNote}).`,
        typeof json.changeId === "string" ? json.changeId : undefined,
      );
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
          ? "Phone/browser push alerts enabled for this device."
          : res.error || "Could not enable push alerts.",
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
      aria-label={`Reminders for ${summary.activityName}`}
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
              <Bell size={12} /> Reminder times
            </p>
            <h2 className="text-xl font-serif font-medium text-foreground">
              {summary.activityName}
            </h2>
            <p className="text-xs text-muted">
              {summary.frequencyLabel ? `${summary.frequencyLabel} · ` : ""}
              Timezone: {timezone}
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

        {/* Quick reusable reminder windows */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted">Quick windows</p>
          <div className="flex flex-wrap gap-1.5">
            {reusable.map((win) => (
              <button
                key={win.label}
                type="button"
                onClick={() => setSlots([...win.slots])}
                className="min-h-[36px] rounded-xl border border-border bg-[var(--surface-subtle)]/75 px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
              >
                {win.slots.map(formatSlotTime).join(" · ")}
              </button>
            ))}
          </div>
        </div>

        {/* Editable time slots in one compact sheet */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-foreground">
              Chosen times ({slots.length})
            </label>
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
          <div className="space-y-2">
            {slots.map((slot, idx) => (
              <div key={`slot-${idx}`} className="flex items-center gap-2">
                <div className="flex items-center gap-2 flex-1 rounded-xl border border-border bg-background px-3 py-2">
                  <Clock size={14} className="text-muted shrink-0" />
                  <input
                    type="time"
                    aria-label={`Reminder time ${idx + 1}`}
                    value={slot}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSlots((prev) => prev.map((s, i) => (i === idx ? val : s)));
                    }}
                    className="flex-1 bg-transparent text-sm text-foreground outline-none min-h-[28px]"
                  />
                  <span className="text-xs text-muted">{formatSlotTime(slot)}</span>
                </div>
                {slots.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove time ${idx + 1}`}
                    onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Quiet hours & Lock-screen privacy */}
        <div className="rounded-2xl border border-border/75 bg-[var(--surface-subtle)]/45 p-3.5 space-y-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Moon size={13} className="text-muted" /> Quiet hours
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
                className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground"
              />
              <span className="text-muted">to</span>
              <input
                type="time"
                aria-label="Quiet hours end"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground"
              />
            </div>
          )}

          <label className="flex items-start gap-2 pt-1.5 border-t border-border/60 cursor-pointer">
            <input
              type="checkbox"
              checked={lockScreenDetail === "detailed"}
              onChange={(e) => setLockScreenDetail(e.target.checked ? "detailed" : "minimal")}
              className="mt-0.5"
            />
            <span className="text-muted leading-snug">
              Show activity name on lock screen (off by default — sends “August · You have a reminder”)
            </span>
          </label>
        </div>

        {/* Honest delivery channel & Web Push control */}
        <div className="rounded-2xl border border-border/75 bg-background/70 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Smartphone size={13} className="text-accent" />
              {pushStatus?.subscribed ? "Phone & browser push active" : "In August only · No phone alert"}
            </span>
          </div>

          {pushStatus?.state === "ios_install_required" && (
            <p className="text-muted leading-relaxed">
              On iPhone/iPad: tap Safari&apos;s Share button, choose <strong>Add to Home Screen</strong>, then open August from your Home Screen to enable phone alerts.
            </p>
          )}
          {pushStatus?.state === "denied" && (
            <p className="text-muted leading-relaxed">
              Notifications are blocked in your browser settings. Allow notifications for this site to receive alerts while August is closed.
            </p>
          )}
          {pushStatus?.state === "unconfigured" && (
            <p className="text-muted leading-relaxed">
              Server Web Push keys are not configured yet. Your schedule still surfaces due reminders in August.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {!pushStatus?.subscribed && pushStatus?.state === "supported" && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleEnablePush()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-accent cursor-pointer"
              >
                {pushBusy ? <Loader2 size={12} className="animate-spin" /> : <Bell size={12} />}
                Enable phone/browser alerts
              </button>
            )}
            {pushStatus?.subscribed && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleTestPush()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer"
              >
                {pushBusy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                Send test notification
              </button>
            )}
          </div>
          {pushMsg && <p role="status" className="text-xs text-accent font-medium">{pushMsg}</p>}
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
            {error}
          </p>
        )}

        {/* Primary save + schedule lifecycle actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveSchedule()}
            className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            Save reminder times
          </button>
        </div>

        {summary.schedule && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-xs">
            {summary.schedule.status === "active" ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusAction("pause_today")}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 font-medium text-foreground hover:border-accent/45 cursor-pointer"
                >
                  <Pause size={12} /> Pause today
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusAction("pause")}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 font-medium text-muted hover:text-foreground cursor-pointer"
                >
                  Pause all
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatusAction("resume")}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-accent/40 bg-[var(--accent-soft)] px-3 py-1.5 font-medium text-accent cursor-pointer"
              >
                <Play size={12} /> Resume reminders
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStatusAction("stop")}
              className="ml-auto min-h-[38px] inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-medium text-muted hover:text-rose-600 cursor-pointer"
            >
              <BellOff size={12} /> Stop reminders
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
