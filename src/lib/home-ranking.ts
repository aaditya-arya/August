import type { ActivitySummary, AttentionItem, RecentDevelopments } from "@august/shared";
import type { JournalTask } from "./tasks";
import type { Flow, WorkItem } from "./work";
import {
  extractSetupSteps,
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
  type WorkspaceCapabilityInput,
  type WorkspaceProgressSnapshot,
  type WorkspaceResolution,
} from "./workspace-capabilities";
import {
  resolveDailyPracticeState,
  type DailyPracticeState,
} from "./practice-workspace";
import { formatWorkspaceDisplayTitle } from "./workspace-identity";

export type TimeOfDayBucket = "morning" | "afternoon" | "evening";

export type RankExplanation = {
  score: number;
  reasons: string[];
  timeOfDay: TimeOfDayBucket;
};

export type HomeAttentionItem = {
  id: string;
  kind: "task_deadline" | "responsibility" | "work_verification" | "memory_attention";
  title: string;
  subtitle: string;
  secondaryLine?: string | null;
  isHighPriority: boolean;
  isPastDeadline: boolean;
  dueDateLabel?: string | null;
  daysRemaining?: number | null;
  taskId?: string;
  activityId?: string;
  activityName?: string;
  workItem?: WorkItem;
  attentionItem?: AttentionItem;
  sourceQuote?: string | null;
  rankExplanation: RankExplanation;
};

export type HomeContinueItem = {
  id: string;
  activity: ActivitySummary;
  title: string;
  subtitle: string;
  badgeText?: string;
  resolution: WorkspaceResolution;
  snapshot: WorkspaceProgressSnapshot;
  nextStep?: {
    id: string;
    title: string;
    taskId?: string;
    subtaskId?: string;
    isVerification?: boolean;
  } | null;
  pendingStepCount: number;
  totalStepCount: number;
  rankExplanation: RankExplanation;
};

export type HomeRoutineItem = {
  id: string;
  activity: ActivitySummary;
  title: string;
  resolution: WorkspaceResolution;
  snapshot: WorkspaceProgressSnapshot;
  dailyState: DailyPracticeState;
  isHealth: boolean;
  rankExplanation: RankExplanation;
};

export type HomeMovedForwardItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

export type HomeRecentProgress = {
  headline: string;
  detail: string;
};

export type HomePlan = {
  timeOfDay: TimeOfDayBucket;
  greetingText: string;
  needsAttention: HomeAttentionItem[];
  continueWork: HomeContinueItem[];
  todaysRoutines: HomeRoutineItem[];
  movedForward: HomeMovedForwardItem[];
  recentProgress: HomeRecentProgress | null;
};

export type GreetingUserLike = {
  email?: string | null;
  user_metadata?: {
    given_name?: unknown;
    full_name?: unknown;
    name?: unknown;
  } | null;
} | null | undefined;

/**
 * Resolves a human-safe greeting name.
 * - Prefers explicit user-chosen `preferredName`.
 * - Rejects 1-2 character initials (e.g. "Nd"), all-caps abbreviations, digits, or email-like tokens.
 * - Returns "" when uncertain so Home greets calmly ("Good evening.") rather than awkwardly ("Good evening, Nd.").
 */
