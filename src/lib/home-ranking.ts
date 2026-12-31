import type { ActivitySummary, AttentionItem, RecentDevelopments } from "@august/shared";
import type { JournalTask } from "./tasks";
import type { Flow, WorkItem } from "./work";
import {
  extractSetupSteps,
  matchLinkedTasksForActivity,
  type WorkspaceCapabilityInput,
  type WorkspaceProgressSnapshot,
  type WorkspaceResolution,
} from "./workspace-capabilities";
import {
  projectActivityState,
  projectDayOutcomes,
  type ActivityProjection,
  type DayOutcomePoint,
} from "./activity-projection";
import type { DailyPracticeState } from "./practice-workspace";
import { formatWorkspaceDisplayTitle } from "./workspace-identity";
import {
  evaluateDailyReminderState,
  type DailyReminderSummary,
  type ReminderOccurrenceOverride,
  type ReminderSchedule,
} from "./reminders";

export type TimeOfDayBucket = "morning" | "afternoon" | "evening";
export type DayScenePeriod = "dawn" | "daylight" | "evening";

export type DayMemoryPoint = {
  id: string;
  activityId: string;
  title: string;
  summary: string;
  sourceQuote: string;
  recordedAt: string;
  dateLabel: string;
  kind: "moment" | "wish" | "memory";
  pinnedToDay: boolean;
  href: string;
  realLinkUrl?: string | null;
  realLinkLabel?: string | null;
};

export type ResurfacedMemoryCard = {
  id: string;
  activityId: string;
  title: string;
  kind: "unfinished_thread" | "wish" | "earlier_memory";
  headline: string;
  whyResurfaced: string;
  dateLabel: string;
  sourceQuote: string;
  primaryActionLabel: string;
  primaryActionHref: string;
  externalUrl?: string | null;
  externalLabel?: string | null;
  canMarkConsumed?: boolean;
};

