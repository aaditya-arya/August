import type {
  ActivityEventRole,
  ActivityLifecycleAction,
  ActivityNature,
  Observation,
  project,
} from "./universe";
import { normalizeNameToken } from "./universe";

export type ProjectedWorld = ReturnType<typeof project>;

export type ActivityLifecycle =
  | "active"
  | "exploring"
  | "paused"
  | "archived"
  | "concluded"
  | "dormant";

export type SourceRef = {
  noteId: string;
  observationId: string;
  quote: string;
  writtenAt: string;
  occurredAt: string;
  owner: string;
  intent: string;
  status: string;
};

export type ActivityHistoryEntry = {
  observationId: string;
  noteId: string;
  writtenAt: string;
  occurredAt: string;
  occurredDiffersFromWritten: boolean;
  day: string;
  role: ActivityEventRole;
  intent: string;
  status: string;
  attention: boolean;
  attentionCount: number | null;
  progress: boolean;
  progressSummary: string;
  outcome: boolean;
  outcomeSummary: string;
  outcomeLinkedTo: string;
  reasoning: string;
  futureIntention: string;
  openQuestion: string;
  resources: string[];
  source: SourceRef;
};

export type ActivityStateChange = {
  from: string;
  to: string;
  at: string;
  source: SourceRef;
};

export type ActivityDecision = {
  summary: string;
  reasoning: string;
  at: string;
  source: SourceRef;
};

export type ActivitySignals = {
  attentionEvents: number;
  reportedAttentionCount: number;
  progressEvents: number;
  outcomeEvents: number;
  zeroProgressSessions: number;
};

export type ActivityRecord = {
  id: string;
  name: string;
  kind: string;
  nature: ActivityNature;
  owner: string;
  paths: string[][];
  lifecycle: ActivityLifecycle;
  lifecycleSource: "user" | "inferred";
  pinned: boolean;
  currentState: string;
  firstMentionedAt: string;
  lastInvolvedAt: string;
  previousInvolvedAt: string | null;
  lastWrittenAt: string;
  gapDays: number | null;
  signals: ActivitySignals;
  stateChanges: ActivityStateChange[];
  milestones: ActivityHistoryEntry[];
  experiments: ActivityHistoryEntry[];
  unresolvedIssues: ActivityHistoryEntry[];
  decisions: ActivityDecision[];
  outcomes: ActivityHistoryEntry[];
  futureIntentions: ActivityHistoryEntry[];
  openQuestions: ActivityHistoryEntry[];
  resources: string[];
  parentId: string | null;
  childIds: string[];
  relatedEntities: string[];
  history: ActivityHistoryEntry[];
  sameDayInteractionCount: Record<string, number>;
};

export type ResumeFact = {
  label: string;
  value: string;
  sources: SourceRef[];
};

export type ResumeSuggestion = {
  origin: "suggestion";
  text: string;
  basis: string;
  groundedIn: SourceRef[];
};

export type ResumeContext = {
  activityId: string;
  name: string;
  kind: string;
  nature: ActivityNature;
  lifecycle: ActivityLifecycle;
  lastInvolvedAt: string;
  previousInvolvedAt: string | null;
  gapDays: number | null;
  lastDoing: { summary: string; sources: SourceRef[] } | null;
  why: { summary: string; sources: SourceRef[] } | null;
  lastAccomplished: { summary: string; at: string; sources: SourceRef[] } | null;
  notWorking: Array<{ summary: string; at: string; sources: SourceRef[] }>;
  alreadyTried: Array<{ summary: string; at: string; sources: SourceRef[] }>;
  decisions: ActivityDecision[];
  plannedNext: {
    status: "specified" | "unspecified";
    summary: string | null;
    note: string;
    sources: SourceRef[];
  };
  relevantResources: string[];
  changesSincePrevious: ActivityStateChange[];
  facts: ResumeFact[];
  suggestions: ResumeSuggestion[];
  sources: SourceRef[];
};

export type ResumeSnapshot = {
  activityId: string;
  name: string;
  nature: ActivityNature;
  lifecycle: ActivityLifecycle;
  currentState: string;
  pinned: boolean;
  lastInvolvedAt: string;
  gapDays: number | null;
  lastSummary: string;
  unresolvedIssueCount: number;
  hasExplicitNextStep: boolean;
  plannedNext: string | null;
  sources: SourceRef[];
};

export type LifeSnapshot = {
  generatedAt: string;
  activeActivities: ResumeSnapshot[];
  exploring: ResumeSnapshot[];
  pausedCount: number;
  archivedCount: number;
  concludedCount: number;
  dormantCount: number;
  pendingClarifications: number;
  recentAreas: Array<{ path: string[]; count: number; latestAt: string }>;
};

export type RecentDevelopmentItem = {
  activityId: string;
  activityName: string;
  nature: ActivityNature;
  kind:
    | "milestone"
    | "progress"
    | "outcome"
    | "discovery"
    | "experience"
    | "issue"
    | "decision"
    | "attention_only";
  summary: string;
  at: string;
  writtenAt: string;
  attention: boolean;
  attentionCount: number | null;
  progress: boolean;
  outcome: boolean;
  linkedTo: string | null;
  source: SourceRef;
};