export function resolveGreetingName(
  preferredName: string | null | undefined,
  user: GreetingUserLike,
): string {
  const custom = (preferredName || "").replace(/[\r\n\t]+/g, " ").trim();
  if (custom) {
    return custom.slice(0, 40);
  }
  if (!user) return "";

  const meta = user.user_metadata || {};
  const rawCandidate =
    (typeof meta.given_name === "string" && meta.given_name.trim()) ||
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";

  if (!rawCandidate) return "";
  // Never use an email address as a display name
  if (rawCandidate.includes("@")) return "";

  const first = rawCandidate.split(/\s+/)[0]?.trim() || "";
  if (first.length < 3 || first.length > 24) return "";
  // Must be purely alphabetic letters (allowing hyphens/apostrophes like O'Brien or Jean-Luc)
  if (!/^[A-Za-z][A-Za-z'-]*$/.test(first)) return "";
  // Reject 2-3 letter all-caps initials like "ND" or "NDS"
  if (first.length <= 3 && first === first.toUpperCase()) return "";

  // Reject if it looks like a raw email local-part prefix containing concatenated initials + surname
  const emailLocal = (user.email || "").split("@")[0]?.toLowerCase() || "";
  if (emailLocal && emailLocal === first.toLowerCase() && first.length <= 4) {
    return "";
  }

  return first;
}

export function getTimeOfDayBucket(
  now: Date = new Date(),
  timezone = "UTC",
): { bucket: TimeOfDayBucket; hour: number } {
  let hour = now.getHours();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      hour: "numeric",
      hour12: false,
    }).formatToParts(now);
    const hourPart = parts.find((p) => p.type === "hour")?.value;
    const parsed = hourPart ? Number(hourPart) : NaN;
    if (Number.isFinite(parsed)) {
      hour = parsed === 24 ? 0 : parsed;
    }
  } catch {
    // fallback to local getHours()
  }

  if (hour >= 5 && hour < 12) return { bucket: "morning", hour };
  if (hour >= 12 && hour < 17) return { bucket: "afternoon", hour };
  return { bucket: "evening", hour };
}

export function greetingForBucket(bucket: TimeOfDayBucket): string {
  if (bucket === "morning") return "Good morning";
  if (bucket === "afternoon") return "Good afternoon";
  return "Good evening";
}

function localDateKey(isoOrDate: string | Date, timezone: string): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(dt.getTime())) return String(isoOrDate).slice(0, 10);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

function dayDiffFromKeys(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split("-").map(Number);
  const [y2, m2, d2] = toKey.split("-").map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

function formatReadableDate(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      month: "long",
      day: "numeric",
    }).format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

function normKey(s: string): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titlesOverlap(a: string, b: string): boolean {
  const na = normKey(a);
  const nb = normKey(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const stop = new Set(["the", "my", "to", "for", "and", "of", "in", "on", "a", "an", "fill", "out", "complete", "submit", "need", "pay", "renew"]);
  const wa = na.split(/\s+/).filter((w) => w.length >= 3 && !stop.has(w));
  const wb = nb.split(/\s+/).filter((w) => w.length >= 3 && !stop.has(w));
  if (!wa.length || !wb.length) return false;
  const setB = new Set(wb);
  const shared = wa.filter((w) => setB.has(w)).length;
  return shared >= Math.min(wa.length, wb.length) && shared >= 1;
}

function describeDeadline(
  dueAt: string | null | undefined,
  todayKey: string,
  timezone: string,
): {
  label: string;
  isPast: boolean;
  daysRemaining: number;
  score: number;
  reason: string;
} | null {
  if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return null;
  const dueKey = localDateKey(dueAt, timezone);
  const diff = dayDiffFromKeys(todayKey, dueKey);
  const dateText = formatReadableDate(dueAt, timezone);

  if (diff < 0) {
    const ago = Math.abs(diff);
    return {
      label: `Due date passed (${dateText} · ${ago} ${ago === 1 ? "day" : "days"} ago)`,
      isPast: true,
      daysRemaining: diff,
      score: 46,
      reason: `Deadline passed ${ago}d ago (still open)`,
    };
  }
  if (diff === 0) {
    return {
      label: `Due today (${dateText})`,
      isPast: false,
      daysRemaining: 0,
      score: 44,
      reason: "Due today",
    };
  }
  if (diff === 1) {
    return {
      label: `Due tomorrow (${dateText})`,
      isPast: false,
      daysRemaining: 1,
      score: 38,
      reason: "Due tomorrow",
    };
  }
  if (diff <= 3) {
    return {
      label: `Due ${dateText} · ${diff} days remaining`,
      isPast: false,
      daysRemaining: diff,
      score: 34,
      reason: `Due in ${diff} days`,
    };
  }
  if (diff <= 7) {
    return {
      label: `Due ${dateText} · ${diff} days remaining`,
      isPast: false,
      daysRemaining: diff,
      score: 22,
      reason: `Due in ${diff} days`,
    };
  }
  return {
    label: `Due ${dateText}`,
    isPast: false,
    daysRemaining: diff,
    score: 10,
    reason: `Due ${dateText}`,
  };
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
    priority: a.priority,
    dueAt: a.dueAt,
    objectiveHint: a.objectiveHint,
    history: a.history || [],
    lifecycle: a.lifecycle,
    workspaceSections: a.workspaceSections,
    quickActions: a.quickActions,
    suggestedQuickActions: a.suggestedQuickActions,
    gapDays: a.gapDays,
    unresolvedIssueCount: a.unresolvedIssueCount,
  };
}