export type WritingPromptInvitation = {
  id: string;
  text: string;
  kind: "fresh" | "open_question" | "evening";
  sourceLabel?: string | null;
  sourceQuote?: string | null;
  sourceHref?: string | null;
};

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
  compactMetaLine?: string | null;
  isHighPriority: boolean;
  isPastDeadline: boolean;
  dueDateLabel?: string | null;
  dueShortLabel?: string | null;
  daysRemaining?: number | null;
  taskId?: string;
  mergedTaskIds?: string[];
  activityId?: string;
  activityName?: string;
  activity?: ActivitySummary;
  projection?: ActivityProjection;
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
  projection: ActivityProjection;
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
  reminder: DailyReminderSummary;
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
  scenePeriod: DayScenePeriod;
  greetingText: string;
  todayKey: string;
  primaryFocus: HomeAttentionItem | null;
  needsAttention: HomeAttentionItem[];
  continueWork: HomeContinueItem[];
  todaysRoutines: HomeRoutineItem[];
  dueReminders: HomeRoutineItem[];
  dayOutcomes: DayOutcomePoint[];
  dayMemories: DayMemoryPoint[];
  resurfacedMemory: ResurfacedMemoryCard | null;
  writingPrompt: WritingPromptInvitation | null;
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
  if (rawCandidate.includes("@")) return "";

  const first = rawCandidate.split(/\s+/)[0]?.trim() || "";
  if (first.length < 3 || first.length > 24) return "";
  if (!/^[A-Za-z][A-Za-z'-]*$/.test(first)) return "";
  if (first.length <= 3 && first === first.toUpperCase()) return "";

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
  } catch {}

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
    const tz = timezone || "UTC";
    return getHomeDtf(`ldk:${tz}`, "en-CA", {
      timeZone: tz,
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

const homeDtfCache = new Map<string, Intl.DateTimeFormat>();
function getHomeDtf(key: string, locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let fmt = homeDtfCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    homeDtfCache.set(key, fmt);
  }
  return fmt;
}

function formatReadableDate(iso: string, timezone: string, shortMonth = false): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  try {
    const tz = timezone || "UTC";
    return getHomeDtf(`rd:${tz}:${shortMonth ? "s" : "l"}`, "en-US", {
      timeZone: tz,
      month: shortMonth ? "short" : "long",
      day: "numeric",
    }).format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDayMonthShort(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  try {
    const tz = timezone || "UTC";
    return getHomeDtf(`dm:${tz}`, "en-GB", {
      timeZone: tz,
      day: "numeric",
      month: "short",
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
  shortLabel: string;
  isPast: boolean;
  daysRemaining: number;
  score: number;
  reason: string;
} | null {
  if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return null;
  const dueKey = localDateKey(dueAt, timezone);
  const diff = dayDiffFromKeys(todayKey, dueKey);
  const dateText = formatReadableDate(dueAt, timezone, false);
  const shortDate = formatDayMonthShort(dueAt, timezone);

  if (diff < 0) {
    const ago = Math.abs(diff);
    return {
      label: `Due date passed (${dateText} · ${ago} ${ago === 1 ? "day" : "days"} ago)`,
      shortLabel: `Past due · ${shortDate}`,
      isPast: true,
      daysRemaining: diff,
      score: 46,
      reason: `Deadline passed ${ago}d ago (still open)`,
    };
  }
  if (diff === 0) {
    return {
      label: `Due today (${dateText})`,
      shortLabel: `Due today`,
      isPast: false,
      daysRemaining: 0,
      score: 44,
      reason: "Due today",
    };
  }
  if (diff === 1) {
    return {
      label: `Due tomorrow (${dateText})`,
      shortLabel: `Due ${shortDate}`,
      isPast: false,
      daysRemaining: 1,
      score: 38,
      reason: "Due tomorrow",
    };
  }
  if (diff <= 3) {
    return {
      label: `Due ${dateText} · ${diff} days remaining`,
      shortLabel: `Due ${shortDate}`,
      isPast: false,
      daysRemaining: diff,
      score: 34,
      reason: `Due in ${diff} days`,
    };
  }
  if (diff <= 7) {
    return {
      label: `Due ${dateText} · ${diff} days remaining`,
      shortLabel: `Due ${shortDate}`,
      isPast: false,
      daysRemaining: diff,
      score: 22,
      reason: `Due in ${diff} days`,
    };
  }
  return {
    label: `Due ${dateText}`,
    shortLabel: `Due ${shortDate}`,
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
  dismissedPrompts?: ReadonlySet<string>;
  quietMode?: boolean;
  hasPushChannel?: boolean;
  visitSeed?: number;
}): HomePlan {
  const now = input.now || new Date();
  const timezone = input.timezone || "UTC";
  const todayKey = localDateKey(now, timezone);
  const { bucket: timeOfDay, hour } = getTimeOfDayBucket(now, timezone);
  const scenePeriod: DayScenePeriod =
    hour >= 5 && hour < 9 ? "dawn" : hour >= 9 && hour < 17 ? "daylight" : "evening";
  const dismissed = input.dismissedIds || new Set<string>();
  const dismissedPrompts = input.dismissedPrompts || new Set<string>();
  const quietMode = Boolean(input.quietMode);
  const flows = input.flows || {};
  const byId = new Map(input.activities.map((a) => [a.id, a]));
  const nameById = new Map(
    input.activities.map((a) => [a.id, formatWorkspaceDisplayTitle(a.name)]),
  );

  const greetingName = resolveGreetingName(input.preferredName, input.user);
  const greetingText = `${greetingForBucket(timeOfDay)}${greetingName ? `, ${greetingName}.` : "."}`;

  // Helper for compact "Due tomorrow · Allow 1 hour" metadata
  const buildCompactMeta = (
    deadline: ReturnType<typeof describeDeadline>,
    effortMinutes: number | null | undefined,
  ): string | null => {
    const parts: string[] = [];
    if (deadline) {
      if (deadline.daysRemaining === 1) parts.push("Due tomorrow");
      else if (deadline.daysRemaining === 0) parts.push("Due today");
      else if (deadline.isPast) parts.push(deadline.shortLabel);
      else parts.push(deadline.shortLabel);
    }
    if (effortMinutes && effortMinutes > 0) {
      if (effortMinutes === 60) parts.push("Allow 1 hour");
      else if (effortMinutes % 60 === 0) parts.push(`Allow ${effortMinutes / 60} hours`);
      else parts.push(`Allow ${effortMinutes} min`);
    }
    return parts.length ? parts.join(" · ") : null;
  };

  // Project EVERY non-hidden activity through the single authoritative projection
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
      const linkedTasks = matchLinkedTasksForActivity(capInput, input.tasks) as JournalTask[];
      const childActivities = activity.childIds
        .map((cid) => byId.get(cid))
        .filter((c): c is ActivitySummary => Boolean(c));
      const projectWork = input.workItems.filter((w) => w.project === activity.id);
      const projection = projectActivityState(activity, {
        linkedTasks,
        workItems: projectWork,
        childActivities,
        explicitFlow: flows[activity.id],
        now,
        timezone,
      });
      return {
        activity,
        capInput,
        linkedTasks,
        childActivities,
        projectWork,
        projection,
        resolution: projection.resolution,
        snapshot: projection.snapshot,
      };
    })
    // Memory-only, revoked, non-self, or completed items NEVER leak onto active Home slots!
    .filter((e) => !e.projection.authority.isMemoryOnly && !e.projection.isCompleted);

  const setupLinkedTaskIds = new Set<string>();
  for (const e of enriched) {
    if (e.resolution.primaryLayout === "setup") {
      for (const t of e.linkedTasks) {
        setupLinkedTaskIds.add(t.id);
      }
    }
  }

  // =========================================================================
  // A. NEEDS YOUR ATTENTION — Priority tasks, deadlines, prerequisites, verifications
  //    Deduplicated by STABLE SUBJECT + ACTION IDENTITY before choosing sections!
  // =========================================================================
  const attentionCandidates: HomeAttentionItem[] = [];
  const coveredActivityIndex = new Map<string, number>();
  const coveredActivityIds = new Set<string>();
  const coveredStandaloneTaskKeys = new Set<string>();

  // 1. Open finite tasks with explicit priority, deadlines, or linked responsibility prerequisites
  for (const task of input.tasks) {
    if (task.completed) continue;
    if (dismissed.has(`task:${task.id}`)) continue;

    // Match by explicit linkedTasks first (stable subject identity); only fall back to title overlap
    // when a single unambiguous responsibility shares both subject tokens and doesn't belong to another distinct responsibility.
    const linkedMatches = enriched.filter(
      (e) =>
        e.resolution.primaryLayout === "responsibility" &&
        e.linkedTasks.some((lt) => lt.id === task.id),
    );
    const titleMatches =
      linkedMatches.length > 0
        ? linkedMatches
        : enriched.filter(
            (e) =>
              e.resolution.primaryLayout === "responsibility" &&
              titlesOverlap(e.activity.name, task.title),
          );
    const matchingAct = titleMatches.length === 1 ? titleMatches[0] : linkedMatches[0] || undefined;

    const isHighPriority =
      task.priority === "high" || matchingAct?.projection.priority === "high";
    const deadline = describeDeadline(
      task.due_at || matchingAct?.projection.dueAt,
      todayKey,
      timezone,
    );
    const hasPrereqOrPartial = Boolean(
      matchingAct?.projection.openPrerequisite ||
        matchingAct?.projection.confirmedPrerequisite ||
        matchingAct?.projection.latestPartialWork,
    );

    if (setupLinkedTaskIds.has(task.id) && !isHighPriority && !deadline) continue;
    if (!isHighPriority && !hasPrereqOrPartial && (!deadline || (deadline.daysRemaining > 7 && !deadline.isPast))) {
      continue;
    }

    // STABLE SUBJECT DEDUP: if another open task already covers the SAME responsibility activity
    // (e.g. Day 1 "College project form" + Day 2 "Decide title for college form"), merge into the ONE card!
    if (matchingAct && coveredActivityIndex.has(matchingAct.activity.id)) {
      const existingIdx = coveredActivityIndex.get(matchingAct.activity.id)!;
      const existing = attentionCandidates[existingIdx];
      existing.mergedTaskIds = [...new Set([...(existing.mergedTaskIds || (existing.taskId ? [existing.taskId] : [])), task.id])];
      if (isHighPriority) existing.isHighPriority = true;
      if (deadline && (!existing.dueDateLabel || (existing.daysRemaining !== null && existing.daysRemaining !== undefined && deadline.daysRemaining < existing.daysRemaining))) {
        existing.dueDateLabel = deadline.label;
        existing.dueShortLabel = deadline.shortLabel;
        existing.daysRemaining = deadline.daysRemaining;
        existing.isPastDeadline = deadline.isPast;
        existing.subtitle = deadline.label;
        existing.compactMetaLine = buildCompactMeta(deadline, matchingAct.projection.effortEstimateMinutes);
      }
      continue;
    }

    // For standalone tasks without a matched activity: deduplicate ONLY exact same normalized title + same due day + same content
    // so two genuinely separate responsibilities with matching short names (e.g. two different "Renewal" tasks) stay SEPARATE!
    if (!matchingAct) {
      const standaloneKey = `${normKey(task.title)}::${normKey((task.content || "").slice(0, 60))}::${task.due_at ? localDateKey(task.due_at, timezone) : "nodue"}`;
      if (coveredStandaloneTaskKeys.has(standaloneKey)) continue;
      coveredStandaloneTaskKeys.add(standaloneKey);
    }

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
    if (matchingAct?.projection.openPrerequisite) {
      score += 12;
      reasons.push("Has an open prerequisite decision");
    }
    if (matchingAct?.projection.latestPartialWork) {
      score += 8;
      reasons.push("Resumable partial work");
    }

    const subtitle = deadline ? deadline.label : "Open priority responsibility";
    const secondaryLine = isHighPriority ? "Marked as a priority." : null;
    const compactMetaLine = buildCompactMeta(deadline, matchingAct?.projection.effortEstimateMinutes);

    const candidateIndex = attentionCandidates.length;
    if (matchingAct) {
      coveredActivityIds.add(matchingAct.activity.id);
      coveredActivityIndex.set(matchingAct.activity.id, candidateIndex);
    }

    attentionCandidates.push({
      id: matchingAct ? `resp:${matchingAct.activity.id}` : `task:${task.id}`,
      kind: "task_deadline",
      title: matchingAct ? matchingAct.projection.title : formatWorkspaceDisplayTitle(task.title),
      subtitle,
      secondaryLine,
      compactMetaLine,
      isHighPriority,
      isPastDeadline: Boolean(deadline?.isPast),
      dueDateLabel: deadline?.label || null,
      dueShortLabel: deadline?.shortLabel || null,
      daysRemaining: deadline?.daysRemaining ?? null,
      taskId: task.id,
      mergedTaskIds: [task.id],
      activityId: matchingAct?.activity.id,
      activityName: matchingAct ? matchingAct.projection.title : undefined,
      activity: matchingAct?.activity,
      projection: matchingAct?.projection,
      sourceQuote: task.content || null,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  // 2. Finite responsibilities without an open task row (e.g. captured via Universe/Journal directly)
  //    Keep separate responsibilities even if their short names match — dedup strictly by stable activityId!
  for (const e of enriched) {
    if (e.resolution.primaryLayout !== "responsibility") continue;
    if (coveredActivityIds.has(e.activity.id)) continue;
    if (e.linkedTasks.some((t) => t.completed)) continue;
    if (dismissed.has(`resp:${e.activity.id}`)) continue;

    const isHighPriority = e.projection.priority === "high";
    const deadline = describeDeadline(e.projection.dueAt, todayKey, timezone);
    const hasPrereqOrEstimate = Boolean(
      e.projection.openPrerequisite ||
        e.projection.confirmedPrerequisite ||
        e.projection.effortEstimateMinutes ||
        e.projection.latestPartialWork,
    );
    if (!isHighPriority && !deadline && !hasPrereqOrEstimate) continue;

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
    if (e.projection.openPrerequisite) {
      score += 12;
      reasons.push("Has an open prerequisite decision");
    }
    if (e.projection.latestPartialWork) {
      score += 8;
      reasons.push("Resumable partial work");
    }

    coveredActivityIds.add(e.activity.id);

    attentionCandidates.push({
      id: `resp:${e.activity.id}`,
      kind: "responsibility",
      title: e.projection.title,
      subtitle: deadline ? deadline.label : "Open responsibility",
      secondaryLine: isHighPriority ? "Marked as a priority." : null,
      compactMetaLine: buildCompactMeta(deadline, e.projection.effortEstimateMinutes),
      isHighPriority,
      isPastDeadline: Boolean(deadline?.isPast),
      dueDateLabel: deadline?.label || null,
      dueShortLabel: deadline?.shortLabel || null,
      daysRemaining: deadline?.daysRemaining ?? null,
      activityId: e.activity.id,
      activityName: e.projection.title,
      activity: e.activity,
      projection: e.projection,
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
    const matchEnriched = enriched.find((e) => e.activity.id === w.project);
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
      activity: matchEnriched?.activity,
      projection: matchEnriched?.projection,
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
    const matching = enriched.find((e) => e.activity.id === att.activityId);
    if (
      !matching ||
      matching.projection.authority.isMemoryOnly ||
      matching.resolution.primaryLayout === "practice" ||
      matching.resolution.primaryLayout === "setup"
    ) {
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
      activity: matching.activity,
      projection: matching.projection,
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
  // Keep multiple urgent items visible without burying them (up to 5)
  const needsAttention = attentionCandidates.slice(0, 5);
  const primaryFocus = needsAttention[0] || null;

  // =========================================================================
  // B. CONTINUE — Unfinished multi-step setup & active non-practice workspaces
  // =========================================================================
  const continueCandidates: HomeContinueItem[] = [];
  for (const e of enriched) {
    if (!e.projection.authority.homeEligible) continue;
    if (e.resolution.primaryLayout === "practice") continue;
    if (e.resolution.primaryLayout === "responsibility") continue;
    if (e.resolution.primaryLayout === "memory_only") continue;
    if (!e.activity.eligibility.eligible && e.projectWork.length === 0) continue;

    const reasons: string[] = [];
    let score = e.activity.pinned ? 24 : 12;
    if (e.activity.pinned) reasons.push("Pinned workspace");

    let nextStep: HomeContinueItem["nextStep"] = null;
    let pendingStepCount = 0;
    let totalStepCount = 0;
    let subtitle = e.projection.waitingOn
      ? `Waiting on ${e.projection.waitingOn}`
      : e.snapshot.statusLine;

    if (e.resolution.primaryLayout === "setup") {
      const steps = extractSetupSteps(e.capInput, e.linkedTasks, e.childActivities);
      totalStepCount = steps.length;
      const pending = steps.filter((s) => !s.completed);
      pendingStepCount = pending.length;
      if (totalStepCount > 0 && pendingStepCount === 0 && !e.resolution.setupTransitionedToClients) {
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
      title: e.projection.title,
      subtitle,
      badgeText: e.snapshot.badgeText,
      resolution: e.resolution,
      snapshot: e.snapshot,
      projection: e.projection,
      nextStep,
      pendingStepCount,
      totalStepCount,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  continueCandidates.sort((a, b) => b.rankExplanation.score - a.rankExplanation.score);
  const continueWork = continueCandidates.slice(0, 4);

  // =========================================================================
  // C. TODAY'S ROUTINES & REMINDERS — EXCLUSIVELY authorized recurring practices!
  //    Strictly obeys authority.homeEligible && authority.layout === "practice"
  // =========================================================================
  const routineCandidates: HomeRoutineItem[] = [];
  for (const e of enriched) {
    if (!e.projection.authority.homeEligible) continue;
    if (e.projection.authority.layout !== "practice") continue;
    if (!e.projection.dailyPractice) continue;

    const dailyState = e.projection.dailyPractice;
    const isHealth = e.resolution.practiceSubtype === "health_exercise";
    const reminder = evaluateDailyReminderState({
      activityId: e.activity.id,
      activityName: e.projection.title,
      recurrencePreference: e.activity.recurrencePreference,
      history: (e.activity.history || []) as import("./reminders").ReminderHistoryEntryLike[],
      storedSchedule: (e.activity.reminderSchedule as ReminderSchedule | null | undefined) || null,
      occurrenceOverrides: (e.activity.reminderOccurrences as ReminderOccurrenceOverride[] | undefined) || [],
      now,
      timezone,
      hasPushChannel: input.hasPushChannel,
    });

    const reasons: string[] = [];
    let score = 20;
    if (reminder.dueOccurrence) {
      score += 55;
      reasons.push(`Reminder due (${reminder.dueOccurrence.slotLabel})`);
    } else if (reminder.nextOccurrence) {
      score += 18;
      reasons.push(`Upcoming reminder (${reminder.nextOccurrence.slotLabel})`);
    } else if (reminder.needsTimeSelection) {
      score += 14;
      reasons.push("Frequency recorded; reminder times unchosen");
    }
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
      title: e.projection.title,
      resolution: e.resolution,
      snapshot: e.snapshot,
      dailyState,
      reminder,
      isHealth,
      rankExplanation: { score, reasons, timeOfDay },
    });
  }

  routineCandidates.sort((a, b) => b.rankExplanation.score - a.rankExplanation.score);
  const todaysRoutines = routineCandidates.slice(0, 4);
  const dueReminders = routineCandidates.filter((r) => Boolean(r.reminder.dueOccurrence));

  // =========================================================================
  // D. TODAY'S EARNED OUTCOMES (Lit Stars) & TODAY'S MEMORIES (Cabin Windows / Postcards)
  // =========================================================================
  const dayOutcomes = projectDayOutcomes({
    activities: input.activities,
    tasks: input.tasks,
    workItems: input.workItems,
    flows,
    dateKey: todayKey,
    now,
    timezone,
  });

  const movedForward: HomeMovedForwardItem[] = dayOutcomes.slice(0, 6).map((pt) => ({
    id: pt.id,
    title: pt.kind === "practice_session" ? pt.workspaceName : pt.title,
    detail: pt.detail,
    href: pt.href,
  }));

  // Personal moments & wishes for Illustrated Day cabin windows/postcards (NEVER called achievements!)
  const dayMemories: DayMemoryPoint[] = [];
  for (const a of input.activities) {
    if (a.hiddenFromHome || a.hiddenFromDay || a.lifecycle === "archived") continue;
    if (a.owner && a.owner.toLowerCase() !== "self") continue;
    const journalEntries = (a.history || []).filter((h) => !h.quickActionId && !h.quickActionLabel);
    if (!journalEntries.length) continue;
    const todayJournal = journalEntries.filter((h) => localDateKey(h.occurredAt, timezone) === todayKey);
    const pinned = Boolean(a.pinnedToDay);
    if (!pinned && todayJournal.length === 0) continue;

    const latest = (todayJournal.at(-1) || journalEntries.at(-1))!;
    const contract = latest.semanticContract as import("./semantic-contract").ObservationSemanticContract | null | undefined;
    // Skip negative/illness entries from cheerful window highlights unless user explicitly pinned them
    if (!pinned && (contract?.continuity === "temporary_circumstance" || contract?.valence === "negative")) {
      continue;
    }
    const isWish =
      a.nature === "interest" ||
      contract?.actionRequirement === "optional_possibility" ||
      latest.semantics?.kind === "aspiration" ||
      latest.semantics?.kind === "tentative_intention";
    const isMemoryLike =
      pinned ||
      isWish ||
      a.nature === "event" ||
      a.nature === "observation" ||
      a.nature === "entity" ||
      contract?.continuity === "memory_only";

    if (!isMemoryLike) continue;
    const firstLink = (a.savedLinks || a.shortcuts || []).find((l) => Boolean(l.url));
    dayMemories.push({
      id: `mem:${a.id}:${latest.observationId}`,
      activityId: a.id,
      title: formatWorkspaceDisplayTitle(a.name),
      summary: isWish
        ? `Saved for a free evening · ${formatWorkspaceDisplayTitle(a.name)}`
        : a.readableSummary || latest.summary || latest.source.quote,
      sourceQuote: latest.source.quote || a.readableSummary || a.name,
      recordedAt: latest.occurredAt,
      dateLabel: formatReadableDate(latest.occurredAt, timezone, true),
      kind: isWish ? "wish" : pinned ? "moment" : "memory",
      pinnedToDay: pinned,
      href: `/activities/${encodeURIComponent(a.id)}`,
      realLinkUrl: firstLink?.url || null,
      realLinkLabel: firstLink?.label || null,
    });
  }
  dayMemories.sort((a, b) => Number(b.pinnedToDay) - Number(a.pinnedToDay) || b.recordedAt.localeCompare(a.recordedAt));

  // =========================================================================
  // E. AT MOST ONE USEFUL RESURFACED MEMORY OR UNFINISHED THREAD PER VISIT
  //    Never repeats an item already on Home; respects quiet mode, privacy, dismissals & fulfilled wishes.
  // =========================================================================
  const alreadyVisibleActivityIds = new Set<string>([
    ...needsAttention.map((i) => i.activityId).filter((x): x is string => Boolean(x)),
    ...dueReminders.map((r) => r.activity.id),
    ...todaysRoutines.map((r) => r.activity.id),
  ]);

  let resurfacedMemory: ResurfacedMemoryCard | null = null;
  if (!quietMode) {
    const resurfacePool: Array<ResurfacedMemoryCard & { priorityScore: number }> = [];

    // 1. Concrete unfinished thread (e.g. agent reported a fix pending human test!)
    for (const e of enriched) {
      if (alreadyVisibleActivityIds.has(e.activity.id)) continue;
      if (e.activity.excludedFromDiscovery || e.activity.hiddenFromHome) continue;
      if (dismissed.has(`resurface:${e.activity.id}`)) continue;
      const pendingVerif = (e.activity.history || []).slice().reverse().find((h) => h.verificationPending);
      const awaitingWork = e.projectWork.find((w) => w.state === "Awaiting verification");
      if (pendingVerif || awaitingWork) {
        const at = awaitingWork?.at || pendingVerif?.occurredAt || e.activity.lastInvolvedAt;
        const firstLink = e.projection.primaryLink;
        resurfacePool.push({
          id: `resurface:${e.activity.id}`,
          activityId: e.activity.id,
          title: e.projection.title,
          kind: "unfinished_thread",
          headline: awaitingWork
            ? `Your agent reported a fix for ${awaitingWork.title}. You wanted to test it.`
            : pendingVerif?.summary || `Waiting on your verification for ${e.projection.title}.`,
          whyResurfaced: "Agent report pending your verification — never marked fixed automatically",
          dateLabel: formatReadableDate(at, timezone, true),
          sourceQuote: pendingVerif?.source.quote || awaitingWork?.next || awaitingWork?.comment || "",
          primaryActionLabel: "Open test notes",
          primaryActionHref: `/activities/${encodeURIComponent(e.activity.id)}`,
          externalUrl: firstLink?.url || awaitingWork?.resource || null,
          externalLabel: firstLink?.label || (awaitingWork?.resource ? "Open resource" : null),
          canMarkConsumed: false,
          priorityScore: 40,
        });
      }
    }

    // 2. Saved wish / interest for later (e.g. Silver Palace gameplay) — NEVER after "Dekh liya"!
    //    Exclude project/setup/portfolio/work ideas (e.g. a 3D showcase video for Freelancer Profile belongs with its project!).
    const WORK_OR_PROJECT_HINTS = new Set([
      "setup_onboarding",
      "software_project",
      "creative_project",
      "job_search",
      "finite_responsibility",
      "monitoring",
      "health_routine",
      "recurring_practice",
    ]);
    const WORK_PATH_RE = /\b(work|career|freelanc|portfolio|client|projects?|setup|college|school|study|admin|finance|builds?)\b/i;
    const PROJECT_CONTEXT_NAMES = input.activities
      .filter(
        (act) =>
          act.nature === "project" ||
          act.objectiveHint === "setup_onboarding" ||
          act.objectiveHint === "software_project" ||
          act.objectiveHint === "creative_project" ||
          act.objectiveHint === "job_search",
      )
      .map((act) => act.name.toLowerCase())
      .filter((n) => n.length >= 4);

    for (const a of input.activities) {
      if (alreadyVisibleActivityIds.has(a.id)) continue;
      if (a.hiddenFromHome || a.excludedFromDiscovery || a.lifecycle === "archived" || a.lifecycle === "concluded") continue;
      if (a.wishFulfilled) continue;
      if (dismissed.has(`resurface:${a.id}`)) continue;
      if (a.owner && a.owner.toLowerCase() !== "self") continue;

      // Project/setup-linked items belong with their workspace, NEVER under leisure wishes
      if (a.parentId) continue;
      if (
        a.nature === "project" ||
        a.nature === "finite_task" ||
        a.nature === "temporary_responsibility" ||
        a.nature === "research"
      ) {
        continue;
      }
      if (a.objectiveHint && WORK_OR_PROJECT_HINTS.has(a.objectiveHint)) continue;
      if ((a.paths || []).some((p) => p.some((seg) => WORK_PATH_RE.test(seg)))) continue;

      const journalEntries = (a.history || []).filter((h) => !h.quickActionId && !h.quickActionLabel);
      const earliest = journalEntries[0];
      if (!earliest) continue;
      const contract = earliest.semanticContract as import("./semantic-contract").ObservationSemanticContract | null | undefined;
      if (contract?.valence === "negative" || contract?.continuity === "temporary_circumstance") continue;
      if (contract?.revoked || contract?.cancelled || contract?.negated) continue;
      if (
        contract?.actionRequirement === "explicit_finite_responsibility" ||
        contract?.actionRequirement === "existing_responsibility_update"
      ) {
        continue;
      }

      const combinedText = `${a.name} ${earliest.source.quote || ""} ${a.readableSummary || ""}`.toLowerCase();
      // If an idea explicitly references an active project/setup/portfolio/profile (e.g. showcase video for Freelancer Profile),
      // keep it with its work context instead of surfacing it as a leisure wish.
      const referencesWorkContext =
        /\b(freelanc\w*|portfolio|client|profile\s+setup|showcase\s+video|demo\s+reel|resume|interview|submission|repo|deploy)\b/i.test(
          combinedText,
        ) ||
        PROJECT_CONTEXT_NAMES.some((pname) => {
          const tokens = pname.split(/\s+/).filter((t) => t.length >= 4);
          return tokens.length > 0 && tokens.every((t) => combinedText.includes(t));
        });
      if (referencesWorkContext) continue;

      const isWish =
        a.nature === "interest" ||
        contract?.actionRequirement === "optional_possibility" ||
        earliest.semantics?.kind === "aspiration" ||
        earliest.semantics?.kind === "tentative_intention";

      const daysAgo = dayDiffFromKeys(localDateKey(earliest.occurredAt, timezone), todayKey);
      if (isWish && daysAgo >= 1) {
        const firstLink = (a.savedLinks || a.shortcuts || []).find((l) => Boolean(l.url));
        resurfacePool.push({
          id: `resurface:${a.id}`,
          activityId: a.id,
          title: formatWorkspaceDisplayTitle(a.name),
          kind: "wish",
          headline: earliest.source.quote || a.readableSummary,
          whyResurfaced: `Saved ${daysAgo === 1 ? "yesterday" : `${daysAgo} days ago`} · Revisit anytime`,
          dateLabel: formatReadableDate(earliest.occurredAt, timezone, true),
          sourceQuote: earliest.source.quote || a.readableSummary,
          primaryActionLabel: "Open note",
          primaryActionHref: `/activities/${encodeURIComponent(a.id)}`,
          externalUrl: firstLink?.url || null,
          externalLabel: firstLink?.label || null,
          canMarkConsumed: true,
          priorityScore: 30,
        });
      }
    }

    if (resurfacePool.length > 0) {
      resurfacePool.sort((a, b) => b.priorityScore - a.priorityScore || a.id.localeCompare(b.id));
      const seed = Math.abs(input.visitSeed ?? dayDiffFromKeys("2026-01-01", todayKey));
      const topScore = resurfacePool[0].priorityScore;
      const topTier = resurfacePool.filter((c) => c.priorityScore >= topScore - 10);
      const chosen = topTier[seed % topTier.length] || resurfacePool[0];
      resurfacedMemory = {
        id: chosen.id,
        activityId: chosen.activityId,
        title: chosen.title,
        kind: chosen.kind,
        headline: chosen.headline,
        whyResurfaced: chosen.whyResurfaced,
        dateLabel: chosen.dateLabel,
        sourceQuote: chosen.sourceQuote,
        primaryActionLabel: chosen.primaryActionLabel,
        primaryActionHref: chosen.primaryActionHref,
        externalUrl: chosen.externalUrl,
        externalLabel: chosen.externalLabel,
        canMarkConsumed: chosen.canMarkConsumed,
      };
    }
  }

  // =========================================================================
  // F. AT MOST ONE OPTIONAL WRITING INVITATION (stable while typing, dismissible)
  // =========================================================================
  const SENSITIVE_PROMPT_RE = /\b(fever|illness|sick|doctor|hospital|grief|depress|anxiet|loss|debt|divorce|pain|dizziness|vertigo|therapy)\b/i;
  let writingPrompt: WritingPromptInvitation | null = null;

  const isFreshAccount = input.activities.length === 0 && input.tasks.length === 0;
  if (isFreshAccount) {
    const pid = `fresh:${todayKey}`;
    if (!dismissedPrompts.has(pid) && !dismissed.has(`prompt:${pid}`)) {
      writingPrompt = {
        id: pid,
        text: "What would you like to remember?",
        kind: "fresh",
      };
    }
  } else {
    // Prefer a grounded, non-sensitive open prerequisite/question first
    const groundedPrereq = primaryFocus?.projection?.openPrerequisite;
    if (
      groundedPrereq &&
      !SENSITIVE_PROMPT_RE.test(`${primaryFocus?.title || ""} ${groundedPrereq.label}`)
    ) {
      const pid = `prereq:${primaryFocus?.activityId}:${groundedPrereq.id}:${todayKey}`;
      if (!dismissedPrompts.has(pid) && !dismissed.has(`prompt:${pid}`)) {
        const cleanNoun = groundedPrereq.label
          .replace(/^(decide|choose|pick|select|finali[sz]e)\s+(?:on\s+)?(?:a\s+|an\s+|the\s+|my\s+)?/i, "")
          .replace(/\s+first\.?$/i, "")
          .trim()
          .toLowerCase();
        writingPrompt = {
          id: pid,
          text: cleanNoun ? `Did you settle on a ${cleanNoun}?` : `Did you decide on ${primaryFocus?.title}?`,
          kind: "open_question",
          sourceLabel: primaryFocus?.title || null,
          sourceQuote: groundedPrereq.sourceQuote || primaryFocus?.sourceQuote || null,
          sourceHref: primaryFocus?.activityId ? `/activities/${encodeURIComponent(primaryFocus.activityId)}` : null,
        };
      }
    }
    if (!writingPrompt && timeOfDay === "evening") {
      const pid = `evening:${todayKey}`;
      if (!dismissedPrompts.has(pid) && !dismissed.has(`prompt:${pid}`)) {
        writingPrompt = {
          id: pid,
          text: "What stayed with you today?",
          kind: "evening",
        };
      }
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
    if (a.hiddenFromHome) continue;
    for (const h of a.history || []) {
      const ms = Date.parse(h.occurredAt);
      if (!Number.isFinite(ms) || ms < weekCutoffMs) continue;
      const c = h.semanticContract as import("./semantic-contract").ObservationSemanticContract | null | undefined;
      if (c?.valence === "negative" || c?.continuity === "temporary_circumstance" || c?.continuity === "memory_only") {
        continue;
      }
      if (
        h.semantics?.performed === true &&
        (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session")
      ) {
        weekSessions += 1;
        activeDaysSet.add(localDateKey(h.occurredAt, timezone));
      } else if (h.progress || h.role === "milestone") {
        weekCompletions += 1;
        activeDaysSet.add(localDateKey(h.occurredAt, timezone));
      }
    }
  }
  for (const t of input.tasks) {
    if (t.completed) {
      const ts = t.completed_at || t.updated_at || t.created_at;
      const ms = Date.parse(ts);
      if (Number.isFinite(ms) && ms >= weekCutoffMs) {
        weekCompletions += 1;
        activeDaysSet.add(localDateKey(ts, timezone));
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
    scenePeriod,
    greetingText,
    todayKey,
    primaryFocus,
    needsAttention,
    continueWork,
    todaysRoutines,
    dueReminders,
    dayOutcomes,
    dayMemories,
    resurfacedMemory,
    writingPrompt,
    movedForward,
    recentProgress,
  };
}