export type RecentDevelopments = {
  windowDays: number;
  since: string;
  items: RecentDevelopmentItem[];
  counts: {
    milestones: number;
    outcomes: number;
    progressEvents: number;
    zeroProgressAttempts: number;
    attentionOnly: number;
  };
};

export type ForgottenIntention = {
  id: string;
  activityId: string;
  name: string;
  nature: ActivityNature;
  reason: "explicit_intention" | "unresolved_issue" | "open_question" | "unfinished_task";
  summary: string;
  lastInvolvedAt: string;
  gapDays: number;
  sources: SourceRef[];
  dismissable: true;
};

export type EvolutionEntry = {
  activityId: string;
  name: string;
  nature: ActivityNature;
  paths: string[][];
  firstMentionedAt: string;
  lastInvolvedAt: string;
  firstState: string;
  currentState: string;
  lifecycle: ActivityLifecycle;
  transitionCount: number;
  transitions: ActivityStateChange[];
  milestoneCount: number;
  outcomeCount: number;
};

export type EvolutionOverview = {
  totalTracked: number;
  withTransitions: EvolutionEntry[];
  emergingInterests: EvolutionEntry[];
  steadyProjects: EvolutionEntry[];
  concluded: EvolutionEntry[];
};

export type ChangesSinceResult = {
  since: string;
  newObservationCount: number;
  updatedActivities: Array<{
    activityId: string;
    name: string;
    nature: ActivityNature;
    newEntries: number;
    newMilestones: number;
    newOutcomes: number;
    newIssues: number;
    stateChanges: ActivityStateChange[];
    sources: SourceRef[];
  }>;
  newlyResolvedPendingNoteIds: string[];
};

export type RelevantMemoryMatch = {
  activityId: string;
  name: string;
  kind: string;
  nature: ActivityNature;
  lifecycle: ActivityLifecycle;
  currentState: string;
  score: number;
  matchedOn: string[];
  lastInvolvedAt: string;
  excerpt: string;
  sources: SourceRef[];
};

export type PersonalMilestone = {
  id: string;
  activityId: string;
  activityName: string;
  parentActivityId: string | null;
  type: "milestone" | "outcome";
  summary: string;
  at: string;
  writtenAt: string;
  linkedTo: string | null;
  source: SourceRef;
};

export type ActivityOptions = {
  now?: Date;
  dormantAfterDays?: number;
  recentDays?: number;
  forgottenAfterDays?: number;
};

const MS_PER_DAY = 86_400_000;

function toDay(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso.slice(0, 10);
  return new Date(parsed).toISOString().slice(0, 10);
}

function diffDays(fromIso: string, toDate: Date): number | null {
  const fromMs = Date.parse(fromIso);
  if (!Number.isFinite(fromMs)) return null;
  return Math.max(0, Math.floor((toDate.getTime() - fromMs) / MS_PER_DAY));
}