export function buildHomePlan(input: {
  tasks: ReadonlyArray<JournalTask>;
  activities: ReadonlyArray<ActivitySummary>;
  workItems: ReadonlyArray<WorkItem>;
  flows?: Record<string, Flow>;
  developments?: ReadonlyArray<RecentDevelopments["items"][number]>;
  attentionItems?: ReadonlyArray<AttentionItem>;
  preferredName?: string | null;
  user?: GreetingUserLike;
  now?: Date;
  timezone?: string;
  dismissedIds?: ReadonlySet<string>;
}): HomePlan {
  const now = input.now || new Date();
  const timezone = input.timezone || "UTC";
  const todayKey = localDateKey(now, timezone);
  const { bucket: timeOfDay } = getTimeOfDayBucket(now, timezone);
  const dismissed = input.dismissedIds || new Set<string>();
  const flows = input.flows || {};
  const byId = new Map(input.activities.map((a) => [a.id, a]));
  const nameById = new Map(
    input.activities.map((a) => [a.id, formatWorkspaceDisplayTitle(a.name)]),
  );

  const greetingName = resolveGreetingName(input.preferredName, input.user);
  const greetingText = `${greetingForBucket(timeOfDay)}${greetingName ? `, ${greetingName}.` : "."}`;

  // Enrich active/open activities (including reconciled finite responsibilities so none fall through)
  const enriched = input.activities
    .filter(
      (a) =>
        !a.hiddenFromHome &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded" &&
        a.lifecycle !== "paused",
    )
    .map((activity) => {
      const capInput = toCapInput(activity);
      const linkedTasks = matchLinkedTasksForActivity(capInput, input.tasks);
      const childActivities = activity.childIds
        .map((cid) => byId.get(cid))
        .filter((c): c is ActivitySummary => Boolean(c));
      const projectWork = input.workItems.filter((w) => w.project === activity.id);
      const resolution = resolveWorkspaceCapabilities(capInput, {
        boardItems: input.workItems,
        linkedTasks,
        childActivities,
        explicitFlow: flows[activity.id],
      });
      const snapshot = summarizeWorkspaceProgress(capInput, {
        resolution,
        workItems: projectWork,
        linkedTasks,
        childActivities,
        timezone,
        now,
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
    });

  // Track setup task IDs so setup checklists live in "Continue" rather than duplicating in "Needs your attention"
  const setupLinkedTaskIds = new Set<string>();
  for (const e of enriched) {
    if (e.resolution.primaryLayout === "setup") {
      for (const t of e.linkedTasks) {
        setupLinkedTaskIds.add(t.id);
      }
    }
  }

  // =========================================================================
  // A. NEEDS YOUR ATTENTION — Priority tasks, deadlines, verifications, issues
  // =========================================================================
  const attentionCandidates: HomeAttentionItem[] = [];
  const coveredActivityIds = new Set<string>();
  const coveredTitles: string[] = [];

  // 1. Open finite tasks with explicit priority or deadlines (even without a dedicated workspace!)
  for (const task of input.tasks) {
    if (task.completed) continue;
    if (dismissed.has(`task:${task.id}`)) continue;
    // If this task is purely the parent checklist of an active Setup workspace and has no explicit high priority/deadline, keep it in Continue
    const isHighPriority = task.priority === "high";
    const deadline = describeDeadline(task.due_at, todayKey, timezone);
    if (setupLinkedTaskIds.has(task.id) && !isHighPriority && !deadline) continue;

    // Require either explicit priority, a deadline within 7 days / overdue, or a standalone non-setup task with due_at
    if (!isHighPriority && (!deadline || (deadline.daysRemaining > 7 && !deadline.isPast))) {
      continue;
    }

    const matchingAct = enriched.find(
      (e) =>
        e.resolution.primaryLayout === "responsibility" &&
        (e.linkedTasks.some((lt) => lt.id === task.id) ||
          titlesOverlap(e.activity.name, task.title)),
    );
    if (matchingAct) {
      coveredActivityIds.add(matchingAct.activity.id);
    }
    coveredTitles.push(task.title);

    const reasons: string[] = [];
    let score = 0;
    if (isHighPriority) {
      score += 50;
      reasons.push("Explicit high priority");
    }
    if (deadline) {
      score += deadline.score;
      reasons.push(deadline.reason);
    }

    const subtitle = deadline ? deadline.label : "Open priority responsibility";
    const secondaryLine = isHighPriority ? "Marked as a priority." : null;

    attentionCandidates.push({
      id: `task:${task.id}`,
      kind: "task_deadline",
      title: formatWorkspaceDisplayTitle(task.title),
      subtitle,
      secondaryLine,
      isHighPriority,
      isPastDeadline: Boolean(deadline?.isPast),
      dueDateLabel: deadline?.label || null,
      daysRemaining: deadline?.daysRemaining ?? null,
      taskId: task.id,
      activityId: matchingAct?.activity.id,
      activityName: matchingAct ? formatWorkspaceDisplayTitle(matchingAct.activity.name) : undefined,
      sourceQuote: task.content || null,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  // 2. Reconciled finite-responsibility activities without an open task row
  for (const e of enriched) {
    if (e.resolution.primaryLayout !== "responsibility") continue;
    if (coveredActivityIds.has(e.activity.id)) continue;
    if (e.linkedTasks.some((t) => t.completed)) continue;
    if (dismissed.has(`resp:${e.activity.id}`)) continue;
    if (coveredTitles.some((t) => titlesOverlap(t, e.activity.name))) continue;

    const isHighPriority = e.activity.priority === "high";
    const deadline = describeDeadline(e.activity.dueAt, todayKey, timezone);
    if (!isHighPriority && !deadline) continue;

    const reasons: string[] = [];
    let score = 0;
    if (isHighPriority) {
      score += 50;
      reasons.push("Explicit high priority");
    }
    if (deadline) {
      score += deadline.score;
      reasons.push(deadline.reason);
    }

    coveredActivityIds.add(e.activity.id);
    coveredTitles.push(e.activity.name);

    attentionCandidates.push({
      id: `resp:${e.activity.id}`,
      kind: "responsibility",
      title: formatWorkspaceDisplayTitle(e.activity.name),
      subtitle: deadline ? deadline.label : "Open priority responsibility",
      secondaryLine: isHighPriority ? "Marked as a priority." : null,
      isHighPriority,
      isPastDeadline: Boolean(deadline?.isPast),
      dueDateLabel: deadline?.label || null,
      daysRemaining: deadline?.daysRemaining ?? null,
      activityId: e.activity.id,
      activityName: formatWorkspaceDisplayTitle(e.activity.name),
      sourceQuote: e.activity.history?.[0]?.source.quote || null,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  // 3. Work items awaiting verification or blocked
  const visibleActivityIds = new Set(enriched.map((e) => e.activity.id));
  for (const w of input.workItems) {
    if (!visibleActivityIds.has(w.project)) continue;
    if (w.state === "Completed") continue;
    if (!["Awaiting verification", "Failed verification", "Blocked"].includes(w.state)) continue;
    if (dismissed.has(`work:${w.id}`)) continue;

    const score =
      w.state === "Awaiting verification" ? 48 : w.state === "Failed verification" ? 42 : 36;
    const actName = nameById.get(w.project) || "Workspace";
    attentionCandidates.push({
      id: `work:${w.id}`,
      kind: "work_verification",
      title: w.title,
      subtitle: `${actName} · ${w.state === "Awaiting verification" ? "Ready to verify" : w.state}`,
      secondaryLine: w.next || w.comment || null,
      isHighPriority: w.state === "Failed verification",
      isPastDeadline: false,
      activityId: w.project,
      activityName: actName,
      workItem: w,
      rankExplanation: {
        score,
        reasons: [`Work state: ${w.state}`],
        timeOfDay,
      },
    });
  }

  // 4. Open high-signal memory attention items not already covered
  for (const att of input.attentionItems || []) {
    if (att.status !== "open") continue;
    if (dismissed.has(`att:${att.id}`)) continue;
    if (coveredActivityIds.has(att.activityId)) continue;
    if (coveredTitles.some((t) => titlesOverlap(t, att.activityName) || titlesOverlap(t, att.title))) {
      continue;
    }
    const matching = enriched.find((e) => e.activity.id === att.activityId);
    if (!matching || matching.resolution.primaryLayout === "practice" || matching.resolution.primaryLayout === "setup") {
      continue;
    }

    const score =
      att.kind === "verification_pending"
        ? 40
        : att.kind === "unresolved_issue"
          ? 28
          : 20;
    attentionCandidates.push({
      id: `att:${att.id}`,
      kind: "memory_attention",
      title: att.summary || att.title,
      subtitle: formatWorkspaceDisplayTitle(att.activityName),
      secondaryLine: null,
      isHighPriority: att.kind === "verification_pending",
      isPastDeadline: false,
      activityId: att.activityId,
      activityName: formatWorkspaceDisplayTitle(att.activityName),
      attentionItem: att,
      sourceQuote: att.sources[0]?.quote || null,
      rankExplanation: {
        score,
        reasons: [`Attention kind: ${att.kind}`],
        timeOfDay,
      },
    });
  }

  attentionCandidates.sort((a, b) => b.rankExplanation.score - a.rankExplanation.score);
  const needsAttention = attentionCandidates.slice(0, 4);

  // =========================================================================
  // B. CONTINUE — Unfinished multi-step setup & active non-practice workspaces
  // =========================================================================
  const continueCandidates: HomeContinueItem[] = [];
  for (const e of enriched) {
    if (e.resolution.primaryLayout === "practice") continue;
    if (e.resolution.primaryLayout === "responsibility") continue;
    if (!e.activity.eligibility.eligible && e.projectWork.length === 0) continue;

    const reasons: string[] = [];
    let score = e.activity.pinned ? 24 : 12;
    if (e.activity.pinned) reasons.push("Pinned workspace");

    let nextStep: HomeContinueItem["nextStep"] = null;
    let pendingStepCount = 0;
    let totalStepCount = 0;
    let subtitle = e.snapshot.statusLine;

    if (e.resolution.primaryLayout === "setup") {
      const steps = extractSetupSteps(e.capInput, e.linkedTasks, e.childActivities);
      totalStepCount = steps.length;
      const pending = steps.filter((s) => !s.completed);
      pendingStepCount = pending.length;
      if (totalStepCount > 0 && pendingStepCount === 0 && !e.resolution.setupTransitionedToClients) {
        // Fully completed setup doesn't need to nag in Continue
        continue;
      }
      const openVerify = pending.find((s) => s.isVerification);
      const firstOpen = openVerify || pending[0] || null;
      if (firstOpen) {
        nextStep = {
          id: firstOpen.id,
          title: firstOpen.title,
          taskId: firstOpen.taskId,
          subtaskId: firstOpen.subtaskId,
          isVerification: firstOpen.isVerification,
        };
      }
      score += openVerify ? 22 : 16;
      reasons.push(
        openVerify
          ? `Setup has pending verification (${pendingStepCount}/${totalStepCount} left)`
          : `Unfinished setup (${pendingStepCount}/${totalStepCount} steps pending)`,
      );
      if (totalStepCount > 0) {
        subtitle =
          pendingStepCount === totalStepCount
            ? `${totalStepCount} ${totalStepCount === 1 ? "step" : "steps"} to finish`
            : `${pendingStepCount} of ${totalStepCount} steps pending`;
      }
    } else {
      if ((e.activity.unresolvedIssueCount || 0) > 0) {
        score += 14;
        reasons.push("Has unresolved issues");
      }
      if (e.activity.gapDays !== null && e.activity.gapDays <= 3) {
        score += 8;
        reasons.push("Recently active");
      }
    }

    if (timeOfDay === "afternoon") {
      score += 6;
      reasons.push("Afternoon work-focus weight");
    }

    continueCandidates.push({
      id: `cont:${e.activity.id}`,
      activity: e.activity,
      title: formatWorkspaceDisplayTitle(e.activity.name),
      subtitle,
      badgeText: e.snapshot.badgeText,
      resolution: e.resolution,
      snapshot: e.snapshot,
      nextStep,
      pendingStepCount,
      totalStepCount,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  continueCandidates.sort((a, b) => b.rankExplanation.score - a.rankExplanation.score);
  const continueWork = continueCandidates.slice(0, 3);

  // =========================================================================
  // C. TODAY'S ROUTINES — EXCLUSIVELY recurring practices & health exercises
  //    Strictly driven by shared resolveDailyPracticeState
  // =========================================================================
  const routineCandidates: HomeRoutineItem[] = [];
  for (const e of enriched) {
    if (e.resolution.primaryLayout !== "practice") continue;
    const dailyState = resolveDailyPracticeState(e.capInput, { now, timezone });
    const isHealth = e.resolution.practiceSubtype === "health_exercise";

    const reasons: string[] = [];
    let score = 20;
    if (e.activity.pinned) {
      score += 12;
      reasons.push("Pinned routine");
    }
    if (dailyState.status === "pending" || dailyState.status === "later") {
      score += 8;
      reasons.push("Pending today");
    }
    if (timeOfDay === "morning" || timeOfDay === "evening") {
      score += 6;
      reasons.push(`${timeOfDay} routine check-in window`);
    }
    if (isHealth) {
      score += 4;
      reasons.push("Health routine");
    }

    routineCandidates.push({
      id: `routine:${e.activity.id}`,
      activity: e.activity,
      title: formatWorkspaceDisplayTitle(e.activity.name),
      resolution: e.resolution,
      snapshot: e.snapshot,
      dailyState,
      isHealth,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  routineCandidates.sort((a, b) => b.rankExplanation.score - a.rankExplanation.score);
  const todaysRoutines = routineCandidates.slice(0, 4);

  // =========================================================================
  // D. WHAT MOVED FORWARD TODAY — Evidence-backed accomplishments today
  // =========================================================================
  const movedForward: HomeMovedForwardItem[] = [];
  const seenMoved = new Set<string>();
  const coveredPracticeIds = new Set<string>();

  const addMoved = (id: string, title: string, detail: string, href: string) => {
    const key = `${normKey(title)}:${normKey(detail)}`;
    if (seenMoved.has(key)) return;
    seenMoved.add(key);
    movedForward.push({ id, title, detail, href });
  };

  // Completed finite tasks today
  for (const task of input.tasks) {
    if (task.completed) {
      const doneAt = task.updated_at || task.created_at;
      if (localDateKey(doneAt, timezone) === todayKey) {
        addMoved(
          `task-done:${task.id}`,
          formatWorkspaceDisplayTitle(task.title),
          "Completed today.",
          "/tasks",
        );
      }
    }
    // Completed subtasks on active tasks updated today
    if (!task.completed && task.subtasks.length > 0 && localDateKey(task.updated_at, timezone) === todayKey) {
      const doneSubs = task.subtasks.filter((s) => s.completed);
      if (doneSubs.length > 0) {
        const parentAct = enriched.find((e) => e.linkedTasks.some((lt) => lt.id === task.id));
        const href = parentAct
          ? `/activities/${encodeURIComponent(parentAct.activity.id)}`
          : "/tasks";
        const label =
          doneSubs.length === 1
            ? `Finished “${doneSubs[0].title}”.`
            : `${doneSubs.length} of ${task.subtasks.length} steps completed.`;
        addMoved(
          `subtask-done:${task.id}`,
          parentAct ? formatWorkspaceDisplayTitle(parentAct.activity.name) : formatWorkspaceDisplayTitle(task.title),
          label,
          href,
        );
      }
    }
  }

  // Completed work items today
  for (const w of input.workItems) {
    if (w.state === "Completed" && localDateKey(w.at, timezone) === todayKey) {
      const name = nameById.get(w.project);
      if (name) {
        addMoved(
          `work-done:${w.id}`,
          name,
          `Completed ${w.title}`,
          `/activities/${encodeURIComponent(w.project)}`,
        );
      }
    }
  }

  // Performed practice sessions today
  for (const r of todaysRoutines) {
    if (r.dailyState.status === "practised" || r.dailyState.status === "partial") {
      const totalSessions = (r.activity.history || []).filter(
        (h) =>
          h.semantics?.performed === true &&
          (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session"),
      ).length;
      const detail =
        totalSessions === 1
          ? "First session recorded."
          : r.dailyState.sessionCount === 1
            ? "Session recorded today."
            : `${r.dailyState.sessionCount} sessions recorded today.`;
      addMoved(
        `prac-done:${r.activity.id}`,
        r.title,
        detail,
        `/activities/${encodeURIComponent(r.activity.id)}`,
      );
      coveredPracticeIds.add(r.activity.id);
    }
  }

  // Genuine developments today
  for (const dev of input.developments || []) {
    if (coveredPracticeIds.has(dev.activityId)) continue;
    if (
      localDateKey(dev.at, timezone) === todayKey &&
      (dev.progress || dev.outcome || dev.kind === "milestone")
    ) {
      addMoved(
        `dev-done:${dev.source.observationId}`,
        formatWorkspaceDisplayTitle(dev.activityName),
        dev.summary,
        `/activities/${encodeURIComponent(dev.activityId)}`,
      );
    }
  }

  // =========================================================================
  // E. RECENT PROGRESS SUMMARY — ONLY when multi-day evidence exists!
  // =========================================================================
  const weekCutoffMs = now.getTime() - 7 * 86_400_000;
  const activeDaysSet = new Set<string>();
  let weekSessions = 0;
  let weekCompletions = 0;

  for (const a of input.activities) {
    for (const h of a.history || []) {
      const ms = Date.parse(h.occurredAt);
      if (!Number.isFinite(ms) || ms < weekCutoffMs) continue;
      if (
        h.semantics?.performed === true &&
        (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session")
      ) {
        weekSessions += 1;
        activeDaysSet.add(localDateKey(h.occurredAt, timezone));
      } else if (h.progress || h.outcome || h.role === "milestone") {
        weekCompletions += 1;
        activeDaysSet.add(localDateKey(h.occurredAt, timezone));
      }
    }
  }
  for (const t of input.tasks) {
    if (t.completed) {
      const ms = Date.parse(t.updated_at || t.created_at);
      if (Number.isFinite(ms) && ms >= weekCutoffMs) {
        weekCompletions += 1;
        activeDaysSet.add(localDateKey(t.updated_at || t.created_at, timezone));
      }
    }
  }

  let recentProgress: HomeRecentProgress | null = null;
  if (activeDaysSet.size >= 2) {
    const parts: string[] = [];
    if (weekSessions > 0) {
      parts.push(`${weekSessions} recorded ${weekSessions === 1 ? "session" : "sessions"}`);
    }
    if (weekCompletions > 0) {
      parts.push(`${weekCompletions} completed ${weekCompletions === 1 ? "milestone or task" : "milestones & tasks"}`);
    }
    recentProgress = {
      headline: `Active across ${activeDaysSet.size} days this week`,
      detail: parts.join(" · "),
    };
  }

  return {
    timeOfDay,
    greetingText,
    needsAttention,
    continueWork,
    todaysRoutines,
    movedForward: movedForward.slice(0, 6),
    recentProgress,
  };
}
