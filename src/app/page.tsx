"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Flag,
  Loader2,
  Plus,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { ZeroPressureOnboarding } from "@/components/ZeroPressureOnboarding";
import { shouldShowHomeOnboarding } from "@/lib/onboarding";
import { WorkspaceIcon } from "@/components/WorkspaceIcon";
import { useAccount } from "@/components/AuthBoundary";
import { useBoard } from "@/components/WorkBoard";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useActivities,
  useReopenOverview,
} from "@/lib/use-activity-hub";
import { updateTask, useTasks } from "@/lib/use-tasks";
import {
  buildHomePlan,
  type HomeAttentionItem,
  type HomeContinueItem,
} from "@/lib/home-ranking";
import { SKIP_REASON_OPTIONS } from "@/lib/practice-workspace";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
import type { ActivitySummary } from "@august/shared";

function shortenLine(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.55 ? cut.slice(0, idx) : cut).trim() + "…";
}

const ONBOARDING_SKIP_KEY = "august-onboarding-skipped";
const DISMISSED_HOME_KEY = "august-dismissed-continuity";
const PREFERRED_NAME_KEY = "august-preferred-name";

function loadDismissedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_HOME_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function loadCachedPreferredName(): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(PREFERRED_NAME_KEY) || "").trim();
  } catch {
    return "";
  }
}

type InlineReasonPrompt = {
  activityId: string;
  observationId: string;
  noteId?: string;
};

