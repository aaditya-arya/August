"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Circle,
  Flag,
  Quote,
  RotateCcw,
} from "lucide-react";
import type { ActivityRecord } from "@august/shared";
import { runUniverseAction, notifyUniverseUpdated } from "@/lib/use-activity-hub";
import type { JournalTask } from "@/lib/tasks";
import type { ResolvedWorkspaceIdentity } from "@/lib/workspace-identity";
import { formatWorkspaceDisplayTitle } from "@/lib/workspace-identity";
import { WorkspaceIcon } from "./WorkspaceIcon";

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
  const formatted = format(dueDate, "MMMM d");
  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return {
      label: `Due date passed (${formatted} · ${overdue} ${overdue === 1 ? "day" : "days"} ago)`,
      isPast: true,
    };
  }
  if (diffDays === 0) {
    return { label: `Due today (${formatted})`, isPast: false };
  }
  if (diffDays === 1) {
    return { label: `Due tomorrow (${formatted})`, isPast: false };
  }
  return {
    label: `Due ${formatted} · ${diffDays} days remaining`,
    isPast: false,
  };
}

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
  const [busy, setBusy] = useState(false);
  const [showOriginal, setShowOriginal] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const primaryTask = linkedTasks[0] || null;
  const isCompleted =
    activity.lifecycle === "concluded" || Boolean(primaryTask?.completed);
  const effectiveDueAt = primaryTask?.due_at || activity.dueAt || null;
  const effectivePriority = primaryTask?.priority || activity.priority || null;
  const due = formatDueDetails(effectiveDueAt);
  const displayTitle = formatWorkspaceDisplayTitle(activity.name);

  // Earliest original journal quote (ignoring accidental quick-action taps from legacy misrouting)
  const originalEntry =
    activity.history.find((h) => !h.quickActionId && !h.quickActionLabel && h.source.quote?.trim()) ||
    activity.history[0] ||
    null;

  // Filter out accidental legacy practice taps from completion claims, while keeping real history visible
  const cleanHistory = activity.history.filter(
    (h) =>
      !(
        h.quickActionLabel &&
        /\b(practised|practiced|rest day|not today|later)\b/i.test(h.quickActionLabel)
      ),
  );

  async function toggleComplete() {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const nextDone = !isCompleted;
      if (primaryTask) {
        await onTaskToggle(primaryTask.id, { completed: nextDone });
      }
      await runUniverseAction(
        nextDone ? "conclude" : "resume",
        activity.id,
        nextDone ? "conclude" : "resume",
      );
      notifyUniverseUpdated();
      setNotice(nextDone ? "Marked complete." : "Reopened.");
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[780px] px-5 py-6 md:px-10 md:py-9 space-y-7">
      <div className="flex items-center justify-between gap-4 text-xs text-muted">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-accent transition-colors"
        >
          <ArrowLeft size={13} /> Home
        </Link>
        <Link
          href="/tasks"
          className="hover:text-accent transition-colors"
        >
          View all tasks →
        </Link>
      </div>

      {/* Header */}
      <header className="space-y-3">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface">
            <WorkspaceIcon activity={activity} resolved={resolvedIdentity} size={22} />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.11em] text-muted">
                Finite responsibility
              </span>
              {effectivePriority === "high" && !isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                  <Flag size={10} /> Priority
                </span>
              )}
              {isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Completed
                </span>
              )}
            </div>
            <h1 className="text-3xl md:text-[36px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
              {displayTitle}
            </h1>
            {due && !isCompleted && (
              <p
                className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                  due.isPast ? "text-amber-700 dark:text-amber-400" : "text-foreground/85"
                }`}
              >
                <Calendar size={14} className="shrink-0 opacity-75" />
                <span>{due.label}</span>
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Primary action card */}
      <section
        aria-label="Responsibility status"
        className="rounded-3xl border border-border/80 bg-surface p-5 md:p-6 shadow-[var(--paper-shadow)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-base font-medium text-foreground">
              {isCompleted
                ? "This responsibility is completed."
                : due?.isPast
                  ? "The recorded deadline has passed — still marked open."
                  : "Single-completion responsibility."}
            </p>
            <p className="text-sm text-muted">
              {isCompleted
                ? "Your original note and completion record remain preserved below."
                : "Mark it complete once you finish it, without tracking daily check-ins."}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleComplete()}
            className={`inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 ${
              isCompleted
                ? "border border-border bg-[var(--surface-subtle)] text-foreground hover:border-accent/45"
                : "bg-accent text-white dark:text-background hover:opacity-95"
            }`}
          >
            {isCompleted ? (
              <>
                <RotateCcw size={14} /> Reopen
              </>
            ) : (
              <>
                <CheckCircle2 size={15} /> Mark complete
              </>
            )}
          </button>
        </div>

        {notice && (
          <p className="text-xs font-medium text-accent">{notice}</p>
        )}
      </section>

      {/* Original note */}
      {originalEntry?.source.quote && (
        <section className="space-y-2">
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent cursor-pointer"
          >
            <Quote size={12} />
            {showOriginal ? "Hide original note" : "Show original note"}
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
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.09em] text-muted">
            Recorded history
          </h2>
          <div className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-surface">
            {cleanHistory
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.observationId}
                  className="flex items-start justify-between gap-4 px-4 py-3.5 text-sm"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Circle size={13} className="mt-1 shrink-0 text-accent/70" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-foreground">
                        {entry.summary || entry.intent || entry.source.quote}
                      </p>
                    </div>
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
