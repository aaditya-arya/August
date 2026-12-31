"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  EyeOff,
  Flag,
  Link2,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { IllustratedDayScene } from "@/components/IllustratedDayScene";
import { WritingSurface } from "@/components/WritingSurface";
import { ReminderSheet } from "@/components/ReminderSheet";
import {
  getWorkspaceTintStyle,
  resolveWorkspaceMotif,
  WorkspaceArtThumb,
  WorkspaceMiniature,
} from "@/components/WorkspaceArt";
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
  type HomeRoutineItem,
} from "@/lib/home-ranking";
import { sanitizeHttpUrl } from "@/lib/semantic-contract";
import { getDeviceInAppOnlyLabel } from "@/lib/push-client";
import {
  formatSlotTime,
  formatTimeInTimezone,
  localClockInTz,
  type DailyReminderSummary,
} from "@/lib/reminders";
import {
  formatWorkspaceDisplayTitle,
} from "@/lib/workspace-identity";
import { getPushClientStatus } from "@/lib/push-client";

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

type HomeNotice = {
  text: string;
  noteId?: string;
  undoChangeId?: string;
  undoCompletion?: { taskIds?: string[]; activityId?: string };
};

export default function HomePage() {
  const router = useRouter();
  const user = useAccount();
  const { data, loading, error, refresh } = useReopenOverview(14);
  const {
    activities,
    loading: activitiesLoading,
    error: activitiesError,
    refresh: refreshActivities,
  } = useActivities(true);
  const { board, error: boardError, ready: boardReady, load: reloadBoard } = useBoard();
  const { tasks } = useTasks();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<HomeNotice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [moreExpanded, setMoreExpanded] = useState(false);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [hasPushChannel, setHasPushChannel] = useState(false);

  // Reminder sheet modal state
  const [reminderSheetActivityId, setReminderSheetActivityId] = useState<string | null>(null);

  // Interactive Primary Obligation inline panels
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

  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedIds());
  const [cachedPreferredName] = useState<string>(() => loadCachedPreferredName());
  const [today] = useState(() => new Date());
  const [visitSeed] = useState(() => Math.floor(Date.now() / 60_000));

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  useEffect(() => {
    let active = true;
    getPushClientStatus()
      .then((st) => {
        if (active) setHasPushChannel(Boolean(st.subscribed && st.serverConfigured));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Listen to Service Worker push display/open messages (never auto-completes work!)
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "AUGUST_REMINDER_DISPLAYED" && msg.activityId) {
        fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ack_displayed",
            activityId: msg.activityId,
            occurrenceKey: msg.occurrenceKey || "",
            timezone,
          }),
        }).catch(() => {});
        refresh();
        refreshActivities();
      } else if (msg.type === "AUGUST_REMINDER_OPENED" && msg.activityId) {
        fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ack_opened",
            activityId: msg.activityId,
            occurrenceKey: msg.occurrenceKey || "",
            timezone,
          }),
        }).catch(() => {});
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [timezone, refresh, refreshActivities]);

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

  const dismissedPrompts = useMemo(
    () => new Set<string>(data?.dismissedPrompts || []),
    [data?.dismissedPrompts],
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
        dismissedPrompts,
        quietMode: Boolean(data?.quietMode),
        hasPushChannel,
        visitSeed,
      }),
    [
      tasks,
      activities,
      board.items,
      board.flows,
      data?.developments?.items,
      data?.quietMode,
      snap?.attentionItems,
      effectivePreferredName,
      user,
      today,
      timezone,
      dismissedIds,
      dismissedPrompts,
      hasPushChannel,
      visitSeed,
    ],
  );

  const primaryFocus = homePlan.primaryFocus;
  const primaryDueReminder = homePlan.dueReminders[0] || null;
  const featuredReminder =
    primaryDueReminder ||
    homePlan.todaysRoutines.find((r) => r.reminder.needsTimeSelection) ||
    homePlan.todaysRoutines[0] ||
    null;
  const secondaryAttention = homePlan.needsAttention.slice(1);
  const nonDueRoutines = homePlan.todaysRoutines.filter(
    (r) => !featuredReminder || r.activity.id !== featuredReminder.activity.id,
  );
  const extraDueReminders = homePlan.dueReminders.filter(
    (r) => !featuredReminder || r.activity.id !== featuredReminder.activity.id,
  );
  const [dismissedOrgKey, setDismissedOrgKey] = useState<string | null>(null);
  const [retryingOrg, setRetryingOrg] = useState(false);

  // Reusable reminder windows from user's other active schedules
  const reusableReminderWindows = useMemo(() => {
    const out: Array<{ label: string; slots: string[] }> = [];
    const seen = new Set<string>();
    for (const r of homePlan.todaysRoutines) {
      const s = r.reminder.schedule?.slots || [];
      if (!s.length) continue;
      const key = s.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ label: `${r.title} times`, slots: s });
    }
    return out;
  }, [homePlan.todaysRoutines]);

  // Active reminder summary for the open ReminderSheet
  const activeReminderSheetSummary: DailyReminderSummary | null = useMemo(() => {
    if (!reminderSheetActivityId) return null;
    const routineMatch = homePlan.todaysRoutines.find((r) => r.activity.id === reminderSheetActivityId);
    if (routineMatch) return routineMatch.reminder;
    const act = activities.find((a) => a.id === reminderSheetActivityId);
    if (!act) return null;
    return {
      activityId: act.id,
      activityName: formatWorkspaceDisplayTitle(act.name),
      dateKey: homePlan.todayKey,
      timezone,
      schedule: (act.reminderSchedule as DailyReminderSummary["schedule"]) || null,
      timesPerDay: act.recurrencePreference?.timesPerDay ?? null,
      frequencyLabel: act.recurrencePreference?.frequency || null,
      loggedCount: 0,
      targetCount: act.recurrencePreference?.timesPerDay ?? null,
      skippedCount: 0,
      allResolvedToday: false,
      dueOccurrence: null,
      nextOccurrence: null,
      nextTomorrowLabel: null,
      occurrences: [],
      dayParts: [],
      remainingDayParts: [],
      dayPartStates: [],
      hasTimedAlerts: false,
      statusLine: "",
      bellLabel: null,
      needsTimeSelection: true,
      needsReminderOffer: false,
    };
  }, [reminderSheetActivityId, homePlan.todaysRoutines, homePlan.todayKey, activities, timezone]);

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

  async function handleDismissPrompt(promptId: string) {
    dismissLocalItem(`prompt:${promptId}`);
    try {
      await runUniverseAction("dismiss_prompt", promptId, "dismiss");
    } catch {}
  }

  async function handleQuickLaterReminder(activityId: string, laterIso: string) {
    const act = activities.find((a) => a.id === activityId);
    const slotHHmm = localClockInTz(laterIso, timezone);
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_schedule",
        activityId,
        status: "active",
        timesPerDay: 1,
        frequencyLabel: "Daily",
        slots: [slotHHmm],
        timezone,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setNotice({
        text: `Reminder set for ${formatSlotTime(slotHHmm)} (${formatWorkspaceDisplayTitle(act?.name || "reminder")}).`,
        undoChangeId: typeof json.changeId === "string" ? json.changeId : undefined,
      });
      await refreshAll();
    }
  }

  async function handleLogRoutineSession(routine: HomeRoutineItem) {
    if (busyAction) return;
    const activity = routine.activity;
    const occKey = routine.reminder.dueOccurrence?.occurrenceKey;
    setBusyAction(`log:${activity.id}`);
    setActionError(null);
    try {
      const occurredAt = new Date().toISOString();
      const res = await runUniverseAction(
        "quick_action_log",
        activity.id,
        JSON.stringify({
          actionId: "practice_session",
          label: routine.isHealth ? "Session recorded" : "Practised",
          behavior: "interaction",
          incrementCounter: true,
          checkInState: "completed",
          count: 1,
          note: occKey ? `occ:${occKey}` : undefined,
          eventId: `home:${activity.id}:${occKey || "session"}:${occurredAt}`,
          occurredAt,
        }),
      );
      if (occKey) {
        await fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ack_opened",
            activityId: activity.id,
            occurrenceKey: occKey,
            timezone,
          }),
        }).catch(() => {});
      }
      const nextCount = routine.reminder.loggedCount + 1;
      const target = routine.reminder.targetCount;
      setNotice({
        text:
          target && nextCount >= target
            ? `${nextCount} of ${target} logged today for ${routine.title}. Today's reminders complete.`
            : target
              ? `Logged (${nextCount} of ${target}) for ${routine.title}.`
              : `Logged session for ${routine.title}.`,
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not log session.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSnoozeDueOccurrence(routine: HomeRoutineItem, minutes = 30) {
    const due = routine.reminder.dueOccurrence;
    if (!due || busyAction) return;
    setBusyAction(`snooze:${due.occurrenceKey}`);
    setActionError(null);
    try {
      const snoozeUntilIso = new Date(Date.now() + minutes * 60_000).toISOString();
      const snoozeLabel = formatTimeInTimezone(snoozeUntilIso, timezone);
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "snooze",
          activityId: routine.activity.id,
          occurrenceKey: due.occurrenceKey,
          dateKey: due.dateKey,
          slot: due.slot,
          snoozeUntilIso,
          timezone,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not snooze reminder.");
      setNotice({
        text: `${routine.title} snoozed until ${snoozeLabel}.`,
        undoChangeId: typeof json.changeId === "string" ? json.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not snooze reminder.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSkipDueOccurrence(routine: HomeRoutineItem) {
    const due = routine.reminder.dueOccurrence;
    if (!due || busyAction) return;
    setBusyAction(`skip:${due.occurrenceKey}`);
    setActionError(null);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "skip",
          activityId: routine.activity.id,
          occurrenceKey: due.occurrenceKey,
          dateKey: due.dateKey,
          slot: due.slot,
          timezone,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not skip this occurrence.");
      setNotice({
        text: `Skipped ${due.slotLabel} occurrence for ${routine.title} (not counted as a session).`,
        undoChangeId: typeof json.changeId === "string" ? json.changeId : undefined,
      });
      await refreshAll();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not skip occurrence.");
    } finally {
      setBusyAction(null);
    }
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
        text: "Partial work recorded (not marked complete).",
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
        { id: `lnk-${Date.now()}`, label: linkLabelDraft.trim() || "Form link", url: safe },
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
        for (const tid of notice.undoCompletion.taskIds || []) {
          await updateTask(tid, { completed: false });
        }
        if (notice.undoCompletion.activityId) {
          await runUniverseAction("resume", notice.undoCompletion.activityId, "resume");
        }
      }
      setNotice(null);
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

  async function handleCompleteAttentionTask(item: HomeAttentionItem) {
    if (busyAction) return;
    setBusyAction(`complete:${item.id}`);
    setActionError(null);
    try {
      const taskIds = item.mergedTaskIds?.length
        ? item.mergedTaskIds
        : item.taskId
          ? [item.taskId]
          : [];
      for (const tid of taskIds) {
        await updateTask(tid, { completed: true });
      }
      if (item.activityId && (item.kind === "task_deadline" || item.kind === "responsibility")) {
        await runUniverseAction("conclude", item.activityId, "conclude");
      }
      setHeroPanel("none");
      setNotice({
        text: `Completed “${item.title}”.`,
        undoCompletion: { taskIds, activityId: item.activityId },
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

  async function copyChosenTitle(val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedTitle(true);
      setTimeout(() => setCopiedTitle(false), 1800);
    } catch {}
  }

  const mm = String(Math.floor(timerDisplaySec / 60)).padStart(2, "0");
  const ss = String(timerDisplaySec % 60).padStart(2, "0");

  const hasNowItems = Boolean(featuredReminder || primaryFocus);
  const moreCount =
    extraDueReminders.length +
    nonDueRoutines.length +
    secondaryAttention.length +
    homePlan.continueWork.length;

  const formattedToday = format(today, "EEE, d MMM");
  const orgKey = organization
    ? `${organization.state}:${(organization.pendingNoteIds || []).join(",")}:${(organization.failedNoteIds || []).join(",")}:${organization.pendingCount}:${organization.failedCount}`
    : null;
  const showOrgBanner = Boolean(
    organization &&
      (organization.state === "processing" || organization.state === "failed") &&
      (organization.pendingCount > 0 || organization.failedCount > 0) &&
      dismissedOrgKey !== orgKey,
  );
  const sectionHeading = primaryFocus?.compactMetaLine && /due (today|tomorrow)/i.test(primaryFocus.compactMetaLine)
    ? "Before tomorrow"
    : "What matters right now";
  const hasLeftColumn = Boolean(primaryFocus || moreCount > 0);
  const hasRightColumn = Boolean(featuredReminder || homePlan.resurfacedMemory);
  const useTwoColumns = hasLeftColumn && hasRightColumn;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-0 md:px-8 lg:px-10 md:py-6 pb-8 space-y-5 sm:space-y-6">
      {/* CONTINUOUS V2 SCENE + INTEGRATED COMPOSER */}
      <div className="space-y-0">
        <IllustratedDayScene
          period={homePlan.scenePeriod}
          dateLabel={formattedToday}
          greetingText={homePlan.greetingText}
          outcomes={homePlan.dayOutcomes}
          memories={homePlan.dayMemories}
          dueReminderCount={homePlan.dueReminders.length}
          loading={loading || activitiesLoading}
          onBellClick={() => {
            if (featuredReminder) {
              setReminderSheetActivityId(featuredReminder.activity.id);
            } else {
              router.push("/settings#reminders");
            }
          }}
          onUnpinMemory={async (actId) => {
            await runUniverseAction("day_pin", actId, "unpin");
            await refreshAll();
          }}
          onHideMemory={async (actId) => {
            await runUniverseAction("day_pin", actId, "hide");
            await refreshAll();
          }}
        />

        <WritingSurface
          variant="integrated"
          prompt={homePlan.writingPrompt}
          onDismissPrompt={(id) => void handleDismissPrompt(id)}
          onSaved={() => {
            setNotice(null);
            setDismissedOrgKey(null);
            void refreshAll();
          }}
          onOpenReminderPicker={(actId) => setReminderSheetActivityId(actId)}
          onQuickLaterReminder={handleQuickLaterReminder}
          timezone={timezone}
        />
      </div>

      {/* Main Content Container (padded cleanly on mobile, flush with 1200px panorama on desktop) */}
      <div className="px-4 sm:px-6 md:px-0 space-y-5 sm:space-y-6">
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
              className="text-xs underline cursor-pointer shrink-0 min-h-[40px] px-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Quiet Status Toast with Undo */}
        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2">
              <Check size={15} className="shrink-0" /> {notice.text}
            </span>
            <div className="flex items-center gap-3 text-xs">
              {(notice.noteId || notice.undoChangeId || notice.undoCompletion) && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleUndoNotice()}
                  className="min-h-[38px] inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                >
                  <Undo2 size={12} /> Undo
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="min-h-[38px] opacity-75 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Compact item-specific Organizing Strip with Safe Retry (never re-submits original!) */}
        {showOrgBanner && organization && (
          <div
            role="status"
            data-testid="scoped-organizing-banner"
            className="rounded-2xl border border-border/75 bg-surface px-3.5 py-2 text-xs text-foreground flex flex-wrap items-center justify-between gap-2 shadow-xs"
          >
            <span className="text-muted min-w-0">
              {organization.state === "processing"
                ? `Organizing ${organization.pendingCount} recent ${organization.pendingCount === 1 ? "note" : "notes"}…`
                : `Saved to August · ${organization.failedCount} ${organization.failedCount === 1 ? "note needs" : "notes need"} a retry.`}
              {" "}
              <Link href="/journal" className="text-accent font-medium hover:underline">
                View entry
              </Link>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={retryingOrg}
                onClick={async () => {
                  setRetryingOrg(true);
                  try {
                    await runUniverseAction("retry_pending", "", "retry");
                    await refreshAll();
                  } finally {
                    setRetryingOrg(false);
                  }
                }}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-accent hover:bg-accent hover:text-white dark:hover:text-background transition-colors cursor-pointer"
              >
                {retryingOrg && <Loader2 size={11} className="animate-spin" />}
                Retry organizing
              </button>
              <button
                type="button"
                aria-label="Dismiss organizing status"
                onClick={() => setDismissedOrgKey(orgKey)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full text-muted hover:text-foreground cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {error || activitiesError || boardError ? (
          <div
            role="alert"
            className="august-card rounded-2xl p-5 text-sm text-foreground flex items-center justify-between gap-4"
          >
            <span>{error || activitiesError || boardError}</span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="min-h-[44px] august-pill rounded-full px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Try again
            </button>
          </div>
        ) : loading || activitiesLoading || !boardReady ? (
          <p className="flex items-center gap-2.5 text-sm text-muted py-4" role="status">
            <Loader2 size={15} className="animate-spin text-accent" /> Opening your day…
          </p>
        ) : (
          <div className={useTwoColumns ? "grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 lg:gap-6 items-start" : "space-y-4 sm:space-y-5"}>
            {/* LEFT COLUMN WRAPPER: on mobile uses `contents` so reminder sits before More; on desktop stacks primary + More flush with ZERO right-column gap! */}
            <div className={useTwoColumns ? "contents lg:flex lg:flex-col lg:col-span-7 lg:gap-4" : "space-y-4"}>
            {/* LEFT / PRIMARY: Urgent Obligation (first on both mobile & desktop) */}
            {primaryFocus && (() => {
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
                  const motif = resolveWorkspaceMotif({
                    id: item.activityId,
                    layout: proj?.resolution.primaryLayout || "responsibility",
                    objectiveHint: item.activity?.objectiveHint,
                    nature: item.activity?.nature,
                    name: item.title,
                    kind: item.activity?.kind,
                    coverTheme: item.activity?.coverTheme,
                  });

                  return (
                    <section
                      aria-labelledby="now-heading"
                      data-testid="what-matters-now"
                      className="order-1 lg:order-none space-y-2 sm:space-y-2.5"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <h2
                          id="now-heading"
                          className="text-[22px] sm:text-2xl font-serif font-semibold text-foreground tracking-tight"
                        >
                          {sectionHeading}
                        </h2>
                        <Link
                          href="/tasks"
                          className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent transition-colors"
                        >
                          All tasks <ArrowRight size={12} />
                        </Link>
                      </div>

                      <article
                        data-testid="primary-focus-card"
                        style={getWorkspaceTintStyle(motif)}
                        className="relative rounded-[24px] p-4 sm:p-6 shadow-[var(--paper-shadow)] border border-border/45 space-y-3.5 overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={
                                  item.activityId
                                    ? `/activities/${encodeURIComponent(item.activityId)}`
                                    : "/tasks"
                                }
                                className="text-[20px] sm:text-[23px] font-serif font-semibold text-foreground hover:text-accent transition-colors leading-snug"
                              >
                                {item.title}
                              </Link>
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
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground cursor-pointer shrink-0 -mr-1 -mt-1"
                              >
                                <X size={15} />
                              </button>
                            </div>

                            {/* Prominent grounded metadata: e.g. "Due tomorrow · Allow 1 hour" */}
                            <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
                              {item.isHighPriority && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-surface/80 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                                  <Flag size={10} /> Priority
                                </span>
                              )}
                              {item.compactMetaLine ? (
                                <span
                                  data-testid="primary-compact-meta"
                                  className={`font-medium ${
                                    item.isPastDeadline
                                      ? "text-amber-800 dark:text-amber-300"
                                      : "text-foreground/85"
                                  }`}
                                >
                                  {item.compactMetaLine}
                                </span>
                              ) : item.dueDateLabel ? (
                                <span className="text-muted font-medium">{item.dueDateLabel}</span>
                              ) : null}
                            </div>

                            {showProjectedFlow && proj && proj.confirmedPrerequisite?.value ? (() => {
                              // Never repeat the 1-hour estimate twice when compactMetaLine already displays it!
                              const rawSub = proj.subline || "";
                              const cleanSub = item.compactMetaLine && /\bhour|\bmin/i.test(item.compactMetaLine)
                                ? rawSub.replace(/\s*·?\s*(?:about\s+)?\d+\s*(?:hour|hr|min)\w*/gi, "").trim()
                                : rawSub;
                              return (
                                <p data-testid="primary-focus-headline" className="text-sm text-foreground/85 leading-snug">
                                  <span className="font-semibold text-foreground">{proj.headline}</span>
                                  {cleanSub ? ` · ${cleanSub}` : ""}
                                </p>
                              );
                            })() : showProjectedFlow && proj && !item.compactMetaLine ? (
                              <p data-testid="primary-focus-headline" className="text-sm text-muted leading-snug">
                                {proj.headline}
                              </p>
                            ) : item.secondaryLine && !showProjectedFlow ? (
                              <p className="text-sm text-muted">{shortenLine(item.secondaryLine, 120)}</p>
                            ) : null}

                            {/* Primary mulberry pill action row (infrequent actions tucked into accessible overflow!) */}
                            {showProjectedFlow && proj && item.activityId ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                {proj.primaryAction.id === "resolve_prerequisite" && activePrereq && (
                                  <button
                                    type="button"
                                    onClick={() => setHeroPanel(heroPanel === "prereq" ? "none" : "prereq")}
                                    className="min-h-[44px] rounded-full bg-accent px-4 sm:px-5 py-2 text-[13.5px] sm:text-sm font-semibold text-white dark:text-background hover:opacity-95 shadow-sm cursor-pointer"
                                  >
                                    {proj.primaryAction.label}
                                  </button>
                                )}

                                {proj.primaryAction.id === "open_resource" && proj.primaryAction.url && (
                                  <a
                                    href={proj.primaryAction.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-4 sm:px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 shadow-sm"
                                  >
                                    {proj.primaryAction.label} <ExternalLink size={13} />
                                  </a>
                                )}

                                {(proj.primaryAction.id === "start_focus" ||
                                  proj.primaryAction.id === "resume_partial") && (
                                  <button
                                    type="button"
                                    onClick={() => setHeroPanel(heroPanel === "focus" ? "none" : "focus")}
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-4 sm:px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 shadow-sm cursor-pointer"
                                  >
                                    <Play size={13} /> {proj.primaryAction.label}
                                  </button>
                                )}

                                {(proj.primaryAction.id === "mark_complete" ||
                                  proj.primaryAction.id === "submit_goal") && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => void handleCompleteAttentionTask(item)}
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-4 sm:px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 shadow-sm cursor-pointer"
                                  >
                                    <CheckCircle2 size={14} /> {proj.primaryAction.label}
                                  </button>
                                )}

                                {proj.confirmedPrerequisite?.value && (
                                  <button
                                    type="button"
                                    onClick={() => void copyChosenTitle(proj.confirmedPrerequisite!.value!)}
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-3.5 py-2 text-xs font-semibold text-foreground hover:border-accent/50 cursor-pointer"
                                  >
                                    {copiedTitle ? <Check size={13} className="text-accent" /> : <Copy size={13} />}
                                    {copiedTitle ? "Copied" : "Copy title"}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  aria-label={`More actions for ${item.title}`}
                                  aria-expanded={heroPanel === "more"}
                                  onClick={() => setHeroPanel(heroPanel === "more" ? "none" : "more")}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 rounded-full border border-border/75 bg-surface/85 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                                >
                                  <MoreHorizontal size={16} />
                                  <span className="hidden sm:inline">More</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2 pt-2">
                                {item.taskId && (
                                  <button
                                    type="button"
                                    disabled={isCompleting}
                                    onClick={() => void handleCompleteAttentionTask(item)}
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 disabled:opacity-50 cursor-pointer"
                                  >
                                    <CheckCircle2 size={14} /> {isCompleting ? "Saving…" : "Mark done"}
                                  </button>
                                )}
                                {item.workItem && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() =>
                                      void updateWorkItem(
                                        item.workItem!,
                                        { state: "Completed", operation: "verify", comment: "Verified on Home" },
                                        `Verified “${item.title}”.`,
                                      )
                                    }
                                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer"
                                  >
                                    <Check size={14} /> Confirm verified
                                  </button>
                                )}
                                {item.activityId && (
                                  <Link
                                    href={`/activities/${encodeURIComponent(item.activityId)}`}
                                    className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/90 px-4 py-2 text-xs font-semibold text-foreground hover:border-accent/50"
                                  >
                                    Open <ArrowRight size={12} />
                                  </Link>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Substantial tactile WebP miniature right side (like concept!) */}
                          {item.activity?.coverTheme !== "none" && (
                            <div className="shrink-0 self-center">
                              <WorkspaceMiniature
                                motif={motif}
                                size={124}
                                priority
                                className="w-[84px] h-[84px] sm:w-[118px] sm:h-[118px]"
                              />
                            </div>
                          )}
                        </div>

                        {/* INLINE PANEL: Choose Prerequisite (Accept title, candidate, or Already decided) */}
                      {heroPanel === "prereq" && activePrereq && item.activityId && (
                        <div
                          data-testid="home-prereq-panel"
                          className="rounded-2xl border border-border bg-background/80 p-3.5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground">{activePrereq.label}</p>
                            <button
                              type="button"
                              onClick={() => setCompareHelpOpen((v) => !v)}
                              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-accent cursor-pointer"
                            >
                              <Sparkles size={11} />
                              {compareHelpOpen ? "Hide help" : "Compare ideas"}
                            </button>
                          </div>

                          {compareHelpOpen && (
                            <p className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-muted">
                              Save candidates below while deciding — nothing is marked chosen until you confirm.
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
                                      `Project title chosen — ${cand}.`,
                                    )
                                  }
                                  className="min-h-[36px] rounded-xl border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground hover:border-accent cursor-pointer"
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
                              className="flex-1 min-w-[160px] min-h-[40px] rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground focus:outline-none focus:border-accent"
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
                                  `Project title chosen — ${choiceDraft.trim()}.`,
                                )
                              }
                              className="min-h-[40px] rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-background disabled:opacity-45 cursor-pointer"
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
                              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:border-accent/45 disabled:opacity-45 cursor-pointer"
                            >
                              Save candidate
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border/60 text-xs">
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
                              className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:border-accent/45 cursor-pointer"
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
                              className="min-h-[36px] inline-flex items-center gap-1 text-muted hover:text-rose-600 cursor-pointer px-1.5 py-1"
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
                          className="rounded-2xl border border-border bg-background/80 p-3.5 space-y-3"
                        >
                          <p className="text-xs font-semibold text-foreground">
                            Plan an in-app block (never books external calendars automatically)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="datetime-local"
                              aria-label="Planned start time"
                              value={planStartDraft}
                              onChange={(e) => setPlanStartDraft(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
                            />
                            <input
                              type="number"
                              aria-label="Planned duration minutes"
                              min={5}
                              max={720}
                              value={planDurationDraft}
                              onChange={(e) => setPlanDurationDraft(e.target.value)}
                              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleSavePlanFromHero(item.activityId!, false)}
                              className="min-h-[38px] rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                            >
                              Confirm plan
                            </button>
                            {proj?.plannedBlock && (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleSavePlanFromHero(item.activityId!, true)}
                                className="min-h-[38px] rounded-xl border border-border px-3 py-1.5 text-xs text-rose-600 cursor-pointer"
                              >
                                Cancel plan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setHeroPanel("none")}
                              className="min-h-[38px] text-xs text-muted hover:text-foreground px-2 py-1.5 cursor-pointer"
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      )}

                      {/* INLINE PANEL: Focus & Partial Work (Time spent NEVER proves completion!) */}
                      {heroPanel === "focus" && item.activityId && (
                        <div
                          data-testid="home-focus-panel"
                          className="rounded-2xl border border-border bg-background/80 p-3.5 space-y-3"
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
                                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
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
                                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
                              >
                                <Pause size={11} /> Pause
                              </button>
                            )}
                            {timerDisplaySec > 0 && (
                              <button
                                type="button"
                                onClick={() => setTimerState({ startedAt: null, elapsedSec: 0, running: false })}
                                className="min-h-[38px] text-xs text-muted hover:text-foreground px-2 py-1 cursor-pointer"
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
                              className="flex-1 min-w-[150px] min-h-[38px] rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground"
                            />
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleSavePartialFromHero(item.activityId!)}
                              className="min-h-[38px] rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer"
                            >
                              Save partial
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleCompleteAttentionTask(item)}
                              className="min-h-[38px] rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                            >
                              Mark complete
                            </button>
                          </div>
                        </div>
                      )}

                      {/* INLINE PANEL: Add validated HTTP(S) Link */}
                      {heroPanel === "link" && item.activityId && proj && (
                        <div
                          data-testid="home-link-panel"
                          className="rounded-2xl border border-border bg-background/80 p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="url"
                              value={linkUrlDraft}
                              onChange={(e) => setLinkUrlDraft(e.target.value)}
                              placeholder="https://…"
                              className="flex-1 min-w-[170px] min-h-[40px] rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground"
                            />
                            <input
                              type="text"
                              value={linkLabelDraft}
                              onChange={(e) => setLinkLabelDraft(e.target.value)}
                              placeholder="Label (optional)"
                              className="w-32 min-h-[40px] rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground"
                            />
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleSaveLinkFromHero(item.activityId!, proj.savedLinks)}
                              className="min-h-[40px] rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}

                      {/* INLINE PANEL: More Menu (separate route to mark whole goal complete, plan, change title, add link) */}
                      {heroPanel === "more" && item.activityId && (
                        <div
                          data-testid="home-more-panel"
                          className="rounded-2xl border border-border bg-background/80 p-3 flex flex-wrap items-center gap-2 text-xs"
                        >
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => void handleCompleteAttentionTask(item)}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 font-medium text-foreground hover:text-accent cursor-pointer"
                          >
                            <CheckCircle2 size={12} /> Mark form complete
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPlanDurationDraft(String(proj?.effortEstimateMinutes || 60));
                              setHeroPanel("plan");
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent/45 cursor-pointer"
                          >
                            <Clock size={12} /> Plan time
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
                                  "Reopened title decision.",
                                )
                              }
                              className="min-h-[38px] rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent/45 cursor-pointer"
                            >
                              Change title
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHeroPanel("link")}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent/45 cursor-pointer"
                          >
                            <Link2 size={12} /> Add link
                          </button>
                          <Link
                            href={`/activities/${encodeURIComponent(item.activityId)}`}
                            className="min-h-[38px] inline-flex items-center rounded-xl border border-border bg-surface px-3 py-1.5 text-foreground hover:border-accent/45"
                          >
                            Open details →
                          </Link>
                        </div>
                      )}
                      </article>
                    </section>
                  );
                })()}

            {/* COMPACT EXPANDABLE LIST: Placed after primary obligation + featured reminder on mobile, below primary on desktop */}
            {moreCount > 0 && (
              <section
                aria-label="More for today"
                className={
                  useTwoColumns
                    ? "order-3 lg:order-none lg:col-span-7 space-y-2.5"
                    : "space-y-2.5"
                }
              >
                    <button
                      type="button"
                      aria-expanded={moreExpanded}
                      onClick={() => setMoreExpanded((v) => !v)}
                      className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-2xl border border-border/70 bg-surface/85 px-4 py-2 text-xs font-semibold uppercase tracking-[0.09em] text-muted hover:text-foreground hover:border-accent/40 transition-colors cursor-pointer"
                    >
                      <span>
                        {hasNowItems ? `More for today (${moreCount})` : `Active threads (${moreCount})`}
                      </span>
                      {moreExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>

                    {(moreExpanded || !hasNowItems) && (
                      <div className="divide-y divide-border/60 rounded-[24px] border border-border/70 bg-surface shadow-[var(--paper-shadow)] px-4">
                        {[...extraDueReminders, ...nonDueRoutines].map((r) => {
                          const motif = resolveWorkspaceMotif({
                            id: r.activity.id,
                            layout: "practice",
                            objectiveHint: r.activity.objectiveHint,
                            name: r.title,
                            kind: r.activity.kind,
                            coverTheme: r.activity.coverTheme,
                          });
                          return (
                            <div
                              key={r.id}
                              data-testid={`routine-row-${r.activity.id}`}
                              className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <WorkspaceArtThumb motif={motif} size={44} />
                                <div className="min-w-0">
                                  <Link
                                    href={`/activities/${encodeURIComponent(r.activity.id)}`}
                                    className="text-[15.5px] font-semibold text-foreground hover:text-accent truncate block"
                                  >
                                    {r.title}
                                  </Link>
                                  <p className="text-xs text-muted truncate">{r.reminder.statusLine}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {r.reminder.needsTimeSelection ? (
                                  <button
                                    type="button"
                                    onClick={() => setReminderSheetActivityId(r.activity.id)}
                                    className="min-h-[40px] inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                                  >
                                    <Bell size={12} /> Set times
                                  </button>
                                ) : (
                                  <>
                                    {!r.reminder.allResolvedToday && (
                                      <button
                                        type="button"
                                        disabled={Boolean(busyAction)}
                                        onClick={() => void handleLogRoutineSession(r)}
                                        className="min-h-[40px] rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white dark:hover:text-background transition-colors cursor-pointer"
                                      >
                                        Log session
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      aria-label={`Reminders for ${r.title}`}
                                      onClick={() => setReminderSheetActivityId(r.activity.id)}
                                      className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                                    >
                                      <Bell size={12} />
                                      {r.reminder.bellLabel && <span>{r.reminder.bellLabel}</span>}
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {secondaryAttention.map((item) => {
                          const motif = resolveWorkspaceMotif({
                            id: item.activityId,
                            layout: item.projection?.resolution.primaryLayout || "responsibility",
                            objectiveHint: item.activity?.objectiveHint,
                            name: item.title,
                            kind: item.activity?.kind,
                            coverTheme: item.activity?.coverTheme,
                          });
                          return (
                            <div
                              key={item.id}
                              data-testid={`attention-item-${item.id}`}
                              className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <WorkspaceArtThumb motif={motif} size={44} />
                                <div className="min-w-0">
                                  <Link
                                    href={
                                      item.activityId
                                        ? `/activities/${encodeURIComponent(item.activityId)}`
                                        : "/tasks"
                                    }
                                    className="text-[15.5px] font-semibold text-foreground hover:text-accent truncate block"
                                  >
                                    {item.title}
                                  </Link>
                                  <p className="text-xs text-muted truncate">
                                    {item.compactMetaLine || item.dueDateLabel || item.subtitle}
                                  </p>
                                </div>
                              </div>
                              <Link
                                href={
                                  item.activityId
                                    ? `/activities/${encodeURIComponent(item.activityId)}`
                                    : "/tasks"
                                }
                                className="min-h-[40px] inline-flex items-center rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-accent/50 shrink-0"
                              >
                                Open
                              </Link>
                            </div>
                          );
                        })}

                        {homePlan.continueWork.map((item) => {
                          const motif = resolveWorkspaceMotif({
                            id: item.activity.id,
                            layout: item.resolution.primaryLayout,
                            objectiveHint: item.activity.objectiveHint,
                            nature: item.activity.nature,
                            name: item.title,
                            kind: item.activity.kind,
                            coverTheme: item.activity.coverTheme,
                          });
                          return (
                            <div
                              key={item.id}
                              className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <WorkspaceArtThumb motif={motif} size={44} />
                                <div className="min-w-0">
                                  <Link
                                    href={`/activities/${encodeURIComponent(item.activity.id)}`}
                                    className="text-[15.5px] font-semibold text-foreground hover:text-accent truncate block"
                                  >
                                    {item.title}
                                  </Link>
                                  <p className="text-xs text-muted truncate">
                                    {item.nextStep ? `Next · ${item.nextStep.title}` : item.subtitle}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {item.nextStep?.taskId && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => void handleCompleteNextSetupStep(item)}
                                    className="min-h-[40px] rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-accent cursor-pointer"
                                  >
                                    Mark done
                                  </button>
                                )}
                                <Link
                                  href={`/activities/${encodeURIComponent(item.activity.id)}`}
                                  className="min-h-[40px] inline-flex items-center rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-accent/50"
                                >
                                  Continue
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                )}
              </section>
            )}
            </div>

            {/* RIGHT / COMPANION COLUMN: Tactile Reminder Card + At Most One Remembered Moment */}
            {hasRightColumn && (
              <div
                className={
                  useTwoColumns
                    ? "order-2 lg:order-none lg:col-span-5 space-y-3.5 sm:space-y-5 lg:pt-9"
                    : "space-y-3.5 sm:space-y-5"
                }
              >
                {/* FEATURED REMINDER / ROUTINE CARD (surfaces alongside urgent work!) */}
                {featuredReminder && (() => {
                  const r = featuredReminder;
                  const due = r.reminder.dueOccurrence;
                  const motif = resolveWorkspaceMotif({
                    id: r.activity.id,
                    layout: "practice",
                    objectiveHint: r.activity.objectiveHint,
                    name: r.title,
                    kind: r.activity.kind,
                    coverTheme: r.activity.coverTheme,
                  });
                  const isBusy =
                    busyAction?.includes(r.activity.id) ||
                    (due ? busyAction?.includes(due.occurrenceKey) : false);

                  return (
                    <article
                      data-testid={due ? "due-reminder-card" : "featured-reminder-card"}
                      style={getWorkspaceTintStyle(motif)}
                      className="rounded-[24px] p-4 sm:p-5 border border-border/45 shadow-[var(--paper-shadow)] space-y-3"
                    >
                      <div className="flex items-center gap-3.5">
                        {r.activity.coverTheme !== "none" && (
                          <div className="shrink-0">
                            <WorkspaceMiniature
                              motif={motif}
                              size={104}
                              priority
                              className="w-[82px] h-[82px] sm:w-[98px] sm:h-[98px]"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/activities/${encodeURIComponent(r.activity.id)}`}
                              className="text-[19px] sm:text-[21px] font-serif font-semibold text-foreground hover:text-accent transition-colors leading-snug"
                            >
                              {r.title}
                            </Link>
                            <button
                              type="button"
                              onClick={() => setReminderSheetActivityId(r.activity.id)}
                              aria-label={`Edit reminder times for ${r.title}`}
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-full bg-surface/85 border border-border/70 px-2.5 py-1 text-[11px] font-semibold text-accent hover:border-accent cursor-pointer shrink-0"
                            >
                              <Bell size={11} />
                              <span>{due ? due.slotLabel : r.reminder.bellLabel || "Times"}</span>
                            </button>
                          </div>

                          <p className="text-[13.5px] font-medium text-foreground/85 leading-snug">
                            {due
                              ? r.reminder.statusLine
                              : r.reminder.needsTimeSelection
                                ? "Reminders off"
                                : r.reminder.statusLine}
                          </p>

                          {r.reminder.schedule && (
                            <p className="text-[11.5px] text-muted">
                              {r.reminder.hasTimedAlerts
                                ? r.reminder.schedule.channel === "web_push"
                                  ? "Browser & device alerts active"
                                  : getDeviceInAppOnlyLabel()
                                : "Part-of-day preference · No timed alert set"}
                            </p>
                          )}

                          {/* Distinct actions: Due session vs Choosing times vs Upcoming */}
                          {!due && r.reminder.needsTimeSelection && (
                            <div className="pt-1.5">
                              <button
                                type="button"
                                onClick={() => setReminderSheetActivityId(r.activity.id)}
                                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full border border-foreground/30 bg-surface/90 px-4 py-1.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent cursor-pointer"
                              >
                                Set times
                              </button>
                            </div>
                          )}

                          {!due && !r.reminder.needsTimeSelection && !r.reminder.allResolvedToday && (
                            <div className="pt-1.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={Boolean(isBusy)}
                                onClick={() => void handleLogRoutineSession(r)}
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-surface/90 border border-border/80 px-4 py-1.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent cursor-pointer"
                              >
                                <Check size={13} /> Log session
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {due && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleLogRoutineSession(r)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-white dark:text-background hover:opacity-95 disabled:opacity-45 cursor-pointer shadow-sm"
                          >
                            <Check size={14} /> Log session
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleSnoozeDueOccurrence(r, 30)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/95 px-4 py-2 text-xs font-semibold text-foreground hover:border-accent/50 cursor-pointer"
                          >
                            <Clock size={13} /> Later
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleSkipDueOccurrence(r)}
                            className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-border/75 bg-surface/85 px-3.5 py-2 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                          >
                            <SkipForward size={12} /> Skip this one
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })()}

                {/* AT MOST ONE REMEMBERED MOMENT, PAST WISH, OR UNFINISHED THREAD */}
                {homePlan.resurfacedMemory && (() => {
                  const mem = homePlan.resurfacedMemory;
                  const motif = resolveWorkspaceMotif({
                    id: mem.activityId,
                    name: mem.title,
                    layout: mem.kind === "unfinished_thread" ? "project" : "memory_only",
                    nature: mem.kind === "wish" ? "interest" : "observation",
                  });
                  return (
                    <section
                      aria-label="From your earlier notes"
                      data-testid="resurfaced-memory-card"
                      style={getWorkspaceTintStyle(motif)}
                      className="rounded-[24px] border border-border/45 p-4 sm:p-5 shadow-[var(--paper-shadow)] space-y-3"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                            <span className="font-semibold uppercase tracking-[0.09em] text-accent">
                              {mem.kind === "unfinished_thread"
                                ? "Pick back up"
                                : mem.kind === "wish"
                                  ? "Saved for later"
                                  : "From your journal"}
                            </span>
                            <span>{mem.dateLabel}</span>
                          </div>
                          <p className="text-[16px] font-serif font-medium text-foreground leading-snug">
                            {mem.headline}
                          </p>
                          <p className="text-xs text-muted">{mem.whyResurfaced}</p>
                        </div>
                        <div className="shrink-0">
                          <WorkspaceMiniature motif={motif} size={82} className="w-[72px] h-[72px] sm:w-[82px] sm:h-[82px]" />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                        <Link
                          href={mem.primaryActionHref}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-surface/90 border border-border/75 px-4 py-1.5 font-semibold text-foreground hover:text-accent hover:border-accent/50 transition-colors"
                        >
                          {mem.primaryActionLabel} <ArrowRight size={12} />
                        </Link>
                        {mem.externalUrl && (
                          <a
                            href={mem.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-border bg-surface/90 px-3.5 py-1.5 font-medium text-foreground hover:border-accent/50"
                          >
                            {mem.externalLabel || "Open link"} <ExternalLink size={11} />
                          </a>
                        )}
                        {mem.canMarkConsumed && (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={async () => {
                              setBusyAction(`wish:${mem.activityId}`);
                              try {
                                await runUniverseAction("wish_fulfilled", mem.activityId, "on");
                                setNotice({ text: `Marked “${mem.title}” done — won't resurface again.` });
                                await refreshAll();
                              } finally {
                                setBusyAction(null);
                              }
                            }}
                            className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-border bg-surface/90 px-3.5 py-1.5 font-medium text-foreground hover:border-accent/50 cursor-pointer"
                          >
                            <Check size={12} /> Done
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => dismissLocalItem(mem.id)}
                          className="ml-auto min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
                        >
                          <EyeOff size={12} /> Hide
                        </button>
                      </div>
                    </section>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Clear route to My World (matching concept!) */}
        {!loading && !activitiesLoading && (hasLeftColumn || hasRightColumn) && (
          <div className="flex justify-center pt-1">
            <Link
              href="/world"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-medium text-foreground hover:text-accent hover:bg-[var(--surface-subtle)] transition-colors"
            >
              More from My World <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </div>

      {/* Compact Reminder Time & Delivery Sheet */}
      {activeReminderSheetSummary && (
        <ReminderSheet
          summary={activeReminderSheetSummary}
          existingReusableWindows={reusableReminderWindows}
          onSaved={(text, undoChangeId) => {
            setNotice({ text, undoChangeId });
            void refreshAll();
          }}
          onClose={() => setReminderSheetActivityId(null)}
        />
      )}
    </div>
  );
}