function inferRole(obs: Observation): ActivityEventRole {
  if (obs.role) return obs.role;
  const text = `${obs.intent} ${obs.status} ${obs.quote}`.toLowerCase();
  if (/\b(paused|on hold|taking a break|ruka|ruk diya)\b/.test(text)) return "pause";
  if (/\b(resumed|picked back up|back to|restart|wapas shuru)\b/.test(text)) return "resume";
  if (/\b(archived|dropped|abandoned|not interested anymore|nahi chahiye|chhod diya)\b/.test(text))
    return "archive";
  if (/\b(concluded|launched|graduated|shipped|completed|finished|finalized)\b/.test(text))
    return obs.nature === "project" || obs.nature === "ongoing_activity" ? "milestone" : "conclude";
  if (/\b(interview|offer|accepted|sold|profit|hit \d+|received|outcome|result)\b/.test(text))
    return "outcome";
  if (/\b(decided|switched to|chose|choosing|picked|faisla)\b/.test(text)) return "decision";
  if (/\b(bug|error|broken|issue|crash|failing|couldn'?t fix|still confusing|stuck|slow|problem|nhi ho raha)\b/.test(text))
    return "issue";
  if (/\b(fixed|solved|resolved|clicked|finally understood|samajh aa gaya)\b/.test(text))
    return "resolution";
  if (/\b(tried|experiment|tested|testing|attempt|debug|debugging)\b/.test(text))
    return "experiment";
  if (/\b(installed|built|implemented|submitted|completed|milestone)\b/.test(text))
    return "milestone";
  if (/\b(plan to|going to|will |want to next|need to|gonna|karna hai)\b/.test(text))
    return "intention";
  if (obs.openQuestion || /\?/.test(obs.quote)) return "question";
  if (/\b(watched|played|listened|read|spotted|visited|missed)\b/.test(text))
    return "experience";
  return "mention";
}

function inferNature(
  item: { name: string; kind: string; history: Observation[] },
  childrenCount: number,
): ActivityNature {
  const explicit = item.history
    .slice()
    .reverse()
    .find((h) => h.nature)?.nature;
  if (explicit) return explicit;
  if (childrenCount > 0) return "project";
  const kind = item.kind.toLowerCase();
  const pathText = item.history
    .flatMap((h) => h.paths.flat())
    .join(" ")
    .toLowerCase();
  if (/\b(person|place|friend|family|city|country|device|hardware|tool|book|movie|film|song|game)\b/.test(kind))
    return "entity";
  if (/\b(project|app|software|website|os|system|product|tool)\b/.test(kind) || /\bprojects?\b/.test(pathText))
    return "project";
  if (/\b(task|todo|errand|chore)\b/.test(kind)) return "finite_task";
  if (/\b(decision|choice)\b/.test(kind)) return "decision";
  if (/\b(issue|bug|error|observation)\b/.test(kind)) return "observation";
  if (/\b(event|appointment|trip|interview)\b/.test(kind)) return "event";
  if (/\b(research|topic|concept|study|learning)\b/.test(kind) || /\b(learning|research|education)\b/.test(pathText))
    return "research";
  if (/\b(ambition|goal|dream|career)\b/.test(kind)) return "long_term_ambition";
  if (/\b(interest|hobby|craft|music|entertainment)\b/.test(kind)) return "interest";
  if (item.history.length >= 2) return "ongoing_activity";
  return "observation";
}

function inferSignals(obs: Observation, role: ActivityEventRole) {
  const text = `${obs.intent} ${obs.status} ${obs.quote}`.toLowerCase();
  const attention =
    obs.attention !== undefined
      ? obs.attention
      : role !== "outcome" || /\b(worked|spent|checked|watched|played|read|tried|debugged|studied)\b/.test(text);
  const progress =
    obs.progress !== undefined
      ? obs.progress
      : ["milestone", "resolution"].includes(role) ||
        (role === "experiment" && /\b(worked|improved|learned|understood|clicked)\b/.test(text));
  const outcome = obs.outcome !== undefined ? obs.outcome : role === "outcome";
  return {
    attention,
    attentionCount: obs.attentionCount ?? null,
    progress,
    progressSummary:
      obs.progressSummary || (progress ? obs.status || obs.intent : ""),
    outcome,
    outcomeSummary:
      obs.outcomeSummary || (outcome ? obs.status || obs.intent : ""),
    outcomeLinkedTo: obs.outcomeLinkedTo || "",
  };
}

function toSourceRef(obs: Observation): SourceRef {
  const occurredAt =
    obs.occurredAt && Number.isFinite(Date.parse(obs.occurredAt))
      ? new Date(obs.occurredAt).toISOString()
      : obs.at;
  return {
    noteId: obs.note,
    observationId: obs.id,
    quote: obs.quote,
    writtenAt: obs.at,
    occurredAt,
    owner: obs.owner,
    intent: obs.intent,
    status: obs.status,
  };
}

function isLifecycleOverride(
  action: unknown,
): action is ActivityLifecycleAction {
  return (
    action === "pause" ||
    action === "resume" ||
    action === "archive" ||
    action === "conclude"
  );
}

function resolveLifecycle(
  history: ActivityHistoryEntry[],
  nature: ActivityNature,
  lifecycleOverride: ActivityLifecycleAction | undefined,
  gapDays: number | null,
  dormantAfterDays: number,
): { lifecycle: ActivityLifecycle; source: "user" | "inferred" } {
  if (lifecycleOverride === "pause") return { lifecycle: "paused", source: "user" };
  if (lifecycleOverride === "archive") return { lifecycle: "archived", source: "user" };
  if (lifecycleOverride === "conclude") return { lifecycle: "concluded", source: "user" };
  if (lifecycleOverride === "resume") return { lifecycle: "active", source: "user" };

  // Infer from chronological role events without ever auto-abandoning
  const latestLifecycleEvent = history
    .slice()
    .reverse()
    .find((h) => ["pause", "resume", "archive", "conclude"].includes(h.role));
  if (latestLifecycleEvent?.role === "pause")
    return { lifecycle: "paused", source: "inferred" };
  if (latestLifecycleEvent?.role === "archive")
    return { lifecycle: "archived", source: "inferred" };
  if (
    latestLifecycleEvent?.role === "conclude" &&
    (nature === "finite_task" || nature === "event" || nature === "decision")
  )
    return { lifecycle: "concluded", source: "inferred" };

  if (gapDays !== null && gapDays >= dormantAfterDays) {
    return { lifecycle: "dormant", source: "inferred" };
  }
  if (nature === "interest" || nature === "research") {
    return { lifecycle: "exploring", source: "inferred" };
  }
  return { lifecycle: "active", source: "inferred" };
}

function dedupeSources(sources: SourceRef[]): SourceRef[] {
  const seen = new Map<string, SourceRef>();
  for (const s of sources) {
    if (!seen.has(s.observationId)) seen.set(s.observationId, s);
  }
  return [...seen.values()];
}

export function buildActivities(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ActivityRecord[] {
  const now = options.now || new Date();
  const dormantAfterDays = options.dormantAfterDays ?? 45;

  // Map normalized names/aliases to subject ids for dynamic parent/child linking
  const nameToId = new Map<string, string>();
  const idSet = new Set(world.items.map((i) => i.id));
  for (const item of world.items) {
    nameToId.set(normalizeNameToken(item.name), item.id);
    for (const h of item.history) {
      if (h.alias) nameToId.set(normalizeNameToken(h.alias), item.id);
    }
  }

  // First pass: resolve parentId for each item
  const parentMap = new Map<string, string | null>();
  const childrenMap = new Map<string, string[]>();
  for (const item of world.items) {
    const rawParent =
      ("parentOverride" in item && typeof item.parentOverride === "string"
        ? item.parentOverride === "none"
          ? ""
          : item.parentOverride
        : item.history
            .slice()
            .reverse()
            .find((h) => h.parentActivity)?.parentActivity) || "";
    let parentId: string | null = null;
    if (rawParent) {
      if (idSet.has(rawParent) && rawParent !== item.id) {
        parentId = rawParent;
      } else {
        const candidate = nameToId.get(normalizeNameToken(rawParent));
        if (candidate && candidate !== item.id) parentId = candidate;
      }
    }
    parentMap.set(item.id, parentId);
    if (parentId) {
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
      childrenMap.get(parentId)!.push(item.id);
    }
  }

  // Group paths per item
  const pathsByItem = new Map<string, string[][]>();
  for (const g of world.groups) {
    for (const itemId of g.items) {
      if (!pathsByItem.has(itemId)) pathsByItem.set(itemId, []);
      pathsByItem.get(itemId)!.push(g.path);
    }
  }

  return world.items
    .map((item): ActivityRecord => {
      const childIds = childrenMap.get(item.id) || [];
      const parentId = parentMap.get(item.id) || null;
      const nature = inferNature(item, childIds.length);
      const historyEntries: ActivityHistoryEntry[] = item.history
        .map((obs) => {
          const source = toSourceRef(obs);
          const role = inferRole(obs);
          const sig = inferSignals(obs, role);
          return {
            observationId: obs.id,
            noteId: obs.note,
            writtenAt: source.writtenAt,
            occurredAt: source.occurredAt,
            occurredDiffersFromWritten:
              toDay(source.occurredAt) !== toDay(source.writtenAt),
            day: toDay(source.occurredAt),
            role,
            intent: obs.intent,
            status: obs.status,
            attention: sig.attention,
            attentionCount: sig.attentionCount,
            progress: sig.progress,
            progressSummary: sig.progressSummary,
            outcome: sig.outcome,
            outcomeSummary: sig.outcomeSummary,
            outcomeLinkedTo: sig.outcomeLinkedTo,
            reasoning: obs.reasoning || "",
            futureIntention: obs.futureIntention || "",
            openQuestion: obs.openQuestion || "",
            resources: obs.resources || [],
            source,
          };
        })
        .sort(
          (a, b) =>
            a.occurredAt.localeCompare(b.occurredAt) ||
            a.writtenAt.localeCompare(b.writtenAt) ||
            a.observationId.localeCompare(b.observationId),
        );

      // Build preserved state transitions without overwriting history
      const stateChanges: ActivityStateChange[] = [];
      let prevState = "";
      for (const entry of historyEntries) {
        if (entry.status && entry.status !== prevState) {
          if (prevState) {
            stateChanges.push({
              from: prevState,
              to: entry.status,
              at: entry.occurredAt,
              source: entry.source,
            });
          }
          prevState = entry.status;
        }
      }

      // Compute signals (strictly factual, no productivity scores)
      const signals: ActivitySignals = {
        attentionEvents: 0,
        reportedAttentionCount: 0,
        progressEvents: 0,
        outcomeEvents: 0,
        zeroProgressSessions: 0,
      };
      const sameDayInteractionCount: Record<string, number> = {};
      for (const entry of historyEntries) {
        sameDayInteractionCount[entry.day] =
          (sameDayInteractionCount[entry.day] || 0) + 1;
        if (entry.attention) {
          signals.attentionEvents += 1;
          signals.reportedAttentionCount += entry.attentionCount ?? 1;
          if (!entry.progress && !entry.outcome) {
            signals.zeroProgressSessions += 1;
          }
        }
        if (entry.progress) signals.progressEvents += 1;
        if (entry.outcome) signals.outcomeEvents += 1;
      }

      // Unresolved issues: issues without a subsequent resolution entry
      const lastResolutionAt =
        historyEntries
          .filter((h) => h.role === "resolution")
          .at(-1)?.occurredAt || "";
      const unresolvedIssues = historyEntries.filter(
        (h) => h.role === "issue" && (!lastResolutionAt || h.occurredAt > lastResolutionAt),
      );

      const milestones = historyEntries.filter((h) => h.role === "milestone");
      const experiments = historyEntries.filter((h) => h.role === "experiment");
      const outcomes = historyEntries.filter((h) => h.outcome);
      const decisions: ActivityDecision[] = historyEntries
        .filter((h) => h.role === "decision" || Boolean(h.reasoning))
        .map((h) => ({
          summary: h.status || h.intent,
          reasoning: h.reasoning,
          at: h.occurredAt,
          source: h.source,
        }));
      const futureIntentions = historyEntries.filter((h) =>
        Boolean(h.futureIntention),
      );
      const openQuestions = historyEntries.filter((h) =>
        Boolean(h.openQuestion),
      );
      const resources = [
        ...new Set(historyEntries.flatMap((h) => h.resources)),
      ];
      const relatedEntities = [
        ...new Set(item.history.flatMap((h) => h.related)),
      ];

      const firstMentionedAt = historyEntries[0].occurredAt;
      const lastInvolvedAt = historyEntries.at(-1)!.occurredAt;
      const previousInvolvedAt =
        historyEntries.length >= 2
          ? historyEntries.at(-2)!.occurredAt
          : null;
      const lastWrittenAt = historyEntries
        .map((h) => h.writtenAt)
        .sort()
        .at(-1)!;
      const gapDays = diffDays(lastInvolvedAt, now);

      const lifecycleOverride =
        "lifecycleOverride" in item &&
        isLifecycleOverride(item.lifecycleOverride)
          ? item.lifecycleOverride
          : undefined;
      const { lifecycle, source: lifecycleSource } = resolveLifecycle(
        historyEntries,
        nature,
        lifecycleOverride,
        gapDays,
        dormantAfterDays,
      );

      return {
        id: item.id,
        name: item.name,
        kind: item.kind,
        nature,
        owner: item.history[0]?.owner || "self",
        paths: pathsByItem.get(item.id) || item.history[0]?.paths || [],
        lifecycle,
        lifecycleSource,
        pinned: Boolean("pinned" in item && item.pinned),
        currentState: item.status,
        firstMentionedAt,
        lastInvolvedAt,
        previousInvolvedAt,
        lastWrittenAt,
        gapDays,
        signals,
        stateChanges,
        milestones,
        experiments,
        unresolvedIssues,
        decisions,
        outcomes,
        futureIntentions,
        openQuestions,
        resources,
        parentId,
        childIds,
        relatedEntities,
        history: historyEntries,
        sameDayInteractionCount,
      };
    })
    .sort((a, b) => b.lastInvolvedAt.localeCompare(a.lastInvolvedAt));
}

export function buildResumeContext(
  world: ProjectedWorld,
  activityId: string,
  options: ActivityOptions = {},
): ResumeContext | null {
  const activities = buildActivities(world, options);
  const activity = activities.find((a) => a.id === activityId);
  if (!activity) return null;

  const latest = activity.history.at(-1)!;
  const lastProgress = [...activity.history]
    .reverse()
    .find((h) => h.progress || h.role === "milestone" || h.role === "resolution");
  const lastIntention = activity.futureIntentions.at(-1) || null;
  const whyEntry = activity.history.find((h) => Boolean(h.reasoning));

  const children = activities.filter((a) => a.parentId === activity.id);
  const childIssues = children.flatMap((c) => c.unresolvedIssues);
  const childDecisions = children.flatMap((c) => c.decisions);
  const childResources = children.flatMap((c) => c.resources);

  const notWorking = [...activity.unresolvedIssues, ...childIssues].map((i) => ({
    summary: i.status || i.intent,
    at: i.occurredAt,
    sources: [i.source],
  }));

  const alreadyTried = activity.experiments.map((e) => ({
    summary: e.progressSummary || e.status || e.intent,
    at: e.occurredAt,
    sources: [e.source],
  }));

  const decisions = [...activity.decisions, ...childDecisions].sort((a, b) =>
    a.at.localeCompare(b.at),
  );

  const changesSincePrevious = activity.previousInvolvedAt
    ? activity.stateChanges.filter(
        (c) => c.at >= activity.previousInvolvedAt!,
      )
    : [];

  const facts: ResumeFact[] = [
    {
      label: "Last recorded involvement",
      value: latest.status
        ? `${latest.intent} (${latest.status})`
        : latest.intent,
      sources: [latest.source],
    },
  ];
  if (lastProgress) {
    facts.push({
      label: "Last recorded progress",
      value:
        lastProgress.progressSummary ||
        lastProgress.status ||
        lastProgress.intent,
      sources: [lastProgress.source],
    });
  }
  if (notWorking.length) {
    facts.push({
      label: "Open unresolved issues",
      value: notWorking.map((n) => n.summary).join("; "),
      sources: notWorking.flatMap((n) => n.sources),
    });
  }
  if (lastIntention) {
    facts.push({
      label: "Explicitly stated next step",
      value: lastIntention.futureIntention,
      sources: [lastIntention.source],
    });
  }

  // Strictly separate confirmed facts from AI/heuristic suggestions
  const suggestions: ResumeSuggestion[] = [];
  if (notWorking.length && !lastIntention) {
    suggestions.push({
      origin: "suggestion",
      text: `You could revisit the unresolved issue: "${notWorking.at(-1)!.summary}".`,
      basis: "Derived from an unresolved issue; no explicit next step was recorded.",
      groundedIn: notWorking.at(-1)!.sources,
    });
  }
  if (activity.openQuestions.length) {
    const q = activity.openQuestions.at(-1)!;
    suggestions.push({
      origin: "suggestion",
      text: `Open question still unanswered: "${q.openQuestion}".`,
      basis: "Derived from an explicit question in your notes.",
      groundedIn: [q.source],
    });
  }

  const allSources = dedupeSources([
    ...activity.history.map((h) => h.source),
    ...childIssues.map((i) => i.source),
    ...childDecisions.map((d) => d.source),
  ]);

  return {
    activityId: activity.id,
    name: activity.name,
    kind: activity.kind,
    nature: activity.nature,
    lifecycle: activity.lifecycle,
    lastInvolvedAt: activity.lastInvolvedAt,
    previousInvolvedAt: activity.previousInvolvedAt,
    gapDays: activity.gapDays,
    lastDoing: {
      summary: latest.status
        ? `${latest.intent} (${latest.status})`
        : latest.intent,
      sources: [latest.source],
    },
    why: whyEntry
      ? { summary: whyEntry.reasoning, sources: [whyEntry.source] }
      : null,
    lastAccomplished: lastProgress
      ? {
          summary:
            lastProgress.progressSummary ||
            lastProgress.status ||
            lastProgress.intent,
          at: lastProgress.occurredAt,
          sources: [lastProgress.source],
        }
      : null,
    notWorking,
    alreadyTried,
    decisions,
    plannedNext: lastIntention
      ? {
          status: "specified",
          summary: lastIntention.futureIntention,
          note: "Explicitly recorded in your journal.",
          sources: [lastIntention.source],
        }
      : {
          status: "unspecified",
          summary: null,
          note: "You did not specify a next action for this activity yet.",
          sources: [],
        },
    relevantResources: [...new Set([...activity.resources, ...childResources])],
    changesSincePrevious,
    facts,
    suggestions,
    sources: allSources,
  };
}

export function getActivityDetail(
  world: ProjectedWorld,
  activityId: string,
  options: ActivityOptions = {},
) {
  const activities = buildActivities(world, options);
  const activity = activities.find((a) => a.id === activityId);
  if (!activity) return null;
  const parent = activity.parentId
    ? activities.find((a) => a.id === activity.parentId) || null
    : null;
  const children = activities.filter((a) => a.parentId === activity.id);
  const resumeContext = buildResumeContext(world, activityId, options);
  return {
    activity,
    parent: parent
      ? { id: parent.id, name: parent.name, nature: parent.nature, lifecycle: parent.lifecycle }
      : null,
    children: children.map((c) => ({
      id: c.id,
      name: c.name,
      nature: c.nature,
      lifecycle: c.lifecycle,
      currentState: c.currentState,
      lastInvolvedAt: c.lastInvolvedAt,
      signals: c.signals,
    })),
    resumeContext,
  };
}

function toResumeSnapshot(a: ActivityRecord): ResumeSnapshot {
  const latest = a.history.at(-1)!;
  const lastIntention = a.futureIntentions.at(-1);
  return {
    activityId: a.id,
    name: a.name,
    nature: a.nature,
    lifecycle: a.lifecycle,
    currentState: a.currentState,
    pinned: a.pinned,
    lastInvolvedAt: a.lastInvolvedAt,
    gapDays: a.gapDays,
    lastSummary: latest.status
      ? `${latest.intent} (${latest.status})`
      : latest.intent,
    unresolvedIssueCount: a.unresolvedIssues.length,
    hasExplicitNextStep: Boolean(lastIntention),
    plannedNext: lastIntention?.futureIntention || null,
    sources: [latest.source],
  };
}

/** A. What is currently happening in my life? */
export function getCurrentLifeSnapshot(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): LifeSnapshot {
  const now = options.now || new Date();
  const activities = buildActivities(world, options);
  const active = activities
    .filter(
      (a) =>
        a.lifecycle === "active" &&
        [
          "ongoing_activity",
          "project",
          "long_term_ambition",
          "temporary_responsibility",
          "finite_task",
        ].includes(a.nature),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.lastInvolvedAt.localeCompare(a.lastInvolvedAt),
    );
  const exploring = activities.filter((a) => a.lifecycle === "exploring");
  const recentAreas = world.groups
    .slice(0, 8)
    .map((g) => ({ path: g.path, count: g.items.length, latestAt: g.at }));

  return {
    generatedAt: now.toISOString(),
    activeActivities: active.slice(0, 12).map(toResumeSnapshot),
    exploring: exploring.slice(0, 8).map(toResumeSnapshot),
    pausedCount: activities.filter((a) => a.lifecycle === "paused").length,
    archivedCount: activities.filter((a) => a.lifecycle === "archived").length,
    concludedCount: activities.filter((a) => a.lifecycle === "concluded").length,
    dormantCount: activities.filter((a) => a.lifecycle === "dormant").length,
    pendingClarifications: world.pending.length,
    recentAreas,
  };
}

/** B. What did I recently accomplish, discover, or experience? */
export function getRecentDevelopments(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): RecentDevelopments {
  const now = options.now || new Date();
  const windowDays = options.recentDays ?? 14;
  const since = new Date(now.getTime() - windowDays * MS_PER_DAY).toISOString();
  const activities = buildActivities(world, options);

  const items: RecentDevelopmentItem[] = [];
  let milestones = 0,
    outcomes = 0,
    progressEvents = 0,
    zeroProgressAttempts = 0,
    attentionOnly = 0;

  for (const a of activities) {
    for (const h of a.history) {
      if (h.occurredAt < since && h.writtenAt < since) continue;
      let kind: RecentDevelopmentItem["kind"] = "attention_only";
      if (h.outcome) {
        kind = "outcome";
        outcomes += 1;
      } else if (h.role === "milestone") {
        kind = "milestone";
        milestones += 1;
      } else if (h.progress) {
        kind = h.role === "resolution" ? "discovery" : "progress";
        progressEvents += 1;
      } else if (h.role === "issue") {
        kind = "issue";
        if (h.attention) zeroProgressAttempts += 1;
      } else if (h.role === "decision") {
        kind = "decision";
      } else if (h.role === "experience") {
        kind = "experience";
      } else {
        attentionOnly += 1;
        if (h.attention && !h.progress) zeroProgressAttempts += 1;
      }
      items.push({
        activityId: a.id,
        activityName: a.name,
        nature: a.nature,
        kind,
        summary:
          h.outcomeSummary ||
          h.progressSummary ||
          h.status ||
          h.intent,
        at: h.occurredAt,
        writtenAt: h.writtenAt,
        attention: h.attention,
        attentionCount: h.attentionCount,
        progress: h.progress,
        outcome: h.outcome,
        linkedTo: h.outcomeLinkedTo || null,
        source: h.source,
      });
    }
  }

  items.sort((a, b) => b.at.localeCompare(a.at));
  return {
    windowDays,
    since,
    items: items.slice(0, 50),
    counts: {
      milestones,
      outcomes,
      progressEvents,
      zeroProgressAttempts,
      attentionOnly,
    },
  };
}

/** C. What might I have unintentionally forgotten? (Non-guilt, respects pauses & dismissals) */
export function getForgottenIntentions(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ForgottenIntention[] {
  const forgottenAfterDays = options.forgottenAfterDays ?? 7;
  const dismissed = new Set(world.dismissedSuggestions || []);
  const activities = buildActivities(world, options);
  const results: ForgottenIntention[] = [];

  for (const a of activities) {
    // Never surface paused, archived, or concluded activities
    if (
      a.lifecycle === "paused" ||
      a.lifecycle === "archived" ||
      a.lifecycle === "concluded"
    )
      continue;
    // Pure casual interests/entities are never obligations
    if (a.nature === "interest" || a.nature === "entity" || a.nature === "event")
      continue;
    const gapDays = a.gapDays ?? 0;
    if (gapDays < forgottenAfterDays) continue;

    if (a.futureIntentions.length) {
      const latest = a.futureIntentions.at(-1)!;
      const id = `forget:intention:${a.id}`;
      if (dismissed.has(id)) continue;
      results.push({
        id,
        activityId: a.id,
        name: a.name,
        nature: a.nature,
        reason: "explicit_intention",
        summary: latest.futureIntention,
        lastInvolvedAt: a.lastInvolvedAt,
        gapDays,
        sources: [latest.source],
        dismissable: true,
      });
      continue;
    }

    if (a.unresolvedIssues.length) {
      const latest = a.unresolvedIssues.at(-1)!;
      const id = `forget:issue:${a.id}`;
      if (dismissed.has(id)) continue;
      results.push({
        id,
        activityId: a.id,
        name: a.name,
        nature: a.nature,
        reason: "unresolved_issue",
        summary: latest.status || latest.intent,
        lastInvolvedAt: a.lastInvolvedAt,
        gapDays,
        sources: [latest.source],
        dismissable: true,
      });
      continue;
    }

    if (a.nature === "finite_task" || a.nature === "temporary_responsibility") {
      const latest = a.history.at(-1)!;
      const id = `forget:task:${a.id}`;
      if (dismissed.has(id)) continue;
      results.push({
        id,
        activityId: a.id,
        name: a.name,
        nature: a.nature,
        reason: "unfinished_task",
        summary: latest.status || latest.intent,
        lastInvolvedAt: a.lastInvolvedAt,
        gapDays,
        sources: [latest.source],
        dismissable: true,
      });
    }
  }

  return results.sort((a, b) => b.gapDays - a.gapDays).slice(0, 15);
}

/** D. Where did I leave each ongoing activity? */
export function getResumeSnapshots(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ResumeSnapshot[] {
  const activities = buildActivities(world, options);
  return activities
    .filter(
      (a) =>
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded" &&
        ["ongoing_activity", "project", "long_term_ambition", "research"].includes(
          a.nature,
        ),
    )
    .map(toResumeSnapshot);
}

/** E. How have my interests, knowledge, and projects evolved? */
export function getEvolutionOverview(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): EvolutionOverview {
  const activities = buildActivities(world, options);
  const entries: EvolutionEntry[] = activities.map((a) => ({
    activityId: a.id,
    name: a.name,
    nature: a.nature,
    paths: a.paths,
    firstMentionedAt: a.firstMentionedAt,
    lastInvolvedAt: a.lastInvolvedAt,
    firstState: a.history[0]?.status || "",
    currentState: a.currentState,
    lifecycle: a.lifecycle,
    transitionCount: a.stateChanges.length,
    transitions: a.stateChanges,
    milestoneCount: a.milestones.length,
    outcomeCount: a.outcomes.length,
  }));

  return {
    totalTracked: entries.length,
    withTransitions: entries
      .filter((e) => e.transitionCount > 0)
      .sort((a, b) => b.transitionCount - a.transitionCount),
    emergingInterests: entries.filter(
      (e) =>
        (e.nature === "interest" || e.nature === "research") &&
        e.lifecycle !== "archived",
    ),
    steadyProjects: entries.filter(
      (e) =>
        (e.nature === "project" || e.nature === "ongoing_activity") &&
        e.lifecycle === "active",
    ),
    concluded: entries.filter((e) => e.lifecycle === "concluded"),
  };
}

/** F. What has changed since I last opened August? */
export function getChangesSince(
  world: ProjectedWorld,
  sinceIso: string,
  options: ActivityOptions = {},
): ChangesSinceResult {
  const since =
    Number.isFinite(Date.parse(sinceIso))
      ? new Date(sinceIso).toISOString()
      : new Date(0).toISOString();
  const activities = buildActivities(world, options);
  const updatedActivities: ChangesSinceResult["updatedActivities"] = [];
  let newObservationCount = 0;

  for (const a of activities) {
    const fresh = a.history.filter(
      (h) => h.writtenAt > since || h.occurredAt > since,
    );
    if (!fresh.length) continue;
    newObservationCount += fresh.length;
    updatedActivities.push({
      activityId: a.id,
      name: a.name,
      nature: a.nature,
      newEntries: fresh.length,
      newMilestones: fresh.filter((h) => h.role === "milestone").length,
      newOutcomes: fresh.filter((h) => h.outcome).length,
      newIssues: fresh.filter((h) => h.role === "issue").length,
      stateChanges: a.stateChanges.filter((c) => c.at > since),
      sources: fresh.map((h) => h.source),
    });
  }

  return {
    since,
    newObservationCount,
    updatedActivities,
    newlyResolvedPendingNoteIds: [],
  };
}

/** G. Which previous memories are relevant to my current thoughts? */
export function getRelevantMemories(
  world: ProjectedWorld,
  query: string,
  options: ActivityOptions & { limit?: number; semanticNoteIds?: Set<string> } = {},
): RelevantMemoryMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  const tokens = [
    ...new Set((lower.match(/[\p{L}\d]+/gu) || []).filter((t) => t.length > 1)),
  ];
  const semantic = options.semanticNoteIds || new Set<string>();
  const activities = buildActivities(world, options);

  const scored: RelevantMemoryMatch[] = [];
  for (const a of activities) {
    let score = 0;
    const matchedOn: string[] = [];
    if (lower.includes(a.name.toLowerCase())) {
      score += 25;
      matchedOn.push(`name:${a.name}`);
    }
    const aliases = [
      ...new Set(a.history.flatMap((h) => [h.source.owner, h.source.intent])),
    ];
    for (const r of a.relatedEntities) {
      if (lower.includes(r.toLowerCase())) {
        score += 10;
        matchedOn.push(`related:${r}`);
      }
    }
    if (a.history.some((h) => semantic.has(h.noteId))) {
      score += 15;
      matchedOn.push("semantic");
    }
    const haystack = [
      a.name,
      a.kind,
      a.currentState,
      ...a.paths.flat(),
      ...a.resources,
      ...a.relatedEntities,
      ...a.history.map((h) => h.source.quote),
      ...aliases,
    ]
      .join(" ")
      .toLowerCase();
    for (const token of tokens) {
      if (token.length > 2 && haystack.includes(token)) {
        score += 3;
        if (!matchedOn.includes(`term:${token}`)) matchedOn.push(`term:${token}`);
      }
    }
    if (score <= 0) continue;
    const latest = a.history.at(-1)!;
    scored.push({
      activityId: a.id,
      name: a.name,
      kind: a.kind,
      nature: a.nature,
      lifecycle: a.lifecycle,
      currentState: a.currentState,
      score,
      matchedOn: matchedOn.slice(0, 6),
      lastInvolvedAt: a.lastInvolvedAt,
      excerpt: latest.source.quote.slice(0, 220),
      sources: [latest.source],
    });
  }

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt),
    )
    .slice(0, options.limit ?? 10);
}

/** Source-grounded personal milestones and delayed outcomes. */
export function getPersonalMilestones(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): PersonalMilestone[] {
  const activities = buildActivities(world, options);
  const results: PersonalMilestone[] = [];
  for (const a of activities) {
    for (const h of a.history) {
      if (h.role === "milestone") {
        results.push({
          id: `milestone:${h.observationId}`,
          activityId: a.id,
          activityName: a.name,
          parentActivityId: a.parentId,
          type: "milestone",
          summary: h.progressSummary || h.status || h.intent,
          at: h.occurredAt,
          writtenAt: h.writtenAt,
          linkedTo: null,
          source: h.source,
        });
      } else if (h.outcome) {
        results.push({
          id: `outcome:${h.observationId}`,
          activityId: a.id,
          activityName: a.name,
          parentActivityId: a.parentId,
          type: "outcome",
          summary: h.outcomeSummary || h.status || h.intent,
          at: h.occurredAt,
          writtenAt: h.writtenAt,
          linkedTo: h.outcomeLinkedTo || null,
          source: h.source,
        });
      }
    }
  }
  return results.sort((a, b) => b.at.localeCompare(a.at));
}
