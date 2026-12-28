"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, isSameDay } from "date-fns";
import {
  ArrowRight,
  Check,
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
  computeContinuitySuggestions,
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
  type ContinuitySuggestion,
  type WorkspaceCapabilityInput,
} from "@/lib/workspace-capabilities";
import { SKIP_REASON_OPTIONS } from "@/lib/practice-workspace";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
import type { ActivitySummary } from "@august/shared";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function firstNameFromUser(user: ReturnType<typeof useAccount> | null): string {
  if (!user) return "";
  const raw =
    (typeof user.user_metadata?.given_name === "string" && user.user_metadata.given_name) ||
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
    "";
  const first = raw.trim().split(/\s+/)[0] || "";
  return first && first.length <= 24 ? first : "";
}

function shortenLine(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.55 ? cut.slice(0, idx) : cut).trim() + "…";
}

function toCapInput(a: ActivitySummary): WorkspaceCapabilityInput {
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    kind: a.kind,
    nature: a.nature,
    paths: a.paths,
    readableSummary: a.readableSummary,
    firstMentionedAt: a.firstMentionedAt,
    recurrencePreference: a.recurrencePreference,
    history: a.history || [],
    lifecycle: a.lifecycle,
    workspaceSections: a.workspaceSections,
    quickActions: a.quickActions,
    suggestedQuickActions: a.suggestedQuickActions,
    gapDays: a.gapDays,
    unresolvedIssueCount: a.unresolvedIssueCount,
  };
}

const ONBOARDING_SKIP_KEY = "august-onboarding-skipped";
const DISMISSED_CONTINUITY_KEY = "august-dismissed-continuity";

