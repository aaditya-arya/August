"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  Link2,
  Pause,
  Play,
  Plus,
  Quote,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import type { ActivityRecord } from "@august/shared";
import { runUniverseAction, notifyUniverseUpdated } from "@/lib/use-activity-hub";
import type { JournalTask } from "@/lib/tasks";
import type { ResolvedWorkspaceIdentity } from "@/lib/workspace-identity";
import { projectActivityState } from "@/lib/activity-projection";
import { sanitizeHttpUrl } from "@/lib/semantic-contract";
import { WorkspaceIcon } from "./WorkspaceIcon";
import {
  resolveWorkspaceMotif,
  WorkspaceArtCover,
  WorkspaceArtPicker,
} from "./WorkspaceArt";

function formatDueDetails(dueAt: string | null | undefined): {
  label: string;
  isPast: boolean;
} | null {
  if (!dueAt) return null;
  const parsed = Date.parse(dueAt);
  if (!Number.isFinite(parsed)) return null;
  const dueDate = new Date(parsed);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDue = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
  const diffDays = Math.round((startDue - startToday) / 86_400_000);
  const formatted = format(dueDate, "d MMM");
  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return {
      label: `Due date passed (${formatted} · ${overdue} ${overdue === 1 ? "day" : "days"} ago)`,
      isPast: true,
    };
  }
  if (diffDays === 0) return { label: `Due today (${formatted})`, isPast: false };
  if (diffDays === 1) return { label: `Due tomorrow (${formatted})`, isPast: false };
  return { label: `Due ${formatted} · ${diffDays} days remaining`, isPast: false };
}

