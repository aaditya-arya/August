"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Link2,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { ZeroPressureOnboarding } from "@/components/ZeroPressureOnboarding";
import { DayConstellation } from "@/components/DayConstellation";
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
import { sanitizeHttpUrl } from "@/lib/semantic-contract";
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

function defaultPlanDateTimeLocal(): string {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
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

type HomeNotice = {
  text: string;
  noteId?: string;
  undoChangeId?: string;
  undoCompletion?: { taskId?: string; activityId?: string };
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
  } = useActivities(true);
  const { board, error: boardError, ready: boardReady, load: reloadBoard } = useBoard();
  const { tasks } = useTasks();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<HomeNotice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [inlineReason, setInlineReason] = useState<InlineReasonPrompt | null>(null);
  const [changingRoutineId, setChangingRoutineId] = useState<string | null>(null);
  const [openSourceId, setOpenSourceId] = useState<string | null>(null);

  // Interactive Primary Focus card inline panels
  const [heroPanel, setHeroPanel] = useState<"none" | "prereq" | "plan" | "focus" | "link" | "more">("none");
  const [choiceDraft, setChoiceDraft] = useState("");
  const [compareHelpOpen, setCompareHelpOpen] = useState(false);
  const [planStartDraft, setPlanStartDraft] = useState(defaultPlanDateTimeLocal);
  const [planDurationDraft, setPlanDurationDraft] = useState("60");
  const [linkUrlDraft, setLinkUrlDraft] = useState("");
  const [linkLabelDraft, setLinkLabelDraft] = useState("");
  const [partialDraft, setPartialDraft] = useState("");
  const [timerState, setTimerState] = useState<{ startedAt: number | null; elapsedSec: number; running: boolean }>({
    startedAt: null,
    elapsedSec: 0,
    running: false,
  });
  const [timerNowTick, setTimerNowTick] = useState(() => Date.now());

  const [captureDraft, setCaptureDraft] = useState("");
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedIds());
  const [cachedPreferredName] = useState<string>(() => loadCachedPreferredName());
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

  // Optional live focus timer tick (never auto-completes!)
  useEffect(() => {
    if (!timerState.running) return;
    const id = setInterval(() => setTimerNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timerState.running]);

  const timerDisplaySec =
    timerState.running && timerState.startedAt
      ? timerState.elapsedSec + Math.max(0, Math.floor((timerNowTick - timerState.startedAt) / 1000))
      : timerState.elapsedSec;

  const serverPreferredName = data?.preferredName;
  useEffect(() => {
    if (typeof serverPreferredName === "string") {
      try {
        if (serverPreferredName) localStorage.setItem(PREFERRED_NAME_KEY, serverPreferredName);
        else localStorage.removeItem(PREFERRED_NAME_KEY);
      } catch {}
    }
  }, [serverPreferredName]);

  const effectivePreferredName =
    typeof serverPreferredName === "string" ? serverPreferredName : cachedPreferredName;

  const snap = data?.snapshot;
  const organization = data?.organization;

  const identityMap = useMemo(() => resolveWorkspaceIdentityMap(activities), [activities]);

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

  const primaryFocus = homePlan.primaryFocus;
  const secondaryAttention = homePlan.needsAttention.slice(1);

  const totalVisibleItems =
    homePlan.needsAttention.length +
    homePlan.continueWork.length +
    homePlan.todaysRoutines.length +
    homePlan.dayOutcomes.length;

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

  async function handleSavePrereqFromHero(
    activityId: string,
    payload: {
      prereqId: string;
      label: string;
      kind: "decision" | "artifact" | "action";
      status: "open" | "confirmed" | "removed" | "reopened";
      value?: string;
      candidates?: string[];
    },
    successText: string,
  ) {
    if (busyAction) return;
    setBusyAction(`prereq:${payload.prereqId}`);
    setActionError(null);
    try {
      const res = await runUniverseAction(
        "prereq_decision",
        activityId,
        JSON.stringify({ ...payload, confirmedAt: new Date().toISOString() }),
      );
      if (res?.error) throw new Error(res.error);
      if (payload.status === "confirmed" || payload.status === "removed") {
        setChoiceDraft("");
        setHeroPanel("none");
      }
      setNotice({
        text: successText,
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : "Could not save your decision. Your input is preserved.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSavePlanFromHero(activityId: string, cancelled = false) {
    if (busyAction) return;
    setBusyAction(`plan:${activityId}`);
    setActionError(null);
    try {
      const dur = Math.max(5, Math.min(720, Number(planDurationDraft) || 60));
      const startIso = cancelled ? new Date().toISOString() : new Date(planStartDraft).toISOString();
      const res = await runUniverseAction(
        "plan_block",
        activityId,
        JSON.stringify(
          cancelled
            ? { cancelled: true, confirmedAt: new Date().toISOString() }
            : { startIso, durationMinutes: dur, confirmedAt: new Date().toISOString() },
        ),
      );
      if (res?.error) throw new Error(res.error);
      setHeroPanel("none");
      setNotice({
        text: cancelled ? "Planned time removed." : `Planned ${dur} min in August.`,
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not save plan.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSavePartialFromHero(activityId: string) {
    if (busyAction) return;
    const mins = timerDisplaySec >= 60 ? Math.round(timerDisplaySec / 60) : null;
    const detail =
      partialDraft.trim() ||
      (mins ? `Worked ${mins} min — still in progress` : "Worked on this — still in progress");
    setBusyAction(`partial:${activityId}`);
    setActionError(null);
    try {
      const res = await runUniverseAction(
        "partial_work",
        activityId,
        JSON.stringify({
          id: `pw-${Date.now()}`,
          durationMinutes: mins,
          detail,
          occurredAt: new Date().toISOString(),
        }),
      );
      if (res?.error) throw new Error(res.error);
      setTimerState({ startedAt: null, elapsedSec: 0, running: false });
      setPartialDraft("");
      setHeroPanel("none");
      setNotice({
        text: "Partial work recorded.",
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not record partial work.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveLinkFromHero(
    activityId: string,
    existingLinks: Array<{ id: string; label: string; url: string }>,
  ) {
    const safe = sanitizeHttpUrl(linkUrlDraft);
    if (!safe) {
      setActionError("Enter a valid http:// or https:// URL.");
      return;
    }
    if (busyAction) return;
    setBusyAction(`link:${activityId}`);
    setActionError(null);
    try {
      const next = [
        ...existingLinks,
        { id: `lnk-${new Date().getTime()}`, label: linkLabelDraft.trim() || "Form link", url: safe },
      ];
      const res = await runUniverseAction("activity_links", activityId, JSON.stringify(next));
      if (res?.error) throw new Error(res.error);
      setLinkUrlDraft("");
      setLinkLabelDraft("");
      setHeroPanel("none");
      setNotice({
        text: "Saved destination link.",
        undoChangeId: typeof res?.changeId === "string" ? res.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not save link.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePracticeCheckIn(
    activity: ActivitySummary,
    mode: "completed" | "not_done" | "intentional_rest" | "later",
    isHealth: boolean,
  ) {
    if (busyAction) return;
    setBusyAction(`${activity.id}:${mode}`);
    setChangingRoutineId(null);
    setActionError(null);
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
          eventId: `home:${activity.id}:${mode}:${new Date().getTime()}`,
          occurredAt: new Date().toISOString(),
        }),
      );

      if (mode === "not_done" && typeof res?.observationId === "string") {
        setNotice(null);
        setInlineReason({
          activityId: activity.id,
          observationId: res.observationId,
          noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        });
      } else {
        if (inlineReason?.activityId === activity.id) setInlineReason(null);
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
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not record check-in.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleInlineSkipReason(prompt: InlineReasonPrompt, reason: string) {
    if (busyAction) return;
    setBusyAction(`reason:${prompt.activityId}:${reason}`);
    setActionError(null);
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
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not save reason.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUndoNotice() {
    if (!notice || busyAction) return;
    setBusyAction("undo");
    setActionError(null);
    try {
      if (notice.noteId) {
        const res = await fetch(`/api/notes?id=${encodeURIComponent(notice.noteId)}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Undo failed — keeping the current saved state.");
      } else if (notice.undoChangeId) {
        const res = await runUniverseAction("undo_change", notice.undoChangeId, "undo");
        if (res?.error) throw new Error(res.error);
      } else if (notice.undoCompletion) {
        if (notice.undoCompletion.taskId) {
          await updateTask(notice.undoCompletion.taskId, { completed: false });
        }
        if (notice.undoCompletion.activityId) {
          await runUniverseAction("resume", notice.undoCompletion.activityId, "resume");
        }
      }
      setNotice(null);
      setChangingRoutineId(null);
      await refreshAll();
    } catch (e) {
      setActionError(
        e instanceof Error
          ? e.message
          : "Could not undo that action — showing the true persisted state.",
      );
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function undoNoteById(noteId: string, clearInline = false) {
    if (busyAction) return;
    setBusyAction(`undo:${noteId}`);
    setActionError(null);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(noteId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Undo failed — keeping the saved entry.");
      if (clearInline) setInlineReason(null);
      setChangingRoutineId(null);
      setNotice(null);
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not undo.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteAttentionTask(item: HomeAttentionItem) {
    if (busyAction) return;
    setBusyAction(`complete:${item.id}`);
    setActionError(null);
    try {
      if (item.taskId) {
        await updateTask(item.taskId, { completed: true });
      }
      if (item.activityId && (item.kind === "task_deadline" || item.kind === "responsibility")) {
        await runUniverseAction("conclude", item.activityId, "conclude");
      }
      setHeroPanel("none");
      setNotice({
        text: `Completed “${item.title}”.`,
        undoCompletion: { taskId: item.taskId, activityId: item.activityId },
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not complete item.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteNextSetupStep(item: HomeContinueItem) {
    const step = item.nextStep;
    if (!step || busyAction) return;
    setBusyAction(`step:${item.id}`);
    setActionError(null);
    try {
      if (step.taskId && step.subtaskId) {
        const parentTask = tasks.find((t) => t.id === step.taskId);
        if (parentTask) {
          const nextSubtasks = parentTask.subtasks.map((st) =>
            st.id === step.subtaskId ? { ...st, completed: true, completed_at: new Date().toISOString() } : st,
          );
          await updateTask(parentTask.id, { subtasks: nextSubtasks });
        }
      } else if (step.taskId) {
        await updateTask(step.taskId, { completed: true });
      }
      setNotice({ text: `Completed “${step.title}” in ${item.title}.` });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not update step.");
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
    setActionError(null);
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
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not update work item.");
    } finally {
      setBusyAction(null);
    }
  }

  const mm = String(Math.floor(timerDisplaySec / 60)).padStart(2, "0");
  const ss = String(timerDisplaySec % 60).padStart(2, "0");

  return (
    <div className="mx-auto w-full max-w-[960px] px-5 py-7 md:px-10 md:py-10 space-y-8">
      {/* Personal Greeting */}
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
        </p>
        <h1 className="text-3xl md:text-[42px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
          {homePlan.greetingText}
        </h1>
      </header>

      {/* Recoverable Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quiet status toast with Undo */}
      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={15} /> {notice.text}
          </span>
          <div className="flex items-center gap-3 text-xs">
            {(notice.noteId || notice.undoChangeId || notice.undoCompletion) && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void handleUndoNotice()}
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

      {/* Natural Quick Capture — reflects organized updates in place without reload */}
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
              — August remembers naturally and only surfaces actions when useful.
            </p>
          </section>
        ) : (
          <>
            {/* ABOVE THE FOLD: Primary Action paired with compact interactive Day Constellation */}
            {(primaryFocus || homePlan.dayOutcomes.length > 0) && (
              <div
                className={
                  primaryFocus
                    ? "grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5 items-start"
                    : "grid grid-cols-1"
                }
              >
                {/* PRIMARY FOCUS CARD (First on narrow screens!) */}
                {primaryFocus && (
                  <section
                    aria-labelledby="attention-heading"
                    data-testid="primary-focus-card"
                    className="space-y-3"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        id="attention-heading"
                        className="text-xl font-serif font-medium text-foreground tracking-tight"
                      >
                        Needs your attention
                      </h2>
                      <Link
                        href="/tasks"
                        className="text-xs text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                      >
                        Tasks <ArrowRight size={13} />
                      </Link>
                    </div>

                    {(() => {
                      const item = primaryFocus;
                      const proj = item.projection;
                      const activePrereq = proj?.openPrerequisite || proj?.confirmedPrerequisite || null;
                      const isCompleting = busyAction === `complete:${item.id}`;
                      const showProjectedFlow = Boolean(
                        proj &&
                          (proj.openPrerequisite ||
                            proj.confirmedPrerequisite ||
                            proj.effortEstimateMinutes ||
                            proj.latestPartialWork ||
                            proj.plannedBlock),
                      );

                      return (
                        <div
                          data-testid={`attention-item-${item.id}`}
                          className={`rounded-3xl border p-5 md:p-6 space-y-4 shadow-[var(--paper-shadow)] ${
                            item.isHighPriority || item.isPastDeadline
                              ? "bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border-accent/25"
                              : "bg-surface border-border/80"
                          }`}
                        >
                          {/* Top metadata row: Title + Priority · Due date */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <Link
                                  href={
                                    item.activityId
                                      ? `/activities/${encodeURIComponent(item.activityId)}`
                                      : "/tasks"
                                  }
                                  className="text-xl font-serif font-medium text-foreground hover:text-accent transition-colors"
                                >
                                  {item.title}
                                </Link>
                              </div>

                              {/* Concise metadata badges */}
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {item.isHighPriority && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                                    <Flag size={10} /> Priority
                                  </span>
                                )}
                                {item.dueDateLabel && (
                                  <span
                                    className={`inline-flex items-center gap-1 ${
                                      item.isPastDeadline
                                        ? "text-amber-700 dark:text-amber-400 font-medium"
                                        : "text-muted"
                                    }`}
                                  >
                                    <Calendar size={11} /> {item.dueDateLabel}
                                  </span>
                                )}
                              </div>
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

                          {/* Evidence-driven next decision/action copy */}
                          <div className="space-y-1">
                            {showProjectedFlow && proj ? (
                              <>
                                <p
                                  data-testid="primary-focus-headline"
                                  className="text-[16px] font-semibold text-foreground leading-snug"
                                >
                                  {proj.headline}
                                </p>
                                {proj.subline && (
                                  <p
                                    data-testid="primary-focus-subline"
                                    className="text-sm text-muted leading-relaxed"
                                  >
                                    {proj.subline}
                                  </p>
                                )}
                              </>
                            ) : (
                              <>
                                {item.kind === "work_verification" && (
                                  <p className="text-xs font-semibold uppercase tracking-[0.11em] text-accent">
                                    {item.subtitle}
                                  </p>
                                )}
                                {item.secondaryLine && (
                                  <p className="text-sm text-muted">{shortenLine(item.secondaryLine, 140)}</p>
                                )}
                              </>
                            )}
                          </div>

                          {/* Primary & Secondary Action Buttons */}
                          {showProjectedFlow && proj && item.activityId ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {proj.primaryAction.id === "resolve_prerequisite" && activePrereq && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHeroPanel(heroPanel === "prereq" ? "none" : "prereq")
                                  }
                                  className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                >
                                  {proj.primaryAction.label}
                                </button>
                              )}

                              {proj.primaryAction.id === "open_resource" && proj.primaryAction.url && (
                                <a
                                  href={proj.primaryAction.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                                >
                                  {proj.primaryAction.label} <ExternalLink size={12} />
                                </a>
                              )}

                              {(proj.primaryAction.id === "start_focus" ||
                                proj.primaryAction.id === "resume_partial") && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHeroPanel(heroPanel === "focus" ? "none" : "focus")
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                >
                                  <Play size={12} /> {proj.primaryAction.label}
                                </button>
                              )}

                              {(proj.primaryAction.id === "mark_complete" ||
                                proj.primaryAction.id === "submit_goal") && (
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() => void handleCompleteAttentionTask(item)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                >
                                  <CheckCircle2 size={13} /> {proj.primaryAction.label}
                                </button>
                              )}

                              {/* Secondary action */}
                              {proj.secondaryAction?.id === "plan_time" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPlanDurationDraft(String(proj.secondaryAction?.durationMinutes || 60));
                                    setHeroPanel(heroPanel === "plan" ? "none" : "plan");
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                >
                                  <Clock size={12} /> {proj.secondaryAction.label}
                                </button>
                              )}

                              {proj.secondaryAction?.id === "start_focus" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHeroPanel(heroPanel === "focus" ? "none" : "focus")
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                >
                                  <Play size={12} /> Start focus
                                </button>
                              )}

                              {proj.secondaryAction?.id === "add_link" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHeroPanel(heroPanel === "link" ? "none" : "link")
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                                >
                                  <Link2 size={12} /> Add link
                                </button>
                              )}

                              <button
                                type="button"
                                aria-expanded={heroPanel === "more"}
                                onClick={() => setHeroPanel(heroPanel === "more" ? "none" : "more")}
                                className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-muted hover:text-foreground hover:border-accent/45 cursor-pointer"
                              >
                                <MoreHorizontal size={13} /> More
                              </button>
                            </div>
                          ) : item.kind === "work_verification" && item.workItem ? (
                            <div className="flex flex-wrap items-center gap-2">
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
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                aria-busy={isCompleting}
                                onClick={() => void handleCompleteAttentionTask(item)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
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
                            </div>
                          )}

                          {openSourceId === item.id && item.sourceQuote && (
                            <blockquote className="text-xs text-muted border-l-2 border-accent/60 pl-3 italic">
                              “{item.sourceQuote}”
                            </blockquote>
                          )}

                          {/* INLINE PANEL: Choose Prerequisite (e.g. Choose title) */}
                          {heroPanel === "prereq" && activePrereq && item.activityId && (
                            <div
                              data-testid="home-prereq-panel"
                              className="rounded-2xl border border-border bg-surface p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-foreground">
                                  {activePrereq.label}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setCompareHelpOpen((v) => !v)}
                                  className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-accent cursor-pointer"
                                >
                                  <Sparkles size={11} />
                                  {compareHelpOpen ? "Hide help" : "Help compare ideas"}
                                </button>
                              </div>

                              {compareHelpOpen && (
                                <p className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-muted">
                                  Save candidates below to compare — nothing is marked chosen until you confirm.
                                </p>
                              )}

                              {activePrereq.candidates && activePrereq.candidates.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {activePrereq.candidates.map((cand) => (
                                    <button
                                      key={cand}
                                      type="button"
                                      disabled={Boolean(busyAction)}
                                      onClick={() =>
                                        void handleSavePrereqFromHero(
                                          item.activityId!,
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
                                      className="rounded-xl border border-border bg-[var(--surface-subtle)]/70 px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent cursor-pointer"
                                    >
                                      {cand}
                                    </button>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={choiceDraft}
                                  onChange={(e) => setChoiceDraft(e.target.value)}
                                  placeholder="Type title or candidate…"
                                  className="flex-1 min-w-[170px] rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
                                />
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction) || !choiceDraft.trim()}
                                  onClick={() =>
                                    void handleSavePrereqFromHero(
                                      item.activityId!,
                                      {
                                        prereqId: activePrereq.id,
                                        label: activePrereq.label,
                                        kind: activePrereq.kind,
                                        status: "confirmed",
                                        value: choiceDraft.trim(),
                                        candidates: activePrereq.candidates,
                                      },
                                      `Title confirmed — ${choiceDraft.trim()}.`,
                                    )
                                  }
                                  className="rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white dark:text-background disabled:opacity-45 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction) || !choiceDraft.trim()}
                                  onClick={() => {
                                    const next = [
                                      ...new Set([...(activePrereq.candidates || []), choiceDraft.trim()]),
                                    ];
                                    setChoiceDraft("");
                                    void handleSavePrereqFromHero(
                                      item.activityId!,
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
                                  className="rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-medium text-foreground hover:border-accent/45 disabled:opacity-45 cursor-pointer"
                                >
                                  Save candidate
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60 text-xs">
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    void handleSavePrereqFromHero(
                                      item.activityId!,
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
                                  className="rounded-lg border border-border bg-[var(--surface-subtle)]/70 px-2.5 py-1 font-medium text-foreground hover:border-accent/45 cursor-pointer"
                                >
                                  Already decided
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    void handleSavePrereqFromHero(
                                      item.activityId!,
                                      {
                                        prereqId: activePrereq.id,
                                        label: activePrereq.label,
                                        kind: activePrereq.kind,
                                        status: "removed",
                                      },
                                      "Removed prerequisite.",
                                    )
                                  }
                                  className="inline-flex items-center gap-1 text-muted hover:text-rose-600 cursor-pointer px-1.5 py-1"
                                >
                                  <Trash2 size={11} /> Remove
                                </button>
                              </div>
                            </div>
                          )}

                          {/* INLINE PANEL: Plan Time */}
                          {heroPanel === "plan" && item.activityId && (
                            <div
                              data-testid="home-plan-panel"
                              className="rounded-2xl border border-border bg-surface p-4 space-y-3"
                            >
                              <p className="text-xs font-semibold text-foreground">
                                Plan an in-app block (no external calendar write without confirmation)
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="datetime-local"
                                  aria-label="Planned start time"
                                  value={planStartDraft}
                                  onChange={(e) => setPlanStartDraft(e.target.value)}
                                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                                />
                                <input
                                  type="number"
                                  aria-label="Planned duration minutes"
                                  min={5}
                                  max={720}
                                  value={planDurationDraft}
                                  onChange={(e) => setPlanDurationDraft(e.target.value)}
                                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                                />
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() => void handleSavePlanFromHero(item.activityId!, false)}
                                  className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                                >
                                  Confirm plan
                                </button>
                                {proj?.plannedBlock && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => void handleSavePlanFromHero(item.activityId!, true)}
                                    className="rounded-xl border border-border px-3 py-1.5 text-xs text-rose-600 cursor-pointer"
                                  >
                                    Cancel plan
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setHeroPanel("none")}
                                  className="text-xs text-muted hover:text-foreground px-2 py-1.5 cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                            </div>
                          )}

                          {/* INLINE PANEL: Focus & Partial Work */}
                          {heroPanel === "focus" && item.activityId && (
                            <div
                              data-testid="home-focus-panel"
                              className="rounded-2xl border border-border bg-surface p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-foreground">Focus session</p>
                                <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                                  {mm}:{ss}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {!timerState.running ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTimerState((t) => ({ ...t, startedAt: Date.now(), running: true }))
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                                  >
                                    <Play size={11} /> {timerDisplaySec > 0 ? "Resume" : "Start timer"}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTimerState((t) => ({
                                        startedAt: null,
                                        elapsedSec: t.startedAt
                                          ? t.elapsedSec + Math.floor((Date.now() - t.startedAt) / 1000)
                                          : t.elapsedSec,
                                        running: false,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
                                  >
                                    <Pause size={11} /> Pause
                                  </button>
                                )}
                                {timerDisplaySec > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTimerState({ startedAt: null, elapsedSec: 0, running: false })
                                    }
                                    className="text-xs text-muted hover:text-foreground px-2 py-1 cursor-pointer"
                                  >
                                    Discard
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                                <input
                                  type="text"
                                  value={partialDraft}
                                  onChange={(e) => setPartialDraft(e.target.value)}
                                  placeholder="Optional note (e.g. half done)…"
                                  className="flex-1 min-w-[160px] rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                                />
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() => void handleSavePartialFromHero(item.activityId!)}
                                  className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
                                >
                                  Save partial
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() => void handleCompleteAttentionTask(item)}
                                  className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                                >
                                  Mark complete
                                </button>
                              </div>
                            </div>
                          )}

                          {/* INLINE PANEL: Add HTTP(S) Link */}
                          {heroPanel === "link" && item.activityId && proj && (
                            <div
                              data-testid="home-link-panel"
                              className="rounded-2xl border border-border bg-surface p-4 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="url"
                                  value={linkUrlDraft}
                                  onChange={(e) => setLinkUrlDraft(e.target.value)}
                                  placeholder="https://…"
                                  className="flex-1 min-w-[180px] rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                                />
                                <input
                                  type="text"
                                  value={linkLabelDraft}
                                  onChange={(e) => setLinkLabelDraft(e.target.value)}
                                  placeholder="Label (optional)"
                                  className="w-32 rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                                />
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    void handleSaveLinkFromHero(item.activityId!, proj.savedLinks)
                                  }
                                  className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          )}

                          {/* INLINE PANEL: More Menu */}
                          {heroPanel === "more" && item.activityId && (
                            <div
                              data-testid="home-more-panel"
                              className="rounded-2xl border border-border bg-surface p-3 flex flex-wrap items-center gap-2 text-xs"
                            >
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleCompleteAttentionTask(item)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 font-medium text-foreground hover:text-accent cursor-pointer"
                              >
                                <CheckCircle2 size={12} /> Already completed
                              </button>
                              {activePrereq?.status === "confirmed" && (
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    void handleSavePrereqFromHero(
                                      item.activityId!,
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
                                  className="rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/45 cursor-pointer"
                                >
                                  Change title
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setHeroPanel("link")}
                                className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/45 cursor-pointer"
                              >
                                <Link2 size={12} /> Add link
                              </button>
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="rounded-xl border border-border px-3 py-1.5 text-foreground hover:border-accent/45"
                              >
                                Open details →
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </section>
                )}

                {/* COMPACT INTERACTIVE DAY CONSTELLATION (Section 10B) */}
                <DayConstellation
                  outcomes={homePlan.dayOutcomes}
                  suggestionLabel={primaryFocus?.title || homePlan.continueWork[0]?.title || null}
                  onSuggestionClick={
                    primaryFocus
                      ? () =>
                          setHeroPanel(
                            primaryFocus.projection?.openPrerequisite ? "prereq" : "focus",
                          )
                      : undefined
                  }
                />
              </div>
            )}

            {/* ADDITIONAL URGENT ITEMS (never bury a second urgent deadline!) */}
            {secondaryAttention.length > 0 && (
              <section aria-label="Also needing attention" className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                  Also urgent
                </h2>
                <div className="divide-y divide-border/70 border-y border-border/70">
                  {secondaryAttention.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`attention-item-${item.id}`}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={
                              item.activityId
                                ? `/activities/${encodeURIComponent(item.activityId)}`
                                : "/tasks"
                            }
                            className="text-[15px] font-semibold text-foreground hover:text-accent"
                          >
                            {item.title}
                          </Link>
                          {item.isHighPriority && (
                            <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">
                              Priority
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted">{item.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(item.kind === "task_deadline" || item.kind === "responsibility") && (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => void handleCompleteAttentionTask(item)}
                            className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                          >
                            Mark complete
                          </button>
                        )}
                        <Link
                          href={
                            item.activityId
                              ? `/activities/${encodeURIComponent(item.activityId)}`
                              : "/tasks"
                          }
                          className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/45"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* CONTINUE — Setup projects & active resumable work */}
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
                        className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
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

            {/* TODAY'S ROUTINES — EXCLUSIVELY authorized practices */}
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

                    let statusText = isHealth
                      ? "Did you do a session today?"
                      : "Did you practise today?";
                    if (doneToday) statusText = snapshot.statusLine;
                    else if (isAwaitingReason) statusText = "No practice today.";
                    else if (dailyState.status === "not_done") {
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

                        {isAwaitingReason && inlineReason && (
                          <div
                            data-testid={`inline-reason-picker-${activity.id}`}
                            className="pl-[54px] flex flex-wrap items-center gap-1.5"
                          >
                            <span className="text-xs text-muted mr-1">Optional reason:</span>
                            {SKIP_REASON_OPTIONS.map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleInlineSkipReason(inlineReason, reason)}
                                className="rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent/50 cursor-pointer"
                              >
                                {reason}
                              </button>
                            ))}
                          </div>
                        )}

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

            {/* RECENT PROGRESS SUMMARY (Multi-day only) */}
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
                <Link href="/journey" className="text-xs font-medium text-accent hover:underline">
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