function loadDismissedContinuity(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_CONTINUITY_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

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

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    text: string;
    noteId?: string;
    observationId?: string;
    showReasonChips?: boolean;
  } | null>(null);
  const [openAttentionSource, setOpenAttentionSource] = useState<string | null>(null);
  const [captureDraft, setCaptureDraft] = useState("");
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedContinuity());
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

  const firstName = firstNameFromUser(user);
  const snap = data?.snapshot;

  const byId = useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities],
  );
  const workspaceNames = useMemo(
    () => new Map(activities.map((a) => [a.id, formatWorkspaceDisplayTitle(a.name)])),
    [activities],
  );
  const identityMap = useMemo(
    () => resolveWorkspaceIdentityMap(activities),
    [activities],
  );

  const enrichedWorkspaces = useMemo(() => {
    return activities
      .filter(
        (a) =>
          !a.hiddenFromHome &&
          a.lifecycle !== "archived" &&
          a.lifecycle !== "concluded" &&
          a.lifecycle !== "paused" &&
          ((a.eligibility.eligible && a.eligibility.tier !== "finite_task") ||
            board.items.some((w) => w.project === a.id && w.state !== "Completed")),
      )
      .map((activity) => {
        const capInput = toCapInput(activity);
        const linkedTasks = matchLinkedTasksForActivity(capInput, tasks);
        const childActivities = activity.childIds
          .map((cid) => byId.get(cid))
          .filter((c): c is ActivitySummary => Boolean(c));
        const projectWork = board.items.filter((w) => w.project === activity.id);
        const resolution = resolveWorkspaceCapabilities(capInput, {
          boardItems: board.items,
          linkedTasks,
          childActivities,
          explicitFlow: board.flows[activity.id],
        });
        const snapshot = summarizeWorkspaceProgress(capInput, {
          resolution,
          workItems: projectWork,
          linkedTasks,
          childActivities,
          timezone,
          now: today,
        });
        return {
          activity,
          capInput,
          linkedTasks,
          childActivities,
          projectWork,
          resolution,
          snapshot,
        };
      })
      .sort((a, b) => {
        if (Number(b.activity.pinned) !== Number(a.activity.pinned)) {
          return Number(b.activity.pinned) - Number(a.activity.pinned);
        }
        return (
          b.activity.relevanceScore - a.activity.relevanceScore ||
          b.activity.lastInvolvedAt.localeCompare(a.activity.lastInvolvedAt)
        );
      });
  }, [activities, board.items, board.flows, tasks, byId, timezone, today]);

  // A. Proactive continuity suggestions (e.g. open verification while working on showcase video)
  const continuitySuggestions = useMemo(
    () =>
      computeContinuitySuggestions(
        enrichedWorkspaces.map((e) => ({
          activity: e.capInput,
          resolution: e.resolution,
          linkedTasks: e.linkedTasks,
          childActivities: e.childActivities,
        })),
        { now: today, dismissedIds },
      ),
    [enrichedWorkspaces, today, dismissedIds],
  );

  // Pending work items genuinely waiting for verification
  const waitingWork = useMemo(() => {
    const visibleIds = new Set(enrichedWorkspaces.map((e) => e.activity.id));
    return board.items
      .filter(
        (w) =>
          visibleIds.has(w.project) &&
          w.state !== "Completed" &&
          (w.state === "Awaiting verification" ||
            w.state === "Failed verification" ||
            w.state === "Blocked"),
      )
      .sort((a, b) => {
        const score = (s: string) =>
          s === "Awaiting verification" ? 0 : s === "Failed verification" ? 1 : 2;
        return score(a.state) - score(b.state);
      });
  }, [board.items, enrichedWorkspaces]);

  const attentionItems = snap?.attentionItems || [];
  const organization = data?.organization;

  // B. Today's Check-ins — recurring habits & health exercises ONLY
  const todayCheckIns = useMemo(
    () => enrichedWorkspaces.filter((e) => e.resolution.primaryLayout === "practice").slice(0, 4),
    [enrichedWorkspaces],
  );

  // C. What moved forward today (real completions, sessions, breakthroughs — ZERO fake XP/counts!)
  const todayMovedForward = useMemo(() => {
    const list: Array<{ id: string; activityId: string; activityName: string; text: string }> = [];
    const seen = new Set<string>();
    const coveredPracticeIds = new Set<string>();

    const add = (id: string, activityId: string, activityName: string, text: string) => {
      const k = `${activityId}:${text.toLowerCase().trim()}`;
      if (seen.has(k)) return;
      seen.add(k);
      list.push({ id, activityId, activityName, text });
    };

    for (const w of board.items) {
      if (w.state === "Completed" && isSameDay(new Date(w.at), today)) {
        const name = workspaceNames.get(w.project);
        if (name) add(`work:${w.id}`, w.project, name, `Completed ${w.title}`);
      }
    }

    for (const e of enrichedWorkspaces) {
      const performedToday = (e.activity.history || []).filter(
        (h) =>
          isSameDay(new Date(h.occurredAt), today) &&
          h.semantics?.performed === true &&
          (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session"),
      );
      if (performedToday.length > 0) {
        const total = (e.activity.history || []).filter(
          (h) =>
            h.semantics?.performed === true &&
            (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session"),
        ).length;
        const label =
          total === 1
            ? "First session recorded."
            : performedToday.length === 1
              ? "Session recorded today."
              : `${performedToday.length} sessions recorded today.`;
        add(
          `prac:${e.activity.id}`,
          e.activity.id,
          formatWorkspaceDisplayTitle(e.activity.name),
          label,
        );
        coveredPracticeIds.add(e.activity.id);
      }
    }

    for (const dev of data?.developments?.items || []) {
      if (coveredPracticeIds.has(dev.activityId)) continue;
      if (
        isSameDay(new Date(dev.at), today) &&
        (dev.progress || dev.outcome || dev.kind === "milestone")
      ) {
        add(
          `dev:${dev.source.observationId}`,
          dev.activityId,
          formatWorkspaceDisplayTitle(dev.activityName),
          dev.summary,
        );
      }
    }

    return list.slice(0, 6);
  }, [board.items, enrichedWorkspaces, data?.developments?.items, today, workspaceNames]);

  const isBrandNew =
    Boolean(snap) &&
    shouldShowHomeOnboarding({
      loading: loading || activitiesLoading || !boardReady,
      requestFailed: Boolean(error || activitiesError || boardError),
      sample: Boolean(data?.sample || activitiesSample),
      activeActivities: enrichedWorkspaces.length,
      waitingWork: waitingWork.length,
      attentionItems: attentionItems.length,
      progressHighlights: snap?.progressHighlights?.length ?? 0,
      organization,
    });

  function dismissContinuity(id: string) {
    const next = new Set(dismissedIds);
    next.add(id);
    setDismissedIds(next);
    try {
      localStorage.setItem(DISMISSED_CONTINUITY_KEY, JSON.stringify([...next]));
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
    mode: "completed" | "not_done" | "later",
    isHealth: boolean,
  ) {
    if (busyId) return;
    setBusyId(activity.id);
    try {
      const label =
        mode === "completed"
          ? isHealth
            ? "Session recorded"
            : "Practised"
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
      setNotice({
        text:
          mode === "completed"
            ? `Recorded session for ${formatWorkspaceDisplayTitle(activity.name)}.`
            : mode === "later"
              ? `Left ${formatWorkspaceDisplayTitle(activity.name)} open for later today.`
              : `No practice recorded for ${formatWorkspaceDisplayTitle(activity.name)} today.`,
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        observationId: typeof res?.observationId === "string" ? res.observationId : undefined,
        showReasonChips: mode === "not_done",
      });
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipReason(reason: string) {
    if (!notice?.observationId) return;
    setBusyId("reason");
    try {
      await runUniverseAction(
        "update_quick_action",
        notice.observationId,
        JSON.stringify({
          checkInState: reason === "Rest day" ? "intentional_rest" : "not_done",
          skipReason: reason === "Rest day" ? "" : reason,
        }),
      );
      setNotice({
        text: reason === "Rest day" ? "Updated to rest day." : `Noted — ${reason}.`,
        noteId: notice.noteId,
      });
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCompleteContinuity(s: ContinuitySuggestion) {
    setBusyId(s.id);
    try {
      if (s.taskId && s.subtaskId) {
        const parentTask = tasks.find((t) => t.id === s.taskId);
        if (parentTask) {
          const nextSubtasks = parentTask.subtasks.map((st) =>
            st.id === s.subtaskId ? { ...st, completed: true } : st,
          );
          await updateTask(parentTask.id, { subtasks: nextSubtasks });
        }
      } else if (s.taskId) {
        await updateTask(s.taskId, { completed: true });
      }
      dismissContinuity(s.id);
      setNotice({ text: `Marked “${s.title}” as done.` });
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  }

  async function updateWorkItem(
    item: (typeof board.items)[number],
    patch: { state: string; operation: string; comment: string },
    toastText: string,
  ) {
    setBusyId(item.id);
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
      setBusyId(null);
    }
  }

  async function undoNotice() {
    if (!notice?.noteId) return;
    setBusyId("undo");
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(notice.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setNotice(null);
        await refreshAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  const heroWork = waitingWork[0] || null;
  const heroContinuity = !heroWork ? continuitySuggestions[0] || null : null;
  const heroAttention = !heroWork && !heroContinuity ? attentionItems[0] || null : null;
  const extraContinuity = heroWork
    ? continuitySuggestions.slice(0, 1)
    : continuitySuggestions.slice(1, 2);

  return (
    <div className="mx-auto w-full max-w-[820px] px-6 py-8 md:px-10 md:py-11 space-y-9">
      {/* Personal Greeting */}
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
        </p>
        <h1 className="text-3xl md:text-[42px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
          {greetingForHour(today.getHours())}
          {firstName ? `, ${firstName}.` : "."}
        </h1>
      </header>

      {/* Instant feedback banner with optional Undo & noncompletion reason chips */}
      {notice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-medium space-y-2.5 ${
            notice.showReasonChips
              ? "bg-[var(--surface-subtle)] border border-border text-foreground"
              : "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              {!notice.showReasonChips && <Check size={15} />} {notice.text}
            </span>
            <div className="flex items-center gap-3 text-xs">
              {notice.noteId && (
                <button
                  type="button"
                  disabled={busyId === "undo"}
                  onClick={() => void undoNotice()}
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

          {notice.showReasonChips && notice.observationId && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60">
              <span className="text-xs text-muted mr-1">Remember why? (optional)</span>
              {SKIP_REASON_OPTIONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  disabled={busyId === "reason"}
                  onClick={() => void handleSkipReason(reason)}
                  className="rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                >
                  {reason}
                </button>
              ))}
            </div>
          )}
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
              — August organizes ongoing activities automatically.
            </p>
          </section>
        ) : (
          <>
            {/* A. CONTINUE WHERE YOU LEFT OFF — Highest-signal pending verification, setup step, or proactive reminder */}
            {(heroWork || heroContinuity || heroAttention) && (
              <section aria-labelledby="continue-heading" className="space-y-3">
                <h2
                  id="continue-heading"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-muted"
                >
                  Continue where you left off
                </h2>

                {heroWork && (
                  <div className="rounded-3xl bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 space-y-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                      {(workspaceNames.get(heroWork.project) || "Workspace").toUpperCase()} /{" "}
                      {heroWork.state === "Awaiting verification"
                        ? "READY TO TEST"
                        : heroWork.state.toUpperCase()}
                    </p>
                    <div className="space-y-1">
                      <h3 className="text-2xl leading-snug font-serif font-medium text-foreground">
                        {heroWork.title}
                      </h3>
                      {(heroWork.next || heroWork.comment) && (
                        <p className="text-[15px] text-muted leading-relaxed">
                          {shortenLine(heroWork.next || heroWork.comment, 140)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {heroWork.state === "Awaiting verification" ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === heroWork.id}
                            onClick={() =>
                              void updateWorkItem(
                                heroWork,
                                {
                                  state: "Completed",
                                  operation: "Verified",
                                  comment: "Verified working from Home.",
                                },
                                `Verified “${heroWork.title}”.`,
                              )
                            }
                            className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                          >
                            Works now
                          </button>
                          <button
                            type="button"
                            disabled={busyId === heroWork.id}
                            onClick={() =>
                              void updateWorkItem(
                                heroWork,
                                {
                                  state: "Failed verification",
                                  operation: "Failed",
                                  comment: "Still broken on test.",
                                },
                                `Marked “${heroWork.title}” as still broken.`,
                              )
                            }
                            className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/50 cursor-pointer disabled:opacity-50"
                          >
                            Still broken
                          </button>
                        </>
                      ) : (
                        <Link
                          href={`/activities/${encodeURIComponent(heroWork.project)}`}
                          className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95"
                        >
                          Continue
                        </Link>
                      )}
                      <Link
                        href={`/activities/${encodeURIComponent(heroWork.project)}`}
                        className="text-sm text-muted underline underline-offset-4 hover:text-foreground ml-1"
                      >
                        Open workspace
                      </Link>
                    </div>
                  </div>
                )}

                {heroContinuity && (
                  <div className="rounded-3xl bg-[var(--accent-soft)]/50 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                        {formatWorkspaceDisplayTitle(heroContinuity.activityName).toUpperCase()} ·{" "}
                        {heroContinuity.kind === "verification_open"
                          ? "ONE SMALL THING STILL WAITING"
                          : heroContinuity.kind === "habit_pattern"
                            ? "OBSERVATION"
                            : "NEXT STEP"}
                      </p>
                      <button
                        type="button"
                        onClick={() => dismissContinuity(heroContinuity.id)}
                        aria-label={`Dismiss ${heroContinuity.title}`}
                        className="text-muted hover:text-foreground cursor-pointer p-1"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-2xl font-serif font-medium text-foreground leading-snug">
                        {heroContinuity.title}
                      </h3>
                      <p className="text-[14.5px] text-muted leading-relaxed">
                        {heroContinuity.detail}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <Link
                        href={`/activities/${encodeURIComponent(heroContinuity.activityId)}`}
                        className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95"
                      >
                        {heroContinuity.primaryLabel}
                      </Link>
                      {heroContinuity.secondaryLabel && heroContinuity.taskId && (
                        <button
                          type="button"
                          disabled={busyId === heroContinuity.id}
                          onClick={() => void handleCompleteContinuity(heroContinuity)}
                          className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/50 cursor-pointer disabled:opacity-50"
                        >
                          {heroContinuity.secondaryLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => dismissContinuity(heroContinuity.id)}
                        className="rounded-xl px-3 py-2 text-sm text-muted hover:text-foreground cursor-pointer"
                      >
                        Later
                      </button>
                    </div>
                  </div>
                )}

                {heroAttention && (
                  <div className="rounded-3xl bg-[var(--accent-soft)]/50 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                        {formatWorkspaceDisplayTitle(heroAttention.activityName).toUpperCase()}
                      </p>
                      <button
                        type="button"
                        disabled={busyId === heroAttention.id}
                        onClick={async () => {
                          setBusyId(heroAttention.id);
                          try {
                            await runUniverseAction("attention_state", heroAttention.id, "dismissed");
                            refresh();
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        aria-label={`Dismiss ${heroAttention.title}`}
                        className="text-muted hover:text-foreground cursor-pointer p-1"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <h3 className="text-2xl font-serif font-medium text-foreground leading-snug">
                      {heroAttention.summary}
                    </h3>
                    {openAttentionSource === heroAttention.id && heroAttention.sources[0]?.quote && (
                      <blockquote className="text-xs text-muted border-l-2 border-accent pl-3">
                        {heroAttention.sources[0].quote}
                      </blockquote>
                    )}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/activities/${encodeURIComponent(heroAttention.activityId)}`}
                        className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95"
                      >
                        Continue
                      </Link>
                      {heroAttention.sources.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenAttentionSource(
                              openAttentionSource === heroAttention.id ? null : heroAttention.id,
                            )
                          }
                          className="text-xs text-muted hover:text-accent cursor-pointer ml-auto"
                        >
                          {openAttentionSource === heroAttention.id ? "Hide source" : "Source"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {extraContinuity.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-border/75 bg-surface px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-muted">
                        {formatWorkspaceDisplayTitle(c.activityName)}
                      </p>
                      <p className="text-sm font-medium text-foreground truncate">{c.title}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/activities/${encodeURIComponent(c.activityId)}`}
                        className="rounded-xl border border-border bg-[var(--surface-subtle)]/70 px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/50"
                      >
                        Continue
                      </Link>
                      <button
                        type="button"
                        onClick={() => dismissContinuity(c.id)}
                        className="text-xs text-muted hover:text-foreground cursor-pointer px-1"
                      >
                        Later
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* B. TODAY'S CHECK-INS — Inline contextual actions without leaving Home */}
            {todayCheckIns.length > 0 && (
              <section aria-labelledby="checkins-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2
                    id="checkins-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Today&apos;s check-ins
                  </h2>
                  <Link
                    href="/world"
                    className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                  >
                    My World <ArrowRight size={14} />
                  </Link>
                </div>

                <div className="divide-y divide-border/70 border-y border-border/70">
                  {todayCheckIns.map(({ activity, resolution, snapshot }) => {
                    const isHealth = resolution.practiceSubtype === "health_exercise";
                    const doneToday = snapshot.badgeText === "Today ✓";
                    return (
                      <div
                        key={activity.id}
                        className="py-4 flex flex-wrap items-center justify-between gap-4"
                      >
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
                            <p className="text-sm text-muted truncate mt-0.5">
                              {doneToday
                                ? snapshot.statusLine
                                : isHealth
                                  ? "Did you do a session today?"
                                  : "Did you practise today?"}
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
                                disabled={busyId === activity.id}
                                onClick={() => void handlePracticeCheckIn(activity, "completed", isHealth)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-foreground hover:bg-[var(--accent-soft)] hover:text-accent cursor-pointer disabled:opacity-50"
                              >
                                <Plus size={12} /> Log another
                              </button>
                            </>
                          ) : isHealth ? (
                            <button
                              type="button"
                              disabled={busyId === activity.id}
                              onClick={() => void handlePracticeCheckIn(activity, "completed", true)}
                              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                            >
                              Log session
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busyId === activity.id}
                                onClick={() => void handlePracticeCheckIn(activity, "completed", false)}
                                className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                disabled={busyId === activity.id}
                                onClick={() => void handlePracticeCheckIn(activity, "not_done", false)}
                                className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer disabled:opacity-50"
                              >
                                Not today
                              </button>
                              <button
                                type="button"
                                disabled={busyId === activity.id}
                                onClick={() => void handlePracticeCheckIn(activity, "later", false)}
                                className="rounded-xl px-2.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
                              >
                                Later
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* C. WHAT MOVED FORWARD — Real evidence-backed accomplishments today */}
            {todayMovedForward.length > 0 && (
              <section aria-labelledby="moved-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id="moved-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Today, you moved {todayMovedForward.length}{" "}
                    {todayMovedForward.length === 1 ? "thing" : "things"} forward.
                  </h2>
                  <Link
                    href="/journey"
                    className="text-sm text-muted hover:text-accent transition-colors"
                  >
                    Journey →
                  </Link>
                </div>
                <ul className="space-y-2">
                  {todayMovedForward.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 text-[15px] py-1"
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-accent shrink-0"
                      />
                      <Link
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="hover:text-accent transition-colors"
                      >
                        <span className="font-medium text-foreground">{item.activityName}</span>
                        {" — "}
                        <span className="text-muted">{item.text}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Quiet link to full overview when nothing urgent is pending */}
            {!heroWork && !heroContinuity && !heroAttention && todayCheckIns.length === 0 && (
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