function defaultPlanDateTimeLocal(): string {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

type TimerPersist = {
  startedAt: number | null;
  elapsedSec: number;
  running: boolean;
};

export function ResponsibilityWorkspace({
  activity,
  linkedTasks,
  resolvedIdentity,
  onRefresh,
  onTaskToggle,
}: {
  activity: ActivityRecord;
  linkedTasks: JournalTask[];
  resolvedIdentity?: ResolvedWorkspaceIdentity;
  onRefresh: () => void;
  onTaskToggle: (taskId: string, patch: Partial<JournalTask>) => Promise<void>;
}) {
  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  const projection = useMemo(
    () => projectActivityState(activity, { linkedTasks, timezone }),
    [activity, linkedTasks, timezone],
  );

  const primaryTask = linkedTasks[0] || null;
  const due = formatDueDetails(projection.dueAt);
  const activePrereq = projection.openPrerequisite || projection.confirmedPrerequisite;

  const [busy, setBusy] = useState(false);
  const [activePanel, setActivePanel] = useState<"none" | "prereq" | "plan" | "focus" | "link">(
    () => (projection.openPrerequisite ? "prereq" : "none"),
  );
  const [choiceInput, setChoiceInput] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);
  const [morePrereqActions, setMorePrereqActions] = useState(false);
  const [planStart, setPlanStart] = useState(() =>
    projection.plannedBlock
      ? format(new Date(projection.plannedBlock.startIso), "yyyy-MM-dd'T'HH:mm")
      : defaultPlanDateTimeLocal(),
  );
  const [planDuration, setPlanDuration] = useState(() =>
    String(projection.plannedBlock?.durationMinutes || projection.effortEstimateMinutes || 60),
  );
  const [planNote, setPlanNote] = useState(() => projection.plannedBlock?.note || "");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [partialNote, setPartialNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [notice, setNotice] = useState<{ text: string; undoChangeId?: string; undoCompletion?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Persisted optional focus timer (pause/resume/discard — NEVER auto-completes or converts to %!)
  const timerKey = `august-focus-timer:${activity.id}`;
  const [timer, setTimer] = useState<TimerPersist>(() => {
    if (typeof window === "undefined") return { startedAt: null, elapsedSec: 0, running: false };
    try {
      const saved = JSON.parse(localStorage.getItem(timerKey) || "null");
      if (saved && typeof saved.elapsedSec === "number") return saved;
    } catch {}
    return { startedAt: null, elapsedSec: 0, running: false };
  });
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(timerKey, JSON.stringify(timer));
    } catch {}
  }, [timer, timerKey]);

  useEffect(() => {
    if (!timer.running) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timer.running]);

  const displaySec =
    timer.running && timer.startedAt
      ? timer.elapsedSec + Math.max(0, Math.floor((nowTick - timer.startedAt) / 1000))
      : timer.elapsedSec;

  const originalEntry =
    activity.history.find((h) => !h.quickActionId && !h.quickActionLabel && h.source.quote?.trim()) ||
    activity.history[0] ||
    null;

  const cleanHistory = activity.history.filter(
    (h) =>
      !(
        h.quickActionLabel &&
        /\b(practised|practiced|rest day|not today|later)\b/i.test(h.quickActionLabel)
      ),
  );

  async function savePrereqDecision(payload: {
    prereqId: string;
    label: string;
    kind: "decision" | "artifact" | "action";
    status: "open" | "confirmed" | "removed" | "reopened";
    value?: string;
    candidates?: string[];
  }, successText: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await runUniverseAction(
        "prereq_decision",
        activity.id,
        JSON.stringify({ ...payload, confirmedAt: new Date().toISOString() }),
      );
      if (res?.error) throw new Error(res.error);
      notifyUniverseUpdated();
      setNotice({ text: successText, undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined });
      if (payload.status === "confirmed" || payload.status === "removed") {
        setChoiceInput("");
        setActivePanel("none");
      }
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your decision. Your input is preserved.");
    } finally {
      setBusy(false);
    }
  }

  async function savePlanBlock(cancelled = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const dur = Math.max(5, Math.min(720, Number(planDuration) || projection.effortEstimateMinutes || 60));
      const startIso = cancelled ? new Date().toISOString() : new Date(planStart).toISOString();
      const res = await runUniverseAction(
        "plan_block",
        activity.id,
        JSON.stringify(
          cancelled
            ? { cancelled: true, confirmedAt: new Date().toISOString() }
            : {
                startIso,
                durationMinutes: dur,
                note: planNote.trim() || undefined,
                confirmedAt: new Date().toISOString(),
              },
        ),
      );
      if (res?.error) throw new Error(res.error);
      notifyUniverseUpdated();
      setNotice({
        text: cancelled ? "Planned time removed." : `Planned ${dur} min in August.`,
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      setActivePanel("none");
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save planned time.");
    } finally {
      setBusy(false);
    }
  }

  async function savePartialWork() {
    if (busy) return;
    const mins = displaySec >= 60 ? Math.round(displaySec / 60) : null;
    const detailText =
      partialNote.trim() ||
      (mins ? `Worked ${mins} min — still in progress` : "Worked on this — still in progress");
    setBusy(true);
    setError(null);
    try {
      const res = await runUniverseAction(
        "partial_work",
        activity.id,
        JSON.stringify({
          id: `pw-${Date.now()}`,
          durationMinutes: mins,
          detail: detailText,
          occurredAt: new Date().toISOString(),
        }),
      );
      if (res?.error) throw new Error(res.error);
      setTimer({ startedAt: null, elapsedSec: 0, running: false });
      setPartialNote("");
      setActivePanel("none");
      notifyUniverseUpdated();
      setNotice({
        text: "Partial work recorded (estimate unchanged).",
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record partial work.");
    } finally {
      setBusy(false);
    }
  }

  async function saveLink(nextLinks: Array<{ id: string; label: string; url: string }>, msg: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await runUniverseAction("activity_links", activity.id, JSON.stringify(nextLinks));
      if (res?.error) throw new Error(res.error);
      notifyUniverseUpdated();
      setLinkUrl("");
      setLinkLabel("");
      setActivePanel("none");
      setNotice({ text: msg, undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined });
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save link.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleComplete(nextDone: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (primaryTask) {
        await onTaskToggle(primaryTask.id, { completed: nextDone });
      }
      await runUniverseAction(
        nextDone ? "conclude" : "resume",
        activity.id,
        nextDone ? "conclude" : "resume",
      );
      setTimer({ startedAt: null, elapsedSec: 0, running: false });
      notifyUniverseUpdated();
      setNotice({
        text: nextDone ? "Marked complete." : "Restored to open.",
        undoCompletion: nextDone,
      });
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update completion state.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    if (busy || !notice) return;
    setBusy(true);
    setError(null);
    try {
      if (notice.undoCompletion) {
        if (primaryTask) {
          await onTaskToggle(primaryTask.id, { completed: false });
        }
        await runUniverseAction("resume", activity.id, "resume");
      } else if (notice.undoChangeId) {
        const res = await runUniverseAction("undo_change", notice.undoChangeId, "undo");
        if (res?.error) throw new Error(res.error);
      }
      notifyUniverseUpdated();
      setNotice(null);
      onRefresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Undo failed — showing the true saved state. You can retry or edit directly.",
      );
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function copyChosenValue(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  const mm = String(Math.floor(displaySec / 60)).padStart(2, "0");
  const ss = String(displaySec % 60).padStart(2, "0");

  return (
    <div
      data-testid="responsibility-workspace"
      className="mx-auto w-full max-w-[800px] px-5 py-6 md:px-10 md:py-9 space-y-7"
    >
      <div className="flex items-center justify-between gap-4 text-xs text-muted">
        <Link href="/" className="inline-flex items-center gap-1 hover:text-accent transition-colors">
          <ArrowLeft size={13} /> Home
        </Link>
        <Link href="/tasks" className="hover:text-accent transition-colors">
          All tasks →
        </Link>
      </div>

      <div className="relative">
        <WorkspaceArtCover
          motif={resolveWorkspaceMotif({
            id: activity.id,
            layout: "responsibility",
            objectiveHint: activity.objectiveHint,
            name: activity.name,
            kind: activity.kind,
            coverTheme: activity.coverTheme,
          })}
          hidden={activity.coverTheme === "none"}
        />
        <div className={activity.coverTheme === "none" ? "" : "absolute left-4 bottom-3 z-20"}>
          <WorkspaceArtPicker
            activityName={projection.title}
            currentMotif={resolveWorkspaceMotif({
              id: activity.id,
              layout: "responsibility",
              objectiveHint: activity.objectiveHint,
              name: activity.name,
              kind: activity.kind,
              coverTheme: activity.coverTheme,
            })}
            coverTheme={activity.coverTheme}
            onChangeCoverTheme={async (next) => {
              await runUniverseAction("activity_meta", activity.id, JSON.stringify({ coverTheme: next }));
              onRefresh();
            }}
            trigger={
              <span className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-surface/90 backdrop-blur-sm border border-border/75 px-3 py-1 text-xs font-medium text-foreground hover:border-accent/50 shadow-xs">
                {activity.coverTheme === "none" ? "+ Add artwork" : "Change artwork"}
              </span>
            }
          />
        </div>
      </div>

      {/* Header */}
      <header className="space-y-3">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface">
            <WorkspaceIcon activity={activity} resolved={resolvedIdentity} size={22} />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {projection.priority === "high" && !projection.isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                  <Flag size={10} /> Priority
                </span>
              )}
              {due && !projection.isCompleted && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    due.isPast ? "text-amber-700 dark:text-amber-400" : "text-muted"
                  }`}
                >
                  <Calendar size={12} /> {due.label}
                  {projection.effortEstimateMinutes === 60
                    ? " · Allow 1 hour"
                    : projection.effortEstimateLabel
                      ? ` · ${projection.effortEstimateLabel}`
                      : ""}
                </span>
              )}
              {projection.isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Completed
                </span>
              )}
            </div>
            <h1 className="text-3xl md:text-[36px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
              {projection.title}
            </h1>
          </div>
        </div>
      </header>

      {/* Feedback & Error Banners */}
      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={14} /> {notice.text}
          </span>
          <div className="flex items-center gap-3 text-xs">
            {(notice.undoChangeId || notice.undoCompletion) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUndo()}
                className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
              >
                <Undo2 size={12} /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Connected Prerequisite Path (only shown when prerequisites exist — NO fake 50%!) */}
      {activePrereq && (
        <section
          aria-label="Step path"
          data-testid="connected-prereq-path"
          className="rounded-3xl border border-border/80 bg-surface p-5 space-y-4 shadow-[var(--paper-shadow)]"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Node 1: Prerequisite */}
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === "prereq" ? "none" : "prereq")}
              data-testid="path-node-prereq"
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activePrereq.status === "confirmed"
                  ? "border-accent/40 bg-[var(--accent-soft)]/50 text-foreground"
                  : "border-accent bg-accent/10 text-accent"
              }`}
            >
              {activePrereq.status === "confirmed" ? (
                <CheckCircle2 size={15} className="text-accent shrink-0" />
              ) : (
                <Circle size={15} className="text-accent shrink-0" />
              )}
              <span>
                {activePrereq.status === "confirmed" && activePrereq.value
                  ? activePrereq.value
                  : activePrereq.label}
              </span>
            </button>

            <span aria-hidden="true" className="text-muted text-sm">
              ───→
            </span>

            {/* Node 2: Main goal */}
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === "focus" ? "none" : "focus")}
              data-testid="path-node-main"
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                projection.isCompleted
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : activePrereq.status === "confirmed"
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border bg-[var(--surface-subtle)]/60 text-muted"
              }`}
            >
              {projection.isCompleted ? (
                <CheckCircle2 size={15} />
              ) : (
                <Circle size={15} />
              )}
              <span>{/\bform\b/i.test(projection.title) ? "Fill form" : projection.title}</span>
            </button>

            {/* Easy copy button once a title/value is chosen */}
            {activePrereq.status === "confirmed" && activePrereq.value && (
              <button
                type="button"
                onClick={() => void copyChosenValue(activePrereq.value!)}
                className="ml-auto inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer"
              >
                {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
                {copied ? "Copied" : "Copy title"}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Primary Situation & Action Card */}
      <section
        aria-label="Current situation"
        className="rounded-3xl border border-border/80 bg-surface p-5 md:p-6 shadow-[var(--paper-shadow)] space-y-4"
      >
        <div className="space-y-1">
          <h2 className="text-xl font-serif font-medium text-foreground">
            {projection.headline}
          </h2>
          {projection.subline && !due && (
            <p className="text-sm text-muted leading-relaxed">{projection.subline}</p>
          )}
        </div>

        {/* Action buttons derived strictly from current evidence */}
        {!projection.isCompleted ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {projection.primaryAction.id === "resolve_prerequisite" && activePrereq && activePanel !== "prereq" && (
              <button
                type="button"
                onClick={() => setActivePanel("prereq")}
                className="min-h-[44px] rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
              >
                {projection.primaryAction.label}
              </button>
            )}

            {projection.primaryAction.id === "open_resource" && projection.primaryAction.url && (
              <a
                href={projection.primaryAction.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95"
              >
                {projection.primaryAction.label} <ExternalLink size={13} />
              </a>
            )}

            {(projection.primaryAction.id === "start_focus" ||
              projection.primaryAction.id === "resume_partial") && (
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === "focus" ? "none" : "focus")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
              >
                <Play size={13} /> {projection.primaryAction.label}
              </button>
            )}

            {(projection.primaryAction.id === "mark_complete" ||
              projection.primaryAction.id === "submit_goal") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleComplete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={14} /> {projection.primaryAction.label}
              </button>
            )}

            {/* Secondary action */}
            {projection.secondaryAction?.id === "plan_time" && (
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === "plan" ? "none" : "plan")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:border-accent/45 cursor-pointer"
              >
                <Clock size={14} /> {projection.secondaryAction.label}
              </button>
            )}

            {projection.secondaryAction?.id === "start_focus" && (
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === "focus" ? "none" : "focus")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:border-accent/45 cursor-pointer"
              >
                <Play size={13} /> Start focus
              </button>
            )}

            {projection.secondaryAction?.id !== "plan_time" && (
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === "plan" ? "none" : "plan")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-muted hover:text-foreground hover:border-accent/45 cursor-pointer"
              >
                <Clock size={13} /> {projection.plannedBlock ? "Change plan" : projection.effortEstimateMinutes === 60 ? "Plan an hour" : "Plan time"}
              </button>
            )}

            {(projection.secondaryAction?.id === "add_link" || projection.hasUnobtrusiveAddLink) && (
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === "link" ? "none" : "link")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-muted hover:text-foreground hover:border-accent/45 cursor-pointer"
              >
                <Link2 size={13} /> Add link
              </button>
            )}

            {/* Always-available explicit completion (even out of order) */}
            {projection.primaryAction.id !== "mark_complete" &&
              projection.primaryAction.id !== "submit_goal" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleComplete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-[var(--surface-subtle)]/70 px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer ml-auto"
                >
                  <CheckCircle2 size={13} /> Mark complete
                </button>
              )}
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleComplete(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-foreground hover:border-accent/45 cursor-pointer"
          >
            <RotateCcw size={14} /> Reopen
          </button>
        )}

        {/* INLINE PANEL 1: Prerequisite Decision */}
        {activePanel === "prereq" && activePrereq && (
          <div
            data-testid="detail-prereq-panel"
            className="rounded-2xl border border-border bg-[var(--surface-subtle)]/55 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">{activePrereq.label}</p>
              <button
                type="button"
                onClick={() => setCompareOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-muted hover:text-accent cursor-pointer"
              >
                <Sparkles size={12} />
                {compareOpen ? "Hide comparison guide" : "Help compare ideas"}
              </button>
            </div>

            {compareOpen && (
              <div className="rounded-xl border border-border/70 bg-surface px-3.5 py-2.5 text-xs text-muted space-y-1">
                <p className="font-medium text-foreground">Quick ways to pick (nothing is chosen until you confirm):</p>
                <p>• Which idea can you explain in one clear sentence on the form?</p>
                <p>• Which one matches your existing skills or prototype best?</p>
                <p>• Save candidates below to compare side by side before confirming.</p>
              </div>
            )}

            {/* Saved candidates (choosing a candidate confirms it; saving keeps decision open!) */}
            {activePrereq.candidates && activePrereq.candidates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted">Saved candidates (click to confirm):</p>
                <div className="flex flex-wrap gap-1.5">
                  {activePrereq.candidates.map((cand) => (
                    <button
                      key={cand}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void savePrereqDecision(
                          {
                            prereqId: activePrereq.id,
                            label: activePrereq.label,
                            kind: activePrereq.kind,
                            status: "confirmed",
                            value: cand,
                            candidates: activePrereq.candidates,
                          },
                          `Confirmed “${cand}”.`,
                        )
                      }
                      className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent cursor-pointer"
                    >
                      {cand}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={choiceInput}
                onChange={(e) => setChoiceInput(e.target.value)}
                placeholder="Enter your chosen title or an idea…"
                className="flex-1 min-w-[200px] rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                disabled={busy || !choiceInput.trim()}
                onClick={() =>
                  void savePrereqDecision(
                    {
                      prereqId: activePrereq.id,
                      label: activePrereq.label,
                      kind: activePrereq.kind,
                      status: "confirmed",
                      value: choiceInput.trim(),
                      candidates: activePrereq.candidates,
                    },
                    `Confirmed “${choiceInput.trim()}”.`,
                  )
                }
                className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                Confirm choice
              </button>
              <button
                type="button"
                disabled={busy || !choiceInput.trim()}
                onClick={() => {
                  const next = [...new Set([...(activePrereq.candidates || []), choiceInput.trim()])];
                  setChoiceInput("");
                  void savePrereqDecision(
                    {
                      prereqId: activePrereq.id,
                      label: activePrereq.label,
                      kind: activePrereq.kind,
                      status: "open",
                      candidates: next,
                    },
                    "Saved candidate — decision still open.",
                  );
                }}
                className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/45 disabled:opacity-45 cursor-pointer"
              >
                Save candidate
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60 text-xs">
              {activePrereq.status !== "confirmed" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void savePrereqDecision(
                      {
                        prereqId: activePrereq.id,
                        label: activePrereq.label,
                        kind: activePrereq.kind,
                        status: "confirmed",
                        value: "",
                        candidates: activePrereq.candidates,
                      },
                      "Marked as already decided.",
                    )
                  }
                  className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1.5 font-medium text-foreground hover:border-accent/45 cursor-pointer"
                >
                  Already decided
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void savePrereqDecision(
                      {
                        prereqId: activePrereq.id,
                        label: activePrereq.label,
                        kind: activePrereq.kind,
                        status: "reopened",
                        value: "",
                        candidates: activePrereq.candidates,
                      },
                      "Reopened decision.",
                    )
                  }
                  className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1.5 font-medium text-foreground hover:border-accent/45 cursor-pointer"
                >
                  Reopen decision
                </button>
              )}
              <button
                type="button"
                aria-expanded={morePrereqActions}
                onClick={() => setMorePrereqActions((v) => !v)}
                className="ml-auto min-h-[36px] rounded-lg px-2.5 py-1.5 text-muted hover:text-foreground cursor-pointer"
              >
                {morePrereqActions ? "Fewer options" : "More options"}
              </button>
              {morePrereqActions && (
                <div className="w-full flex flex-wrap items-center gap-3 pt-1.5 border-t border-border/50">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void savePrereqDecision(
                        {
                          prereqId: activePrereq.id,
                          label: activePrereq.label,
                          kind: activePrereq.kind,
                          status: "removed",
                        },
                        "Prerequisite removed.",
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-muted hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 size={12} /> Remove prerequisite
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePanel("focus")}
                    className="text-muted hover:text-foreground cursor-pointer"
                  >
                    Work out of order →
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* INLINE PANEL 2: Plan Time Block */}
        {activePanel === "plan" && (
          <div
            data-testid="detail-plan-panel"
            className="rounded-2xl border border-border bg-[var(--surface-subtle)]/55 p-4 space-y-3"
          >
            <p className="text-sm font-semibold text-foreground">
              {projection.plannedBlock ? "Update planned block" : "Plan uninterrupted time"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 text-xs text-muted">
                <span>Start time</span>
                <input
                  type="datetime-local"
                  value={planStart}
                  onChange={(e) => setPlanStart(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted">
                <span>Duration (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={planDuration}
                  onChange={(e) => setPlanDuration(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
            <input
              type="text"
              value={planNote}
              onChange={(e) => setPlanNote(e.target.value)}
              placeholder="Optional note (in-app plan only — does not write to external calendar)"
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void savePlanBlock(false)}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
              >
                Confirm in-app plan
              </button>
              {projection.plannedBlock && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void savePlanBlock(true)}
                  className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  Cancel plan
                </button>
              )}
              <button
                type="button"
                onClick={() => setActivePanel("none")}
                className="text-xs text-muted hover:text-foreground px-2 py-2 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* INLINE PANEL 3: Optional Focus Timer & Partial Progress */}
        {activePanel === "focus" && (
          <div
            data-testid="detail-focus-panel"
            className="rounded-2xl border border-border bg-[var(--surface-subtle)]/55 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Focus session</p>
                <p className="text-xs text-muted">
                  Optional timer — nothing is marked complete until you confirm.
                </p>
              </div>
              <span className="font-mono text-xl font-semibold text-foreground tabular-nums">
                {mm}:{ss}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!timer.running ? (
                <button
                  type="button"
                  onClick={() =>
                    setTimer((t) => ({ ...t, startedAt: Date.now(), running: true }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
                >
                  <Play size={12} /> {displaySec > 0 ? "Resume timer" : "Start timer"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setTimer((t) => ({
                      startedAt: null,
                      elapsedSec:
                        t.startedAt
                          ? t.elapsedSec + Math.floor((Date.now() - t.startedAt) / 1000)
                          : t.elapsedSec,
                      running: false,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <Pause size={12} /> Pause
                </button>
              )}
              {displaySec > 0 && (
                <button
                  type="button"
                  onClick={() => setTimer({ startedAt: null, elapsedSec: 0, running: false })}
                  className="rounded-xl px-2.5 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Discard
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
              <input
                type="text"
                value={partialNote}
                onChange={(e) => setPartialNote(e.target.value)}
                placeholder="Where did you get to? (e.g. 20 min done, half left)"
                className="flex-1 min-w-[200px] rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void savePartialWork()}
                className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/45 cursor-pointer"
              >
                Record partial work
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleComplete(true)}
                className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                Mark complete
              </button>
            </div>
          </div>
        )}

        {/* INLINE PANEL 4: Add Validated HTTP(S) Link */}
        {activePanel === "link" && (
          <div
            data-testid="detail-link-panel"
            className="rounded-2xl border border-border bg-[var(--surface-subtle)]/55 p-4 space-y-2.5"
          >
            <p className="text-sm font-semibold text-foreground">Save destination link</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://forms.example.edu/project"
                className="flex-1 min-w-[220px] rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Label (optional)"
                className="w-40 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const safe = sanitizeHttpUrl(linkUrl);
                  if (!safe) {
                    setError("Please enter a valid http:// or https:// URL.");
                    return;
                  }
                  const label = linkLabel.trim() || "Form link";
                  void saveLink(
                    [...projection.savedLinks, { id: `lnk-${Date.now()}`, label, url: safe }],
                    "Saved destination link.",
                  );
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                <Plus size={12} /> Save link
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Saved Resources */}
      {projection.savedLinks.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Saved destinations
          </h2>
          <div className="flex flex-wrap gap-2">
            {projection.savedLinks.map((lnk) => (
              <div
                key={lnk.id}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs"
              >
                <a
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
                >
                  <ExternalLink size={12} /> {lnk.label}
                </a>
                <button
                  type="button"
                  aria-label={`Remove ${lnk.label}`}
                  onClick={() =>
                    void saveLink(
                      projection.savedLinks.filter((x) => x.id !== lnk.id),
                      "Removed link.",
                    )
                  }
                  className="text-muted hover:text-rose-600 cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Original note */}
      {originalEntry?.source.quote && (
        <section className="space-y-2">
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent cursor-pointer"
          >
            <Quote size={12} />
            {showOriginal ? "Hide original note" : "Original note"}
          </button>
          {showOriginal && (
            <blockquote className="rounded-2xl bg-[var(--surface-subtle)]/75 border-l-2 border-accent/60 px-4 py-3 text-sm text-foreground/85 italic">
              “{originalEntry.source.quote}”
            </blockquote>
          )}
        </section>
      )}

      {/* Preserved history */}
      {cleanHistory.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            History
          </h2>
          <div className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-surface">
            {cleanHistory
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.observationId}
                  className="flex items-start justify-between gap-4 px-4 py-3 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-foreground">
                      {entry.summary || entry.intent || entry.source.quote}
                    </p>
                    {entry.source.quote && entry.source.quote !== entry.summary && (
                      <p className="text-xs text-muted italic">“{entry.source.quote}”</p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted">
                    {format(new Date(entry.occurredAt), "d MMM yyyy")}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