export default function HomePage() {
  const user = useAccount();
  const { data, loading, error, refresh } = useReopenOverview(14);
  const {
    activities,
    loading: activitiesLoading,
    error: activitiesError,
    sample: activitiesSample,
    refresh: refreshActivities,
  } = useActivities(false);
  const { board, error: boardError, ready: boardReady, load: reloadBoard } = useBoard();
  const { tasks } = useTasks();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; noteId?: string } | null>(null);
  const [inlineReason, setInlineReason] = useState<InlineReasonPrompt | null>(null);
  const [changingRoutineId, setChangingRoutineId] = useState<string | null>(null);
  const [openSourceId, setOpenSourceId] = useState<string | null>(null);
  const [captureDraft, setCaptureDraft] = useState("");
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedIds());
  const [cachedPreferredName] = useState<string>(() =>
    loadCachedPreferredName(),
  );
  const [onboardingSkipped, setOnboardingSkipped] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(ONBOARDING_SKIP_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [today] = useState(() => new Date());

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  // Sync preferred name from server overview to localStorage for next load
  const serverPreferredName = data?.preferredName;
  useEffect(() => {
    if (typeof serverPreferredName === "string") {
      try {
        if (serverPreferredName) {
          localStorage.setItem(PREFERRED_NAME_KEY, serverPreferredName);
        } else {
          localStorage.removeItem(PREFERRED_NAME_KEY);
        }
      } catch {}
    }
  }, [serverPreferredName]);

  const effectivePreferredName =
    typeof serverPreferredName === "string" ? serverPreferredName : cachedPreferredName;

  const snap = data?.snapshot;
  const organization = data?.organization;

  const identityMap = useMemo(
    () => resolveWorkspaceIdentityMap(activities),
    [activities],
  );

  const homePlan = useMemo(
    () =>
      buildHomePlan({
        tasks,
        activities,
        workItems: board.items,
        flows: board.flows,
        developments: data?.developments?.items || [],
        attentionItems: snap?.attentionItems || [],
        preferredName: effectivePreferredName,
        user,
        now: today,
        timezone,
        dismissedIds,
      }),
    [
      tasks,
      activities,
      board.items,
      board.flows,
      data?.developments?.items,
      snap?.attentionItems,
      effectivePreferredName,
      user,
      today,
      timezone,
      dismissedIds,
    ],
  );

  const totalVisibleItems =
    homePlan.needsAttention.length +
    homePlan.continueWork.length +
    homePlan.todaysRoutines.length +
    homePlan.movedForward.length;

  const isBrandNew =
    Boolean(snap) &&
    shouldShowHomeOnboarding({
      loading: loading || activitiesLoading || !boardReady,
      requestFailed: Boolean(error || activitiesError || boardError),
      sample: Boolean(data?.sample || activitiesSample),
      activeActivities: totalVisibleItems,
      waitingWork: homePlan.needsAttention.filter((i) => i.kind === "work_verification").length,
      attentionItems: homePlan.needsAttention.length,
      progressHighlights: snap?.progressHighlights?.length ?? 0,
      organization,
    });

  function dismissLocalItem(id: string) {
    const next = new Set(dismissedIds);
    next.add(id);
    setDismissedIds(next);
    try {
      localStorage.setItem(DISMISSED_HOME_KEY, JSON.stringify([...next]));
    } catch {}
  }

  async function refreshAll() {
    notifyUniverseUpdated();
    refresh();
    refreshActivities();
    await reloadBoard();
  }

  async function handlePracticeCheckIn(
    activity: ActivitySummary,
    mode: "completed" | "not_done" | "intentional_rest" | "later",
    isHealth: boolean,
  ) {
    if (busyAction) return;
    setBusyAction(`${activity.id}:${mode}`);
    setChangingRoutineId(null);
    try {
      const label =
        mode === "completed"
          ? isHealth
            ? "Session recorded"
            : "Practised"
          : mode === "intentional_rest"
            ? "Rest day"
            : mode === "later"
              ? "Later"
              : "Not today";
      const res = await runUniverseAction(
        "quick_action_log",
        activity.id,
        JSON.stringify({
          actionId: mode === "completed" ? "practice_session" : mode,
          label,
          behavior: mode === "completed" ? "interaction" : "observation",
          incrementCounter: mode === "completed",
          checkInState: mode,
          count: 1,
          eventId: `home:${activity.id}:${mode}:${Date.now()}`,
          occurredAt: new Date().toISOString(),
        }),
      );

      if (mode === "not_done" && typeof res?.observationId === "string") {
        // Keep reason chips INLINE inside that exact routine row — never in a disconnected top banner!
        setNotice(null);
        setInlineReason({
          activityId: activity.id,
          observationId: res.observationId,
          noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        });
      } else {
        if (inlineReason?.activityId === activity.id) {
          setInlineReason(null);
        }
        setNotice({
          text:
            mode === "completed"
              ? `Recorded session for ${formatWorkspaceDisplayTitle(activity.name)}.`
              : mode === "intentional_rest"
                ? `Marked rest day for ${formatWorkspaceDisplayTitle(activity.name)}.`
                : `Left ${formatWorkspaceDisplayTitle(activity.name)} for later today.`,
          noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        });
      }
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleInlineSkipReason(prompt: InlineReasonPrompt, reason: string) {
    if (busyAction) return;
    setBusyAction(`reason:${prompt.activityId}:${reason}`);
    try {
      await runUniverseAction(
        "update_quick_action",
        prompt.observationId,
        JSON.stringify({
          checkInState: reason === "Rest day" ? "intentional_rest" : "not_done",
          skipReason: reason === "Rest day" ? "" : reason,
        }),
      );
      setInlineReason(null);
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function undoNoteById(noteId: string, clearInline = false) {
    if (busyAction) return;
    setBusyAction(`undo:${noteId}`);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (clearInline) setInlineReason(null);
        setChangingRoutineId(null);
        setNotice(null);
        await refreshAll();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteAttentionTask(item: HomeAttentionItem) {
    if (busyAction) return;
    setBusyAction(`complete:${item.id}`);
    try {
      if (item.taskId) {
        await updateTask(item.taskId, { completed: true });
      }
      if (item.activityId && (item.kind === "task_deadline" || item.kind === "responsibility")) {
        await runUniverseAction("conclude", item.activityId, "conclude");
      }
      setNotice({ text: `Completed “${item.title}”.` });
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteNextSetupStep(item: HomeContinueItem) {
    const step = item.nextStep;
    if (!step || busyAction) return;
    setBusyAction(`step:${item.id}`);
    try {
      if (step.taskId && step.subtaskId) {
        const parentTask = tasks.find((t) => t.id === step.taskId);
        if (parentTask) {
          const nextSubtasks = parentTask.subtasks.map((st) =>
            st.id === step.subtaskId ? { ...st, completed: true } : st,
          );
          await updateTask(parentTask.id, { subtasks: nextSubtasks });
        }
      } else if (step.taskId) {
        await updateTask(step.taskId, { completed: true });
      }
      setNotice({ text: `Completed “${step.title}” in ${item.title}.` });
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function updateWorkItem(
    item: (typeof board.items)[number],
    patch: { state: string; operation: string; comment: string },
    toastText: string,
  ) {
    if (busyAction) return;
    setBusyAction(`work:${item.id}:${patch.operation}`);
    try {
      const res = await fetch("/api/work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          project: item.project,
          title: item.title,
          kind: item.kind,
          state: patch.state,
          owner: item.owner,
          next: patch.state === "Completed" ? "" : item.next,
          description: item.description,
          resource: item.resource,
          deadline: item.deadline,
          evidence: item.evidence,
          parent: item.parent,
          comment: patch.comment,
          operation: patch.operation,
          version: item.version,
        }),
      });
      if (!res.ok) throw new Error("Could not update work item.");
      window.dispatchEvent(new Event("august-work"));
      setNotice({ text: toastText });
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[820px] px-6 py-8 md:px-10 md:py-11 space-y-9">
      {/* Personal Greeting — calm, respects Preferred Name, never outputs awkward initials */}
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
        </p>
        <h1 className="text-3xl md:text-[42px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
          {homePlan.greetingText}
        </h1>
      </header>

      {/* Quiet status toast for completions / undo (routine noncompletion stays inline inside its row!) */}
      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={15} /> {notice.text}
          </span>
          <div className="flex items-center gap-3 text-xs">
            {notice.noteId && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void undoNoteById(notice.noteId!)}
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

      {/* Natural Quick Capture */}
      <section aria-label="Quick capture">
        <QuickCapture
          value={captureDraft}
          onValueChange={setCaptureDraft}
          onSaved={() => void refreshAll()}
        />
      </section>

      {organization?.state === "processing" && (
        <p className="august-card rounded-2xl p-4 text-sm text-muted" role="status">
          Your writing is saved. August is still organizing some of it.
        </p>
      )}
      {organization?.state === "failed" && (
        <p className="august-card rounded-2xl p-4 text-sm text-muted" role="status">
          Some saved writing could not be organized yet. Your original entries are safe.
        </p>
      )}

      {error || activitiesError || boardError ? (
        <div
          role="alert"
          className="august-card rounded-2xl p-6 text-base text-foreground flex items-center justify-between gap-4"
        >
          <span>{error || activitiesError || boardError}</span>
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="august-pill rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading || activitiesLoading || !boardReady ? (
        <p className="flex items-center gap-2.5 text-sm text-muted py-8" role="status">
          <Loader2 size={16} className="animate-spin text-accent" /> Opening your desk…
        </p>
      ) : data && snap ? (
        isBrandNew && !onboardingSkipped ? (
          <ZeroPressureOnboarding
            onCreated={() => void refreshAll()}
            onSkip={() => {
              setOnboardingSkipped(true);
              try {
                localStorage.setItem(ONBOARDING_SKIP_KEY, "1");
              } catch {}
            }}
            onStartQuickCapture={() => {
              setCaptureDraft("Today I ");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : isBrandNew ? (
          <section className="august-card rounded-3xl p-7 space-y-2.5">
            <p className="text-base text-foreground font-medium">Ready whenever you are.</p>
            <p className="text-sm text-muted">
              Write a sentence in Quick Capture above or in{" "}
              <Link href="/journal" className="text-accent hover:underline">
                Journal
              </Link>{" "}
              — August organizes responsibilities, projects, and routines automatically.
            </p>
          </section>
        ) : (
          <>
            {/* A. NEEDS YOUR ATTENTION — Deadlines, explicit priorities, verifications */}
            {homePlan.needsAttention.length > 0 && (
              <section aria-labelledby="attention-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2
                    id="attention-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Needs your attention
                  </h2>
                  <Link
                    href="/tasks"
                    className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                  >
                    Tasks <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="space-y-3">
                  {homePlan.needsAttention.map((item) => {
                    const isCompleting = busyAction === `complete:${item.id}`;
                    return (
                      <div
                        key={item.id}
                        data-testid={`attention-item-${item.id}`}
                        className={`rounded-3xl border p-5 space-y-3.5 transition-colors ${
                          item.isHighPriority || item.isPastDeadline
                            ? "bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border-accent/25"
                            : "bg-surface border-border/80"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.isHighPriority && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                                  <Flag size={10} /> Priority
                                </span>
                              )}
                              {item.kind === "work_verification" && (
                                <span className="text-[11px] font-semibold uppercase tracking-[0.11em] text-accent">
                                  {item.subtitle}
                                </span>
                              )}
                            </div>

                            <h3 className="text-xl font-serif font-medium text-foreground leading-snug">
                              {item.title}
                            </h3>

                            {item.kind !== "work_verification" && (
                              <p
                                className={`inline-flex items-center gap-1.5 text-sm ${
                                  item.isPastDeadline
                                    ? "text-amber-700 dark:text-amber-400 font-medium"
                                    : "text-foreground/80"
                                }`}
                              >
                                {(item.dueDateLabel || item.kind === "task_deadline" || item.kind === "responsibility") && (
                                  <Calendar size={13} className="shrink-0 opacity-75" />
                                )}
                                <span>{item.subtitle}</span>
                              </p>
                            )}

                            {item.secondaryLine && (
                              <p className="text-sm text-muted">
                                {shortenLine(item.secondaryLine, 140)}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            aria-label={`Dismiss ${item.title}`}
                            onClick={async () => {
                              if (item.attentionItem) {
                                await runUniverseAction("attention_state", item.attentionItem.id, "dismissed");
                                refresh();
                              } else {
                                dismissLocalItem(item.id);
                              }
                            }}
                            className="text-muted hover:text-foreground cursor-pointer p-1 shrink-0"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        {openSourceId === item.id && item.sourceQuote && (
                          <blockquote className="text-xs text-muted border-l-2 border-accent/60 pl-3 italic">
                            “{item.sourceQuote}”
                          </blockquote>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5">
                          {(item.kind === "task_deadline" || item.kind === "responsibility") && (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                aria-busy={isCompleting}
                                onClick={() => void handleCompleteAttentionTask(item)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:cursor-not-allowed"
                              >
                                {isCompleting ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <CheckCircle2 size={13} />
                                )}
                                Mark complete
                              </button>
                              <Link
                                href={
                                  item.activityId
                                    ? `/activities/${encodeURIComponent(item.activityId)}`
                                    : "/tasks"
                                }
                                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50"
                              >
                                Details
                              </Link>
                              {item.sourceQuote && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenSourceId(openSourceId === item.id ? null : item.id)
                                  }
                                  className="text-xs text-muted hover:text-accent cursor-pointer ml-auto"
                                >
                                  {openSourceId === item.id ? "Hide note" : "Original note"}
                                </button>
                              )}
                            </>
                          )}

                          {item.kind === "work_verification" && item.workItem && (
                            <>
                              {item.workItem.state === "Awaiting verification" ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() =>
                                      void updateWorkItem(
                                        item.workItem!,
                                        {
                                          state: "Completed",
                                          operation: "Verified",
                                          comment: "Verified working from Home.",
                                        },
                                        `Verified “${item.workItem!.title}”.`,
                                      )
                                    }
                                    className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                  >
                                    Works now
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() =>
                                      void updateWorkItem(
                                        item.workItem!,
                                        {
                                          state: "Failed verification",
                                          operation: "Failed",
                                          comment: "Still broken on test.",
                                        },
                                        `Marked “${item.workItem!.title}” as still broken.`,
                                      )
                                    }
                                    className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                  >
                                    Still broken
                                  </button>
                                </>
                              ) : (
                                <Link
                                  href={`/activities/${encodeURIComponent(item.workItem.project)}`}
                                  className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                                >
                                  Continue
                                </Link>
                              )}
                              <Link
                                href={`/activities/${encodeURIComponent(item.workItem.project)}`}
                                className="text-xs text-muted underline underline-offset-4 hover:text-foreground ml-1"
                              >
                                Open workspace
                              </Link>
                            </>
                          )}

                          {item.kind === "memory_attention" && item.activityId && (
                            <>
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                              >
                                Open workspace
                              </Link>
                              {item.sourceQuote && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenSourceId(openSourceId === item.id ? null : item.id)
                                  }
                                  className="text-xs text-muted hover:text-accent cursor-pointer ml-auto"
                                >
                                  {openSourceId === item.id ? "Hide source" : "Source"}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* B. CONTINUE — Unfinished setup workflows & active projects */}
            {homePlan.continueWork.length > 0 && (
              <section aria-labelledby="continue-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2
                    id="continue-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Continue
                  </h2>
                  <Link
                    href="/world"
                    className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                  >
                    My World <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="divide-y divide-border/70 border-y border-border/70">
                  {homePlan.continueWork.map((item) => {
                    const stepBusy = busyAction === `step:${item.id}`;
                    return (
                      <div
                        key={item.id}
                        data-testid={`continue-item-${item.activity.id}`}
                        className="py-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <Link
                          href={`/activities/${encodeURIComponent(item.activity.id)}`}
                          className="flex items-center gap-3.5 min-w-0 flex-1 group"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] border border-border/60 text-foreground">
                            <WorkspaceIcon
                              activity={item.activity}
                              resolved={identityMap.get(item.activity.id)}
                              size={18}
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[16px] font-semibold text-foreground group-hover:text-accent transition-colors truncate">
                              {item.title}
                            </p>
                            <p className="text-sm text-muted truncate mt-0.5">
                              {item.subtitle}
                              {item.nextStep ? ` · Next: ${item.nextStep.title}` : ""}
                            </p>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.nextStep && item.nextStep.taskId && (
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              aria-busy={stepBusy}
                              onClick={() => void handleCompleteNextSetupStep(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                            >
                              {stepBusy ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Check size={12} />
                              )}
                              Done: {shortenLine(item.nextStep.title, 26)}
                            </button>
                          )}
                          <Link
                            href={`/activities/${encodeURIComponent(item.activity.id)}`}
                            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                          >
                            Continue
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* C. TODAY'S ROUTINES — EXCLUSIVELY recurring practices & health exercises */}
            {homePlan.todaysRoutines.length > 0 && (
              <section aria-labelledby="routines-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2
                    id="routines-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Today&apos;s routines
                  </h2>
                  <Link
                    href="/world"
                    className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                  >
                    My World <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="divide-y divide-border/70 border-y border-border/70">
                  {homePlan.todaysRoutines.map(({ activity, dailyState, snapshot, isHealth }) => {
                    const isAwaitingReason = inlineReason?.activityId === activity.id;
                    const isChanging = changingRoutineId === activity.id;
                    const doneToday =
                      dailyState.status === "practised" || dailyState.status === "partial";
                    const recordedNonCompletion =
                      dailyState.status === "not_done" || dailyState.status === "rest";
                    const isLater = dailyState.status === "later";
                    const isYesBusy = busyAction === `${activity.id}:completed`;
                    const isNotTodayBusy = busyAction === `${activity.id}:not_done`;

                    // Single shared status line derived strictly from dailyState
                    let statusText = isHealth
                      ? "Did you do a session today?"
                      : "Did you practise today?";
                    if (doneToday) {
                      statusText = snapshot.statusLine;
                    } else if (isAwaitingReason) {
                      statusText = "No practice today.";
                    } else if (dailyState.status === "not_done") {
                      statusText = dailyState.reason
                        ? `Not practised today · ${dailyState.reason}`
                        : "Not practised today";
                    } else if (dailyState.status === "rest") {
                      statusText = "Rest day recorded today";
                    } else if (isLater) {
                      statusText = "Checking in later today";
                    }

                    return (
                      <div
                        key={activity.id}
                        data-testid={`routine-row-${activity.id}`}
                        className="py-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <Link
                            href={`/activities/${encodeURIComponent(activity.id)}`}
                            className="flex items-center gap-3.5 min-w-0 flex-1 group"
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] border border-border/60 text-foreground">
                              <WorkspaceIcon
                                activity={activity}
                                resolved={identityMap.get(activity.id)}
                                size={18}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[16px] font-semibold text-foreground group-hover:text-accent transition-colors truncate">
                                {formatWorkspaceDisplayTitle(activity.name)}
                              </p>
                              <p
                                data-testid={`routine-status-${activity.id}`}
                                className="text-sm text-muted truncate mt-0.5"
                              >
                                {statusText}
                              </p>
                            </div>
                          </Link>

                          <div className="flex items-center gap-2 shrink-0">
                            {doneToday ? (
                              <>
                                <Link
                                  href={`/activities/${encodeURIComponent(activity.id)}`}
                                  className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50"
                                >
                                  View
                                </Link>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  aria-busy={isYesBusy}
                                  onClick={() =>
                                    void handlePracticeCheckIn(activity, "completed", isHealth)
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-foreground hover:bg-[var(--accent-soft)] hover:text-accent cursor-pointer"
                                >
                                  {isYesBusy ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <Plus size={12} />
                                  )}
                                  Log another
                                </button>
                              </>
                            ) : isAwaitingReason ? (
                              <div className="flex items-center gap-2">
                                {inlineReason.noteId && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => void undoNoteById(inlineReason.noteId!, true)}
                                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                  >
                                    <Undo2 size={12} /> Undo
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setInlineReason(null)}
                                  className="rounded-xl px-2.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                                >
                                  Done
                                </button>
                              </div>
                            ) : recordedNonCompletion ? (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() =>
                                  setChangingRoutineId(isChanging ? null : activity.id)
                                }
                                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                              >
                                {isChanging ? "Close" : "Change"}
                              </button>
                            ) : isHealth ? (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                aria-busy={isYesBusy}
                                onClick={() =>
                                  void handlePracticeCheckIn(activity, "completed", true)
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                              >
                                {isYesBusy && <Loader2 size={12} className="animate-spin" />}
                                Log session
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  aria-busy={isYesBusy}
                                  onClick={() =>
                                    void handlePracticeCheckIn(activity, "completed", false)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                >
                                  {isYesBusy && <Loader2 size={12} className="animate-spin" />}
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  aria-busy={isNotTodayBusy}
                                  onClick={() =>
                                    void handlePracticeCheckIn(activity, "not_done", false)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                >
                                  {isNotTodayBusy && <Loader2 size={12} className="animate-spin" />}
                                  Not today
                                </button>
                                {!isLater && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() =>
                                      void handlePracticeCheckIn(activity, "later", false)
                                    }
                                    className="rounded-xl px-2.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                                  >
                                    Later
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* INLINE optional reason picker directly inside the routine row */}
                        {isAwaitingReason && inlineReason && (
                          <div
                            data-testid={`inline-reason-picker-${activity.id}`}
                            className="pl-[54px] flex flex-wrap items-center gap-1.5"
                          >
                            <span className="text-xs text-muted mr-1">Optional reason:</span>
                            {SKIP_REASON_OPTIONS.map((reason) => {
                              const chipBusy =
                                busyAction === `reason:${activity.id}:${reason}`;
                              return (
                                <button
                                  key={reason}
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  aria-busy={chipBusy}
                                  onClick={() =>
                                    void handleInlineSkipReason(inlineReason, reason)
                                  }
                                  className="rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                >
                                  {reason}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* INLINE Change panel when updating today's recorded noncompletion */}
                        {isChanging && recordedNonCompletion && (
                          <div
                            data-testid={`change-panel-${activity.id}`}
                            className="pl-[54px] flex flex-wrap items-center gap-2"
                          >
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                void handlePracticeCheckIn(activity, "completed", isHealth)
                              }
                              className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                            >
                              Log a session
                            </button>
                            {dailyState.status !== "rest" && (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() =>
                                  void handlePracticeCheckIn(
                                    activity,
                                    "intentional_rest",
                                    isHealth,
                                  )
                                }
                                className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                              >
                                Mark as rest day
                              </button>
                            )}
                            {dailyState.noteId && (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void undoNoteById(dailyState.noteId!)}
                                className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                              >
                                <Undo2 size={12} /> Clear today&apos;s entry
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* D. WHAT MOVED FORWARD — Real evidence-backed accomplishments today */}
            {homePlan.movedForward.length > 0 && (
              <section aria-labelledby="moved-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id="moved-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Today, you moved {homePlan.movedForward.length}{" "}
                    {homePlan.movedForward.length === 1 ? "thing" : "things"} forward.
                  </h2>
                  <Link
                    href="/journey"
                    className="text-sm text-muted hover:text-accent transition-colors"
                  >
                    Journey →
                  </Link>
                </div>
                <ul className="space-y-2">
                  {homePlan.movedForward.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 text-[15px] py-1">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-accent shrink-0"
                      />
                      <Link href={item.href} className="hover:text-accent transition-colors">
                        <span className="font-medium text-foreground">{item.title}</span>
                        {" — "}
                        <span className="text-muted">{item.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* E. RECENT PROGRESS SUMMARY — Shown ONLY when multi-day evidence exists */}
            {homePlan.recentProgress && (
              <section
                aria-label="Recent progress"
                className="rounded-2xl border border-border/70 bg-[var(--surface-subtle)]/50 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">
                    {homePlan.recentProgress.headline}
                  </p>
                  {homePlan.recentProgress.detail && (
                    <p className="text-xs text-muted">{homePlan.recentProgress.detail}</p>
                  )}
                </div>
                <Link
                  href="/journey"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Open Journey →
                </Link>
              </section>
            )}

            {/* Quiet clear-desk state */}
            {totalVisibleItems === 0 && (
              <section className="rounded-3xl border border-border/70 bg-surface/80 p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-base font-medium text-foreground">Your desk is clear today.</p>
                  <p className="text-sm text-muted">
                    Open My World to check progress across your active pursuits.
                  </p>
                </div>
                <Link
                  href="/world"
                  className="rounded-xl border border-border bg-[var(--surface-subtle)] px-4 py-2 text-sm font-medium text-foreground hover:border-accent/50"
                >
                  Open My World →
                </Link>
              </section>
            )}

            {/* Optional quiet Personal Discovery */}
            {snap.discoveries.length > 0 && (
              <section aria-label="From your memories" className="pt-3 border-t border-border/60">
                <div className="flex items-start justify-between gap-4 py-2">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-muted inline-flex items-center gap-1.5">
                      <Sparkles size={13} className="text-accent" /> From your memories
                    </p>
                    <Link
                      href={`/activities/${encodeURIComponent(snap.discoveries[0].activityId)}`}
                      className="block text-[15px] font-medium text-foreground hover:text-accent transition-colors"
                    >
                      {snap.discoveries[0].title}
                    </Link>
                    <p className="text-sm text-muted leading-relaxed">
                      {snap.discoveries[0].summary}
                    </p>
                  </div>
                  <Link
                    href="/discover"
                    className="text-xs text-muted hover:text-accent shrink-0 pt-1"
                  >
                    More →
                  </Link>
                </div>
              </section>
            )}
          </>
        )
      ) : null}
    </div>
  );
}
