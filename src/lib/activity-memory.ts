import type {
  ActivityEventRole,
  ActivityLifecycleAction,
  ActivityNature,
  FactPriority,
  ObjectiveHint,
  Observation,
  ObservationSemanticContract,
  PartialWorkRecord,
  PlannedTimeBlock,
  SavedDestinationLink,
  SemanticDetails,
  UserRelation,
  WorkspaceSection,
  project,
} from "./universe";
import { isValidRecurringFrequency, normalizeNameToken } from "./universe";
import {
  formatFrequencyLabel,
  isExplicitReminderCancellation,
  isExplicitWishFulfilled,
  parseTimesPerDay,
} from "./recurrence";
import { formatSlotTime } from "./reminders";
import type { ReminderOccurrenceOverride, ReminderSchedule } from "./reminders";
import { resolveActivityAuthority } from "./semantic-contract";
import {
  inferQuickActionFromLabel,
  type ActivityMeta,
  type ActivityQuickAction,
  type ActivityShortcut,
} from "./quick-actions";
import {
  sanitizeVisualIdentity,
  type OutlineIconId,
  type WorkspaceCoverTheme,
  type WorkspaceIconMode,
  type WorkspaceVisualIdentity,
} from "./workspace-identity";

export type ProjectedWorld = ReturnType<typeof project>;

export type ActivityLifecycle =
  | "active"
  | "exploring"
  | "paused"
  | "archived"
  | "concluded"
  | "dormant";

export type ActivityEligibilityTier =
  | "pinned"
  | "ongoing"
  | "responsibility"
  | "finite_task"
  | "universe_only";

export type ActivityEligibility = {
  eligible: boolean;
  tier: ActivityEligibilityTier;
  reason: string;
  overriddenByUser: boolean;
};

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

export type ProgressEventCategory =
  | "background_info"
  | "existing_activity"
  | "attention"
  | "effort"
  | "progress"
  | "milestone"
  | "outcome"
  | "decision"
  | "future_intention";

export type ActivityHistoryEntry = {
  observationId: string;
  noteId: string;
  writtenAt: string;
  occurredAt: string;
  occurredDiffersFromWritten: boolean;
  day: string;
  role: ActivityEventRole;
  eventCategory: ProgressEventCategory;
  semantics?: SemanticDetails | null;
  semanticContract?: ObservationSemanticContract | null;
  isExploratoryIntention?: boolean;
  userRelation: UserRelation;
  intent: string;
  status: string;
  summary: string;
  verificationPending: boolean;
  resolvesVerificationOnly?: boolean;
  quickActionId?: string;
  quickActionLabel?: string;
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
  effortSessions: number;
  zeroProgressSessions: number;
};

export type ProgressPeriodBucket = {
  interactions: number;
  progress: number;
  milestones: number;
  outcomes: number;
  decisions: number;
  effort: number;
};

export type ActivityProgressProfile = {
  visualStyle: "capability_journey" | "funnel_activity" | "learning_log" | "continuous_pulse";
  journeyNodes: Array<{
    id: string;
    label: string;
    state: "confirmed" | "investigating" | "decision";
    at: string;
  }>;
  periods: {
    today: ProgressPeriodBucket;
    week: ProgressPeriodBucket;
    month: ProgressPeriodBucket;
  };
  actionBreakdown: Array<{
    label: string;
    today: number;
    week: number;
    month: number;
    total: number;
  }>;
  practiceDays: string[];
  practiceSessions: number;
  totalPracticeMinutes: number;
  totals: {
    milestones: number;
    progressEvents: number;
    outcomes: number;
    decisions: number;
    effortSessions: number;
    openIssues: number;
  };
};

export type ActivityRecord = {
  id: string;
  name: string;
  description?: string;
  kind: string;
  nature: ActivityNature;
  userRelation: UserRelation;
  eligibility: ActivityEligibility;
  owner: string;
  paths: string[][];
  lifecycle: ActivityLifecycle;
  lifecycleSource: "user" | "inferred";
  inactivityNote: string | null;
  pinned: boolean;
  hiddenFromHome?: boolean;
  excludedFromDiscovery?: boolean;
  icon?: string;
  iconMode?: WorkspaceIconMode;
  outlineIcon?: OutlineIconId;
  coverTheme?: WorkspaceCoverTheme;
  visualIdentity?: WorkspaceVisualIdentity | null;
  color?: string;
  sortOrder?: number;
  shortcuts: ActivityShortcut[];
  quickActions: string[];
  quickActionDefs: ActivityQuickAction[];
  suggestedQuickActions: string[];
  suggestedQuickActionDefs: ActivityQuickAction[];
  todayActionSummary: string | null;
  recurrencePreference: {
    frequency: string;
    interval: number | null;
    flexible: boolean;
    flexibilityNote: string;
    timesPerDay?: number | null;
    updatedAt: string;
  } | null;
  reminderSchedule?: ReminderSchedule | null;
  reminderOccurrences?: ReminderOccurrenceOverride[];
  pinnedToDay?: boolean;
  hiddenFromDay?: boolean;
  wishFulfilled?: boolean;
  priority?: FactPriority | null;
  dueAt?: string | null;
  objectiveHint?: ObjectiveHint | null;
  prereqDecisions?: Array<{
    changeId?: string;
    prereqId: string;
    status: "open" | "confirmed" | "removed" | "reopened";
    label?: string;
    kind?: "decision" | "artifact" | "action";
    value?: string;
    candidates?: string[];
    confirmedAt: string;
  }>;
  plannedBlock?: PlannedTimeBlock | null;
  partialWork?: PartialWorkRecord[];
  savedLinks?: SavedDestinationLink[];
  currentState: string;
  readableSummary: string;
  relevanceScore: number;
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
  workspaceSections: WorkspaceSection[];
  parentId: string | null;
  childIds: string[];
  relatedEntities: string[];
  history: ActivityHistoryEntry[];
  sameDayInteractionCount: Record<string, number>;
  isLegacy: boolean;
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
  userRelation: UserRelation;
  eligibility: ActivityEligibility;
  lifecycle: ActivityLifecycle;
  inactivityNote: string | null;
  currentState: string;
  pinned: boolean;
  hiddenFromHome?: boolean;
  excludedFromDiscovery?: boolean;
  icon?: string;
  iconMode?: WorkspaceIconMode;
  outlineIcon?: OutlineIconId;
  coverTheme?: WorkspaceCoverTheme;
  visualIdentity?: WorkspaceVisualIdentity | null;
  color?: string;
  sortOrder?: number;
  todayActionSummary: string | null;
  lastInvolvedAt: string;
  gapDays: number | null;
  lastSummary: string;
  unresolvedIssueCount: number;
  hasExplicitNextStep: boolean;
  plannedNext: string | null;
  quickActions: string[];
  quickActionDefs: ActivityQuickAction[];
  sources: SourceRef[];
};

export type AttentionKind =
  | "verification_pending"
  | "unresolved_issue"
  | "unanswered_question"
  | "commitment_followup"
  | "return_intention";

export type AttentionStatus = "open" | "deferred" | "dismissed" | "resolved";

export type AttentionItem = {
  id: string;
  activityId: string;
  activityName: string;
  kind: AttentionKind;
  title: string;
  summary: string;
  why: string;
  status: AttentionStatus;
  deferredUntil: string | null;
  at: string;
  gapDays: number | null;
  sources: SourceRef[];
};

export type PersonalDiscovery = {
  id: string;
  activityId: string;
  title: string;
  kind: "older_interest" | "evolution" | "forgotten_milestone" | "connection";
  summary: string;
  why: string;
  at: string;
  sources: SourceRef[];
};

export type ProgressHighlight = {
  id: string;
  activityId: string;
  activityName: string;
  kind: "comparison" | "milestone" | "outcome" | "resolution" | "decision" | "progress";
  headline: string;
  comparison?: {
    earlierLabel: string;
    earlierText: string;
    nowLabel: string;
    nowText: string;
  };
  at: string;
  sources: SourceRef[];
};

export type LifeSnapshot = {
  generatedAt: string;
  /** Backwards-compatible combined active list: pinned + eligible ongoing activities. */
  activeActivities: ResumeSnapshot[];
  pinnedActivities: ResumeSnapshot[];
  ongoingActivities: ResumeSnapshot[];
  responsibilities: ResumeSnapshot[];
  finiteTasks: ResumeSnapshot[];
  exploring: ResumeSnapshot[];
  attentionItems: AttentionItem[];
  discoveries: PersonalDiscovery[];
  progressHighlights: ProgressHighlight[];
  pausedCount: number;
  archivedCount: number;
  concludedCount: number;
  dormantCount: number;
  universeEntityCount: number;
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
  collapsedCount?: number;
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
  timezone?: string;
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

const DAY_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function localDayAt(iso: string, timezone: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso.slice(0, 10);
  if (!timezone || timezone === "UTC" || timezone === "Etc/UTC") {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  try {
    let formatter = DAY_FORMATTERS.get(timezone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
      DAY_FORMATTERS.set(timezone, formatter);
    }
    const parts = formatter.formatToParts(new Date(parsed));
    const part = (type: string) => parts.find((entry) => entry.type === type)?.value || "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return new Date(parsed).toISOString().slice(0, 10);
  }
}

function diffDays(fromIso: string, toDate: Date): number | null {
  const fromMs = Date.parse(fromIso);
  if (!Number.isFinite(fromMs)) return null;
  return Math.max(0, Math.floor((toDate.getTime() - fromMs) / MS_PER_DAY));
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function truncateClean(text: string, max = 160): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  const cut = cleaned.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

function looksLikeRawFragment(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  // Detect raw machine-generated "verb (status)" fragments or tiny 1-2 word verb stubs.
  if (/^[a-z\s]{1,28}\([a-z\s-]{1,24}\)$/i.test(trimmed)) return true;
  if (trimmed.split(/\s+/).length <= 2 && !/[.!?]/.test(trimmed)) return true;
  return false;
}

/**
 * Rewrites robotic third-person AI phrasing ("The writer is developing GestureOS.",
 * "The user is currently in their final year...", "The individual decided to...")
 * into direct, concise contextual text (Part 19).
 */
export function humanizeSummary(raw: string): string {
  let text = raw.replace(/\s+/g, " ").trim();
  if (!text) return "";

  const hadThirdPersonSubject = /^(the\s+(writer|user|author|individual|person))\b/i.test(text);
  if (hadThirdPersonSubject) {
    text = text
      .replace(/^the\s+(writer|user|author|individual|person)\s+is\s+currently\s+/i, "Currently ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+is\s+/i, "")
      .replace(/^the\s+(writer|user|author|individual|person)\s+was\s+/i, "Was ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+has\s+been\s+/i, "Been ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+has\s+/i, "")
      .replace(/^the\s+(writer|user|author|individual|person)\s+wants?\s+to\s+/i, "Planning to ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+needs?\s+to\s+/i, "Needs to ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+plans?\s+to\s+/i, "Planning to ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+decided\s+to\s+/i, "Decided to ")
      .replace(/^the\s+(writer|user|author|individual|person)\s+mentioned\s+(that\s+)?/i, "")
      .replace(/^the\s+(writer|user|author|individual|person)\s+noted\s+(that\s+)?/i, "")
      .replace(/^the\s+(writer|user|author|individual|person)\s+recorded\s+(that\s+)?/i, "")
      .replace(/^the\s+(writer|user|author|individual|person)\s+/i, "");

    text = text
      .replace(/\btheir\b/gi, "your")
      .replace(/\bthemselves\b/gi, "yourself");
  }

  text = text.trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Detects introductory/profile/background statements ("I am developing GestureOS, an intelligent Linux desktop",
 * "I am currently in my final year of B.Tech", "I'm interested in Rust", "Working as a developer intern")
 * that describe ongoing identity/context rather than a milestone or an event that happened today.
 */
export function isBackgroundIntroduction(obs: {
  quote?: string;
  summary?: string;
  intent?: string;
  status?: string;
  outcome?: boolean;
  progress?: boolean;
}): boolean {
  const quote = (obs.quote || "").trim();
  const summary = (obs.summary || "").trim();
  const combined = `${quote} ${summary} ${obs.intent || ""}`.toLowerCase();
  if (!combined.trim()) return false;

  // Concrete completion/session/event evidence overrides background detection
  const hasConcreteEventOrAchievement =
    /\b(finally|fixed|solved|resolved|shipped|launched|installed|submitted|shortlisted|passed|won|graduated|landed|got an? (interview|offer|call)|received|applied to|checked|spent|debugged|tested|tried|decided|switched|watched|played|read|visited|bought|sold|lost|earned|completed|finished|merged|deployed|published|worked on .* today|worked on .* yesterday|today i|yesterday i|this morning|tonight)\b/i.test(
      quote,
    );
  if (hasConcreteEventOrAchievement) return false;

  const looksLikeIntro =
    /\b(i am (currently )?(developing|building|working on|working as|participating in|searching for|looking for|in my final year|a developer|an intern|studying|pursuing)|i'm (currently )?(developing|building|working on|working as|participating in|in my final year|interested in)|my (projects?|interests?|hobbies|goals?) include|is an ongoing project|is an? (intelligent|personal|ai-powered|open-source)|also (into|interested in)|i (do|enjoy|like) (swing trading|trading|investing|coding|reading|gaming)|the (writer|user|individual) is (currently )?(developing|building|participating in|working as|in their final year|interested in))\b/i.test(
      combined,
    );
  return looksLikeIntro;
}

/**
 * Produces a concise, human-readable, strictly source-grounded description.
 * Never outputs raw `intent (status)` machine fragments, robotic "The writer..."
 * phrasing, and never invents facts.
 */
export function buildReadableSummary(entry: {
  summary?: string;
  outcomeSummary?: string;
  progressSummary?: string;
  futureIntention?: string;
  openQuestion?: string;
  reasoning?: string;
  source: SourceRef;
}): string {
  if (entry.summary && !looksLikeRawFragment(entry.summary)) {
    return truncateClean(humanizeSummary(entry.summary), 180);
  }
  if (entry.outcomeSummary && !looksLikeRawFragment(entry.outcomeSummary)) {
    return truncateClean(humanizeSummary(entry.outcomeSummary), 180);
  }
  if (entry.progressSummary && !looksLikeRawFragment(entry.progressSummary)) {
    return truncateClean(humanizeSummary(entry.progressSummary), 180);
  }
  if (entry.reasoning && !looksLikeRawFragment(entry.reasoning)) {
    return truncateClean(humanizeSummary(entry.reasoning), 180);
  }
  if (entry.source.quote?.trim()) {
    return truncateClean(entry.source.quote, 180);
  }
  if (entry.futureIntention?.trim()) {
    return truncateClean(`Planned: ${humanizeSummary(entry.futureIntention)}`, 180);
  }
  if (entry.openQuestion?.trim()) {
    return truncateClean(`Open question: ${humanizeSummary(entry.openQuestion)}`, 180);
  }
  return truncateClean(humanizeSummary(entry.source.intent || entry.source.status || "Recorded update"), 160);
}

function inferVerificationPending(obs: Observation): boolean {
  if (obs.semantics?.kind === "reported_unverified") return true;
  if (obs.semantics?.kind === "resolution" && obs.semantics.performed) return false;
  if (obs.verificationPending) return true;
  const text = `${obs.intent} ${obs.status} ${obs.quote}`.toLowerCase();
  return (
    /\b(testing pending|verification pending|awaiting verification|needs? testing|need to test|manual testing pending|not tested yet|haven'?t tested|verify later|check if it works|agent finished)\b/.test(
      text,
    ) && !/\b(tested successfully|verified|confirmed working|working reliably)\b/.test(text)
  );
}

export function isTentativeIntention(text: string): boolean {
  return /\b(might|maybe|perhaps|possibly|could|thinking of|considering|someday|shayad|soch raha|ho sakta)\b/i.test(
    text,
  );
}

const ordinary = /^(?:i )?(?:(?:booked|called|ordered|took) (?:an? |the )?(?:ride|taxi|cab|uber|lyft|ola)(?: ride)?(?: today)?|(?:used |opened )?(?:codex|antigravity))[.!]?$/i;
const reported = /^(?!.*\bi (?:verified|tested successfully)\b).*\b(?:agent|assistant|codex|antigravity)\b.*\b(?:implemented|done|finished|completed)\b/i;

/**
 * Classifies an observation into the coherent 9-category Part 9 event representation:
 * background_info | existing_activity | attention | effort | progress | milestone | outcome | decision | future_intention
 */
export function classifyEventCategory(
  obs: Observation,
  role: ActivityEventRole,
  sig: { attention: boolean; progress: boolean; outcome: boolean },
): ProgressEventCategory {
  const quote = (obs.quote || "").trim();
  const combined = `${quote} ${obs.summary || ""} ${obs.intent || ""}`.toLowerCase();

  // 1 & 2. Background personal context vs existing ongoing activity introduction
  if (isBackgroundIntroduction(obs)) {
    const isPersonalContext =
      /\b(final year|b\.?tech|college|university|degree|student|graduating|developer intern|working as|based in|live in|my age|my background)\b/i.test(
        combined,
      );
    return isPersonalContext ? "background_info" : "existing_activity";
  }

  if (ordinary.test(quote)) return "attention";
  if (reported.test(quote) || obs.semantics?.kind === "reported_unverified") return "effort";
  if (obs.semantics?.kind === "skipped") return "attention";
  if (obs.semantics?.kind === "aspiration" || obs.semantics?.kind === "tentative_intention") {
    return "future_intention";
  }
  if (
    (obs.semantics?.kind === "decision" || obs.semantics?.kind === "commitment") &&
    !obs.semantics.performed
  ) {
    return "decision";
  }
  if (obs.semantics?.kind === "practice_session" && obs.semantics.performed) {
    return "progress";
  }

  // 7. Outcome
  if (sig.outcome || role === "outcome") return "outcome";

  // 6. Milestone
  if (role === "milestone") return "milestone";

  // 5. Progress (confirmed improvement / resolution)
  if (sig.progress || role === "resolution") return "progress";

  // 8. Decision
  if (role === "decision" || Boolean(obs.reasoning?.trim())) return "decision";

  // 4. Effort (sustained attempt / debugging / unresolved work without claiming progress)
  const hasEffortSignal =
    role === "issue" ||
    role === "experiment" ||
    /\b(spent \d+|spent (the )?(whole )?(day|hours?|morning|afternoon|evening)|trying to|tried to|debugging|couldn'?t fix|still failing|struggling)\b/i.test(
      quote,
    );
  if (hasEffortSignal && !sig.progress && !sig.outcome) return "effort";

  // 9. Future intention (exploratory or explicit)
  if (role === "intention" || Boolean(obs.futureIntention?.trim())) return "future_intention";

  // 3. Attention (default involvement / check / observation)
  return "attention";
}

function inferRole(obs: Observation): ActivityEventRole {
  const bgIntro = isBackgroundIntroduction(obs);
  if (obs.role) {
    // Introducing an existing project, role, or interest is NEVER a milestone or outcome.
    if (bgIntro && (obs.role === "milestone" || obs.role === "outcome" || obs.role === "experience")) {
      return "mention";
    }
    return obs.role;
  }
  if (bgIntro) return "mention";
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
  if (/\b(fixed|solved|resolved|clicked|finally understood|samajh aa gaya|tested successfully)\b/.test(text))
    return "resolution";
  if (/\b(tried|experiment|tested|testing|attempt|debug|debugging)\b/.test(text))
    return "experiment";
  if (/\b(installed|submitted|completed|shortlisted|milestone)\b/.test(text) || /\b(built|implemented)\b/.test(text))
    return "milestone";
  if (/\b(plan to|going to|will |want to next|need to|gonna|karna hai)\b/.test(text))
    return "intention";
  if (obs.openQuestion || /\?/.test(obs.quote)) return "question";
  if (/\b(watched|played|listened|read|spotted|visited|missed)\b/.test(text))
    return "experience";
  return "mention";
}

/**
 * Context-aware relationship inference between the writer and an extracted entity.
 * Uses linguistic & structural context rather than hardcoded noun blacklists.
 */
export function inferUserRelation(
  obs: Observation,
  hasParent: boolean,
  hasChildren: boolean,
): UserRelation {
  if (obs.userRelation) return obs.userRelation;
  if (normalizeNameToken(obs.owner) !== "self") return "other_person";

  const quote = (obs.quote || "").toLowerCase();
  const intent = (obs.intent || "").toLowerCase();
  const combined = `${intent} ${obs.status || ""} ${quote}`;
  const nameEsc = escapeRegExp((obs.alias || obs.name || "").toLowerCase().trim());

  // 1. Reference/comparison ("developing a ChatGPT alternative", "like X", "about X")
  if (
    nameEsc &&
    new RegExp(
      `\\b(${nameEsc}\\s+(alternative|clone|competitor|style)|like\\s+${nameEsc}|similar to\\s+${nameEsc}|video about\\s+${nameEsc}|article about\\s+${nameEsc})\\b`,
      "i",
    ).test(quote)
  ) {
    return "referencing";
  }

  // 2. Active tool usage ("used X to", "with X", "asked X to", "via X", "using X")
  if (
    nameEsc &&
    new RegExp(
      `\\b(used|using|with|via|through|asked|tell|prompted)\\s+(the\\s+)?${nameEsc}\\b`,
      "i",
    ).test(quote) &&
    !new RegExp(
      `\\b(building|developing|creating|making|maintaining|shipping|launching|debugging|fixing|implemented|built)\\s+(the\\s+|a\\s+|my\\s+)?${nameEsc}\\b`,
      "i",
    ).test(quote)
  ) {
    return "using_tool";
  }
  if (/\b(recommending|suggested|helped me|asked to try)\b/.test(combined)) {
    return "using_tool";
  }

  // 3. Artifact/sub-component created inside a parent activity or referenced as an unnamed generic artifact
  if (hasParent) {
    if (/\b(created|wrote|added|made|generated|file|script|dataset|command|module|plugin)\b/.test(combined)) {
      return "creating_artifact";
    }
  }
  if (
    nameEsc &&
    new RegExp(`\\b(a|an|one|some|that|the)\\s+${nameEsc}\\s+(for|to|in)\\b`, "i").test(quote) &&
    !/\b(publish|launch|ship|own|startup|business|my own|project called)\b/i.test(quote)
  ) {
    return "creating_artifact";
  }

  // 4. Direct experience (watching, playing, listening, visiting)
  if (/\b(watched|played|listened|spotted|visited|missed|read the|finished reading)\b/.test(combined)) {
    return "experiencing";
  }

  // 5. Explicit pursuit / ownership / development / active work
  if (
    hasChildren ||
    /\b(building|built|developing|developed|working on|debugging|implementing|implemented|shipping|shipped|launching|launched|publishing|competing|applying|preparing|want changes|fix|need to finish|started building|started working|intend to publish|portfolio|investing|trading)\b/.test(
      combined,
    ) ||
    Boolean(obs.futureIntention)
  ) {
    return /\b(portfolio|investing|trading|habit|routine|diet|watchlist|monitoring)\b/.test(combined)
      ? "maintaining"
      : "pursuing";
  }

  // 6. Research / learning / curiosity
  if (/\b(learning|research|studying|exploring|want to learn|curious|interested|discovered|found .* interesting|thinking of trying)\b/.test(combined)) {
    return "exploring";
  }

  return "observing";
}

function hasIndefiniteGenericReference(item: { name: string; history: Observation[] }): boolean {
  const name = item.name.trim();
  if (!name) return true;
  // Only check single-mention lowercase/unbranded artifacts introduced with an indefinite article ("a python file", "a webapp")
  if (item.history.length > 1) return false;
  const obs = item.history[0];
  const quote = obs.quote || "";
  const escaped = escapeRegExp(obs.alias || name);
  const introducedIndefinitely = new RegExp(`\\b(a|an|some|one)\\s+${escaped}\\b`, "i").test(quote);
  const hasExplicitStandaloneIntent =
    obs.isStandaloneActivity === true ||
    /\b(publish|launch|ship|called|named|my own|building a .* to publish|developing a .* that i intend)\b/i.test(
      quote,
    );
  return introducedIndefinitely && !hasExplicitStandaloneIntent;
}

function inferNature(
  item: { name: string; kind: string; history: Observation[] },
  childrenCount: number,
  dominantRelation: UserRelation,
): ActivityNature {
  const explicit = item.history
    .slice()
    .reverse()
    .find((h) => h.nature)?.nature;
  if (explicit) return explicit;
  if (childrenCount > 0) return "project";
  if (dominantRelation === "using_tool" || dominantRelation === "referencing") {
    return "entity";
  }
  if (dominantRelation === "creating_artifact") {
    return "observation";
  }
  const kind = item.kind.toLowerCase();
  const pathText = item.history
    .flatMap((h) => h.paths.flat())
    .join(" ")
    .toLowerCase();
  if (/\b(person|place|friend|family|city|country|device|hardware|book|movie|film|song|game|company)\b/.test(kind))
    return "entity";
  if (/\b(tool|plugin|file|script|library|dataset|api)\b/.test(kind) && dominantRelation !== "pursuing")
    return "entity";
  if (/\b(task|todo|errand|chore)\b/.test(kind)) return "finite_task";
  if (/\b(decision|choice)\b/.test(kind)) return "decision";
  if (/\b(issue|bug|error|observation)\b/.test(kind)) return "observation";
  if (/\b(event|appointment|trip|interview)\b/.test(kind)) return "event";
  if (/\b(research|topic|concept|study|learning)\b/.test(kind) || /\b(learning|research|education)\b/.test(pathText))
    return "research";
  if (/\b(ambition|goal|dream|career)\b/.test(kind)) return "long_term_ambition";
  if (/\b(interest|hobby|craft|music|entertainment)\b/.test(kind)) return "interest";
  if (
    (/\b(project|app|software|website|os|system|product|competition)\b/.test(kind) ||
      /\bprojects?\b/.test(pathText)) &&
    (dominantRelation === "pursuing" || dominantRelation === "maintaining")
  ) {
    return "project";
  }
  if (item.history.length >= 2 && (dominantRelation === "pursuing" || dominantRelation === "maintaining")) {
    return "ongoing_activity";
  }
  return "observation";
}

function isPureBackgroundBio(item: {
  name: string;
  kind: string;
  history: Observation[];
}): boolean {
  if (!item.history.length) return false;
  const nameAndKind = `${item.name} ${item.kind}`.toLowerCase();
  const isBioLabel =
    /\b(b\.?tech|final year|degree|college|university|student|undergrad|graduation|semester|cgpa|gpa)\b/.test(
      nameAndKind,
    );
  const everyEntryIsBackground = item.history.every(
    (h) =>
      !h.quickActionLabel &&
      !h.progress &&
      !h.outcome &&
      (isBackgroundIntroduction(h) ||
        /\b(currently in (my|your|their) final year|final year of b\.?tech|b\.?tech student|studying in)\b/i.test(
          `${h.quote || ""} ${h.summary || ""}`,
        )),
  );
  return isBioLabel && everyEntryIsBackground;
}

function computeActivityEligibility(params: {
  item: { name: string; kind: string; history: Observation[] };
  nature: ActivityNature;
  userRelation: UserRelation;
  owner: string;
  parentId: string | null;
  childCount: number;
  pinned: boolean;
  lifecycle: ActivityLifecycle;
  eligibilityOverride?: "promote" | "demote";
  hasProgressOrDecision: boolean;
  hasExplicitIntention: boolean;
  hasUnresolvedIssue: boolean;
}): ActivityEligibility {
  const {
    item,
    nature,
    userRelation,
    owner,
    parentId,
    childCount,
    pinned,
    lifecycle,
    eligibilityOverride,
    hasProgressOrDecision,
    hasExplicitIntention,
    hasUnresolvedIssue,
  } = params;

  // 1. Explicit user controls ALWAYS take precedence.
  if (eligibilityOverride === "demote") {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Kept in Universe by your choice.",
      overriddenByUser: true,
    };
  }
  if (pinned) {
    return {
      eligible: true,
      tier: "pinned",
      reason: "Pinned to Home.",
      overriddenByUser: true,
    };
  }
  if (eligibilityOverride === "promote") {
    return {
      eligible: true,
      tier: nature === "finite_task" ? "finite_task" : "ongoing",
      reason: "Promoted to Home by your choice.",
      overriddenByUser: true,
    };
  }

  // 2. Non-self ownership stays in Universe, never promoted as user's own ongoing activity.
  if (normalizeNameToken(owner) !== "self") {
    return {
      eligible: false,
      tier: "universe_only",
      reason: `Belongs to ${owner}; preserved in Universe.`,
      overriddenByUser: false,
    };
  }

  // 3. Child components live inside their parent activity rather than cluttering top-level Home.
  if (parentId) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Part of a parent activity.",
      overriddenByUser: false,
    };
  }

  // 4. Archived/concluded items stay out of active Home selection.
  if (lifecycle === "archived" || lifecycle === "concluded") {
    return {
      eligible: false,
      tier: "universe_only",
      reason: `Activity is ${lifecycle}.`,
      overriddenByUser: false,
    };
  }

  // 4a-2. Enforce authoritative v3 Memory-Only / Temporary-Circumstance / Revoked invariant!
  const v3Authority = resolveActivityAuthority({
    id: "",
    name: item.name,
    kind: item.kind,
    nature,
    userRelation,
    owner,
    lifecycle,
    pinned,
    paths: item.history[0]?.paths || [],
    objectiveHint: [...item.history].reverse().find((h) => Boolean(h.objectiveHint))?.objectiveHint || null,
    history: item.history.map((h) => ({
      observationId: h.id,
      noteId: h.note,
      occurredAt: h.occurredAt || h.at,
      role: h.role || "mention",
      intent: h.intent,
      status: h.status,
      summary: h.summary,
      quickActionId: h.quickActionId,
      quickActionLabel: h.quickActionLabel,
      progress: h.progress,
      outcome: h.outcome,
      verificationPending: h.verificationPending,
      semantics: h.semantics || null,
      semanticContract: h.semanticContract || null,
      source: { quote: h.quote, owner: h.owner },
    })),
  });
  if (v3Authority.isMemoryOnly && childCount === 0 && !pinned && eligibilityOverride !== "promote") {
    return {
      eligible: false,
      tier: "universe_only",
      reason: v3Authority.isRevokedOrCancelled
        ? "Intention revoked or cancelled; preserved in memory."
        : v3Authority.continuity === "temporary_circumstance"
          ? "Temporary personal circumstance; preserved in memory."
          : "Memory-only entry; preserved without workspace or check-ins.",
      overriddenByUser: false,
    };
  }

  // 4b. Pure education/background bio statements ("B.Tech final year") stay in Universe
  // unless the user actively tracks work, intentions, issues, decisions, or pins/promotes them.
  if (
    isPureBackgroundBio(item) &&
    childCount === 0 &&
    !hasProgressOrDecision &&
    !hasExplicitIntention &&
    !hasUnresolvedIssue
  ) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Background profile context; preserved in Universe.",
      overriddenByUser: false,
    };
  }

  // 4b-2. Finite tasks and one-off events stay cleanly in their own tiers BEFORE checking
  // commitment/recurrence signals, so a deadline-bound finite task (e.g. a form, renewal, fee)
  // is NEVER promoted to an ongoing habit workspace unless manually pinned/promoted or given children.
  if (nature === "finite_task" && childCount === 0) {
    return {
      eligible: true,
      tier: "finite_task",
      reason: "Finite responsibility tracked separately from ongoing workspaces.",
      overriddenByUser: false,
    };
  }

  // 4c. Explicit ongoing commitments with a valid repeated cadence, or repeated performed sessions,
  // automatically establish an ongoing activity even if the model set isStandaloneActivity=false
  // or nature="decision" / userRelation="exploring".
  const hasValidRecurrence = item.history.some(
    (h) =>
      h.owner === "self" &&
      Boolean(h.semantics?.recurrence) &&
      isValidRecurringFrequency(h.semantics?.recurrence?.frequency),
  );
  const hasExplicitOngoingCommitment = item.history.some(
    (h) =>
      h.owner === "self" &&
      nature !== "event" &&
      nature !== "entity" &&
      h.objectiveHint !== "finite_responsibility" &&
      h.objectiveHint !== "experience_or_purchase" &&
      (hasValidRecurrence ||
        (h.semantics?.kind === "commitment" &&
          (nature === "ongoing_activity" ||
            nature === "project" ||
            nature === "long_term_ambition" ||
            h.objectiveHint === "recurring_practice" ||
            h.objectiveHint === "health_routine" ||
            h.objectiveHint === "setup_onboarding"))),
  );
  const performedSessionCount = item.history.filter(
    (h) =>
      h.semantics?.performed &&
      (h.semantics.kind === "practice_session" || h.semantics.kind === "action_performed") &&
      h.owner === "self",
  ).length;
  const onlyAspirationOrTentative =
    item.history.length > 0 &&
    item.history.every(
      (h) =>
        h.semantics?.kind === "aspiration" || h.semantics?.kind === "tentative_intention",
    );

  if (onlyAspirationOrTentative && childCount === 0 && !hasUnresolvedIssue) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Aspiration or tentative wish; preserved in Universe without forcing a workspace.",
      overriddenByUser: false,
    };
  }

  if (hasValidRecurrence || hasExplicitOngoingCommitment || performedSessionCount >= 2) {
    return {
      eligible: true,
      tier: "ongoing",
      reason: hasValidRecurrence || hasExplicitOngoingCommitment
        ? "Ongoing personal commitment established in your notes."
        : "Repeated recorded sessions established ongoing continuity.",
      overriddenByUser: false,
    };
  }

  // 5. Explicit model assessment (when reasoningVersion >= 2) if false AND no strong user pursuit signals.
  const latestStandalone = item.history
    .slice()
    .reverse()
    .find((h) => typeof h.isStandaloneActivity === "boolean")?.isStandaloneActivity;
  if (
    latestStandalone === false &&
    childCount === 0 &&
    !hasExplicitIntention &&
    !hasUnresolvedIssue
  ) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Contextually an entity, tool, or sub-artifact rather than a standalone activity.",
      overriddenByUser: false,
    };
  }

  // 6. Tools being used, reference products, artifacts, passive experiences, and isolated observations stay in Universe.
  if (
    ["using_tool", "referencing", "creating_artifact", "experiencing", "observing"].includes(
      userRelation,
    ) &&
    childCount === 0 &&
    !hasProgressOrDecision
  ) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: `Recorded as ${userRelation.replace(/_/g, " ")}; preserved in Universe.`,
      overriddenByUser: false,
    };
  }

  // 7. Generic single-mention indefinite artifacts ("a python file", "a webapp") stay in Universe unless pursued independently.
  if (
    hasIndefiniteGenericReference(item) &&
    childCount === 0 &&
    !hasProgressOrDecision
  ) {
    return {
      eligible: false,
      tier: "universe_only",
      reason: "Generic artifact mention without independent project commitment.",
      overriddenByUser: false,
    };
  }

  // 8. Separate ordinary finite tasks and temporary responsibilities cleanly.
  if (nature === "finite_task") {
    return {
      eligible: true,
      tier: "finite_task",
      reason: "Finite task tracked separately from ongoing activities.",
      overriddenByUser: false,
    };
  }
  if (nature === "temporary_responsibility") {
    return {
      eligible: true,
      tier: "responsibility",
      reason: "Active responsibility requiring follow-through.",
      overriddenByUser: false,
    };
  }

  // 9. Ongoing activities, projects, and ambitions with pursuit/ownership evidence qualify immediately (even on first mention!).
  if (
    ["project", "ongoing_activity", "long_term_ambition"].includes(nature) &&
    (userRelation === "pursuing" ||
      userRelation === "maintaining" ||
      childCount > 0 ||
      hasProgressOrDecision ||
      hasExplicitIntention ||
      hasUnresolvedIssue ||
      latestStandalone === true)
  ) {
    return {
      eligible: true,
      tier: "ongoing",
      reason: "Actively pursued ongoing activity.",
      overriddenByUser: false,
    };
  }

  // Everything else (interests, casual research, entities, events, observations, decisions) lives cleanly in Universe.
  return {
    eligible: false,
    tier: "universe_only",
    reason: `Preserved in Universe as ${nature.replace(/_/g, " ")}.`,
    overriddenByUser: false,
  };
}

function inferSignals(obs: Observation, role: ActivityEventRole) {
  const bgIntro = isBackgroundIntroduction(obs);
  const text = `${obs.intent} ${obs.status} ${obs.quote}`.toLowerCase();
  const semKind = obs.semantics?.kind;
  const negativeOrNonProgressContract =
    obs.semanticContract?.valence === "negative" ||
    obs.semanticContract?.continuity === "temporary_circumstance" ||
    obs.semanticContract?.negated === true ||
    obs.semanticContract?.cancelled === true ||
    obs.semanticContract?.revoked === true;
  const nonProgressSemantic =
    negativeOrNonProgressContract ||
    semKind === "reported_unverified" ||
    semKind === "skipped" ||
    semKind === "not_performed" ||
    semKind === "deferred_today" ||
    semKind === "aspiration" ||
    semKind === "tentative_intention" ||
    ((semKind === "decision" || semKind === "commitment") && !obs.semantics?.performed);
  const attention = bgIntro
    ? false
    : obs.attention !== undefined
      ? obs.attention
      : role !== "outcome" || /\b(worked|spent|checked|watched|played|read|tried|debugged|studied)\b/.test(text);
  const progress =
    bgIntro ||
    ordinary.test((obs.quote || "").trim()) ||
    reported.test((obs.quote || "").trim()) ||
    nonProgressSemantic
      ? false
      : obs.semantics?.kind === "practice_session" && obs.semantics.performed
        ? true
        : obs.progress !== undefined
          ? obs.progress
          : ["milestone", "resolution"].includes(role) ||
            (role === "experiment" && /\b(worked|improved|learned|understood|clicked)\b/.test(text));
  const outcome =
    bgIntro ||
    ordinary.test((obs.quote || "").trim()) ||
    reported.test((obs.quote || "").trim()) ||
    (nonProgressSemantic && obs.semanticContract?.valence !== "negative")
      ? false
      : obs.outcome !== undefined
        ? obs.outcome
        : role === "outcome";
  return {
    attention,
    attentionCount: obs.attentionCount ?? null,
    progress,
    progressSummary:
      obs.progressSummary || (progress && !looksLikeRawFragment(obs.status) ? obs.status : ""),
    outcome,
    outcomeSummary:
      obs.outcomeSummary || (outcome && !looksLikeRawFragment(obs.status) ? obs.status : ""),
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
): { lifecycle: ActivityLifecycle; source: "user" | "inferred"; inactivityNote: string | null } {
  if (lifecycleOverride === "pause")
    return { lifecycle: "paused", source: "user", inactivityNote: "Paused intentionally by you." };
  if (lifecycleOverride === "archive")
    return { lifecycle: "archived", source: "user", inactivityNote: null };
  if (lifecycleOverride === "conclude")
    return { lifecycle: "concluded", source: "user", inactivityNote: null };
  if (lifecycleOverride === "resume")
    return { lifecycle: "active", source: "user", inactivityNote: null };

  const latestLifecycleEvent = history
    .slice()
    .reverse()
    .find((h) => ["pause", "resume", "archive", "conclude"].includes(h.role));
  if (latestLifecycleEvent?.role === "pause")
    return { lifecycle: "paused", source: "inferred", inactivityNote: "Paused in your notes." };
  if (latestLifecycleEvent?.role === "archive")
    return { lifecycle: "archived", source: "inferred", inactivityNote: null };
  if (
    latestLifecycleEvent?.role === "conclude" &&
    (nature === "finite_task" || nature === "event" || nature === "decision")
  )
    return { lifecycle: "concluded", source: "inferred", inactivityNote: null };

  if (gapDays !== null && gapDays >= dormantAfterDays) {
    return {
      lifecycle: "dormant",
      source: "inferred",
      inactivityNote: `No entries recorded in ${gapDays} days — status is uncertain, not abandoned.`,
    };
  }
  if (nature === "interest" || nature === "research") {
    return { lifecycle: "exploring", source: "inferred", inactivityNote: null };
  }
  return { lifecycle: "active", source: "inferred", inactivityNote: null };
}

function defaultStarterQuickActions(
  nature: ActivityNature,
  userRelation: UserRelation,
  context: string,
): string[] {
  if (/\b(job search|job hunt|career|employment|recruit(?:ment|ing)?|job seeking|job application)\b/i.test(context)) {
    return [
      "Found opportunity",
      "Applied",
      "Received response",
      "Interview scheduled",
      "Received offer",
      "Rejected",
    ];
  }
  if (/\b(portfolio|invest(?:ment|ing)?|trading|stock market|commodit(?:y|ies)|brokerage)\b/i.test(context)) {
    return ["Checked portfolio", "No trade", "Record observation"];
  }
  if (/\b(competition|contest|hackathon|tournament|problem statement|submission)\b/i.test(context)) {
    return ["Research continued", "Decision made", "Submitted"];
  }
  if (/\b(fitness|workout|running|gym|exercise|training session)\b/i.test(context)) {
    return ["Completed session", "Rest", "Record result"];
  }
  if (/\b(movie|movies|film|films|gaming|video game|watchlist)\b/i.test(context)) {
    return ["Watched", "Playing", "Want to try"];
  }
  if (/\b(learning|learn|study|language|lesson|revision|exam|practice|practise|course)\b/i.test(context)) {
    return ["Practiced", "New topic", "Revision"];
  }
  if (userRelation === "maintaining") {
    return ["Checked", "No change", "Observation recorded"];
  }
  if (nature === "project") {
    return ["Worked on it", "Issue", "Decision made"];
  }
  if (nature === "research" || nature === "interest") {
    return ["Explored", "Key insight", "Saved resource"];
  }
  return ["Worked on it", "Decision made", "Update recorded"];
}

function dedupeSources(sources: SourceRef[]): SourceRef[] {
  const seen = new Map<string, SourceRef>();
  for (const s of sources) {
    if (!seen.has(s.observationId)) seen.set(s.observationId, s);
  }
  return [...seen.values()];
}

/**
 * Computes meaningful relevance for Home ranking.
 * Prioritizes unresolved issues, verification pending, explicit intentions, decisions,
 * real progress/outcomes, and recency — NOT raw mention count!
 */
function computeRelevanceScore(a: {
  pinned: boolean;
  unresolvedIssues: ActivityHistoryEntry[];
  futureIntentions: ActivityHistoryEntry[];
  openQuestions: ActivityHistoryEntry[];
  milestones: ActivityHistoryEntry[];
  outcomes: ActivityHistoryEntry[];
  decisions: ActivityDecision[];
  signals: ActivitySignals;
  gapDays: number | null;
  history: ActivityHistoryEntry[];
}): number {
  let score = 0;
  if (a.pinned) score += 100;
  if (a.history.some((h) => h.verificationPending)) score += 35;
  if (a.unresolvedIssues.length > 0) score += 30;
  if (a.futureIntentions.length > 0) score += 25;
  if (a.openQuestions.length > 0) score += 18;
  if (a.decisions.length > 0) score += 15;
  if (a.milestones.length > 0 || a.outcomes.length > 0) score += 15;
  if (a.signals.progressEvents > 0) score += 12;

  // Mild recency boost (capped so 1-day-old portfolio check never beats an active project with open issues/intentions)
  const gap = a.gapDays ?? 30;
  if (gap <= 2) score += 10;
  else if (gap <= 7) score += 6;
  else if (gap <= 14) score += 3;

  // Pure attention-only repetition penalty so 50 portfolio checks never dominate Home
  if (
    a.signals.attentionEvents >= 5 &&
    a.signals.progressEvents === 0 &&
    a.signals.outcomeEvents === 0 &&
    a.unresolvedIssues.length === 0 &&
    a.futureIntentions.length === 0
  ) {
    score -= 12;
  }

  return score;
}

const ACTIVITIES_CACHE = new WeakMap<ProjectedWorld, Map<string, ActivityRecord[]>>();

export function buildActivities(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ActivityRecord[] {
  const now = options.now || new Date();
  const timezone = options.timezone || "UTC";
  const dormantAfterDays = options.dormantAfterDays ?? 45;
  const cacheKey = `${Math.floor(now.getTime() / 1000)}|${timezone}|${dormantAfterDays}`;
  const byOptions = ACTIVITIES_CACHE.get(world);
  const cached = byOptions?.get(cacheKey);
  if (cached) return cached;

  const nameToId = new Map<string, string>();
  const idSet = new Set(world.items.map((i) => i.id));
  for (const item of world.items) {
    nameToId.set(normalizeNameToken(item.name), item.id);
    for (const h of item.history) {
      if (h.alias) nameToId.set(normalizeNameToken(h.alias), item.id);
    }
  }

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

  const pathsByItem = new Map<string, string[][]>();
  for (const g of world.groups) {
    for (const itemId of g.items) {
      if (!pathsByItem.has(itemId)) pathsByItem.set(itemId, []);
      pathsByItem.get(itemId)!.push(g.path);
    }
  }

  const result = world.items
    .map((item): ActivityRecord => {
      const childIds = childrenMap.get(item.id) || [];
      const parentId = parentMap.get(item.id) || null;
      const relations = item.history.map((obs) =>
        inferUserRelation(obs, Boolean(parentId), childIds.length > 0),
      );
      // Prefer pursuing/maintaining if any observation proves active pursuit; otherwise latest relation
      const dominantRelation: UserRelation =
        relations.find((r) => r === "pursuing") ||
        relations.find((r) => r === "maintaining") ||
        relations.at(-1) ||
        "observing";

      const nature = inferNature(item, childIds.length, dominantRelation);
      const historyEntries: ActivityHistoryEntry[] = item.history
        .map((obs, idx) => {
          const source = toSourceRef(obs);
          const role = inferRole(obs);
          const sig = inferSignals(obs, role);
          const eventCategory = classifyEventCategory(obs, role, sig);
          const exploratory =
            eventCategory === "future_intention" &&
            isTentativeIntention(`${obs.futureIntention || ""} ${obs.quote || ""}`);
          const verificationPending = inferVerificationPending(obs);
          const summary = buildReadableSummary({
            summary: obs.summary,
            outcomeSummary: sig.outcomeSummary,
            progressSummary: sig.progressSummary,
            futureIntention: obs.futureIntention,
            openQuestion: obs.openQuestion,
            reasoning: obs.reasoning,
            source,
          });
          return {
            observationId: obs.id,
            noteId: obs.note,
            writtenAt: source.writtenAt,
            occurredAt: source.occurredAt,
            occurredDiffersFromWritten:
              toDay(source.occurredAt) !== toDay(source.writtenAt),
            day: toDay(source.occurredAt),
            role,
            eventCategory,
            ...(obs.semantics ? { semantics: obs.semantics } : {}),
            ...(obs.semanticContract ? { semanticContract: obs.semanticContract } : {}),
            ...(exploratory ? { isExploratoryIntention: true } : {}),
            userRelation: relations[idx],
            intent: obs.intent,
            status: obs.status,
            summary,
            verificationPending,
            ...(obs.resolvesVerificationOnly ? { resolvesVerificationOnly: true } : {}),
            ...(obs.quickActionId ? { quickActionId: obs.quickActionId } : {}),
            ...(obs.quickActionLabel ? { quickActionLabel: obs.quickActionLabel } : {}),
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

      const signals: ActivitySignals = {
        attentionEvents: 0,
        reportedAttentionCount: 0,
        progressEvents: 0,
        outcomeEvents: 0,
        effortSessions: 0,
        zeroProgressSessions: 0,
      };
      const sameDayInteractionCount: Record<string, number> = {};
      for (const entry of historyEntries) {
        sameDayInteractionCount[entry.day] =
          (sameDayInteractionCount[entry.day] || 0) + 1;
        if (entry.eventCategory === "effort") {
          signals.effortSessions += 1;
        }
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

      // Verification-only confirmations ("Tested successfully") resolve pending verification
      // without silently clearing unrelated open issues (Part 7 Example 1).
      const lastIssueResolutionAt =
        historyEntries
          .filter((h) => h.role === "resolution" && !h.resolvesVerificationOnly)
          .at(-1)?.occurredAt || "";
      const unresolvedIssues = historyEntries.filter(
        (h) => h.role === "issue" && (!lastIssueResolutionAt || h.occurredAt > lastIssueResolutionAt),
      );

      const milestones = historyEntries.filter((h) => h.role === "milestone");
      const experiments = historyEntries.filter((h) => h.role === "experiment");
      const outcomes = historyEntries.filter((h) => h.outcome);
      const decisions: ActivityDecision[] = historyEntries
        .filter((h) => h.role === "decision" || Boolean(h.reasoning))
        .map((h) => ({
          summary: h.summary,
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
      const { lifecycle, source: lifecycleSource, inactivityNote } = resolveLifecycle(
        historyEntries,
        nature,
        lifecycleOverride,
        gapDays,
        dormantAfterDays,
      );

      const pinned = Boolean("pinned" in item && item.pinned);
      const eligibilityOverride =
        "eligibilityOverride" in item &&
        (item.eligibilityOverride === "promote" || item.eligibilityOverride === "demote")
          ? item.eligibilityOverride
          : undefined;
      const owner = item.history[0]?.owner || "self";

      const eligibility = computeActivityEligibility({
        item,
        nature,
        userRelation: dominantRelation,
        owner,
        parentId,
        childCount: childIds.length,
        pinned,
        lifecycle,
        eligibilityOverride,
        hasProgressOrDecision:
          signals.progressEvents > 0 || signals.outcomeEvents > 0 || decisions.length > 0,
        hasExplicitIntention: futureIntentions.length > 0,
        hasUnresolvedIssue: unresolvedIssues.length > 0,
      });

      const latest = historyEntries.at(-1)!;
      const readableSummary = latest.summary;
      const customQuickActions =
        "quickActions" in item && Array.isArray(item.quickActions)
          ? (item.quickActions as string[])
          : [];
      const customQuickActionDefs: ActivityQuickAction[] =
        "quickActionDefs" in item && Array.isArray(item.quickActionDefs)
          ? (item.quickActionDefs as ActivityQuickAction[])
          : customQuickActions.map(inferQuickActionFromLabel);
      const actionContext = [
        item.name,
        item.kind,
        ...(pathsByItem.get(item.id) || []).flat(),
        ...item.history.slice(-5).flatMap((h) => [h.intent, h.summary, h.quote]),
      ].join(" ");
      const suggestedQuickActions = defaultStarterQuickActions(
        nature,
        dominantRelation,
        actionContext,
      );
      const suggestedQuickActionDefs = suggestedQuickActions.map(inferQuickActionFromLabel);
      const itemMeta: ActivityMeta =
        "meta" in item && item.meta && typeof item.meta === "object"
          ? (item.meta as ActivityMeta)
          : {};
      const shortcuts: ActivityShortcut[] = Array.isArray(itemMeta.shortcuts)
        ? [...itemMeta.shortcuts]
        : [];
      if (
        "externalUrl" in item &&
        typeof item.externalUrl === "string" &&
        /^https?:\/\/\S+$/i.test(item.externalUrl) &&
        !shortcuts.some((s) => s.url === item.externalUrl)
      ) {
        shortcuts.push({ id: "external", label: "Open link", url: item.externalUrl });
      }
      const sortOrder =
        "sortOrder" in item && typeof item.sortOrder === "number"
          ? item.sortOrder
          : undefined;

      // Summarize repeated same-day interactions cleanly (e.g. "Portfolio checked 4 times today")
      const todayKey = localDayAt(now.toISOString(), timezone);
      const todayCounts = new Map<string, number>();
      for (const entry of historyEntries) {
        if (localDayAt(entry.occurredAt, timezone) !== todayKey) continue;
        const label = entry.quickActionLabel?.trim();
        if (!label) continue;
        todayCounts.set(label, (todayCounts.get(label) || 0) + (entry.attentionCount ?? 1));
      }
      let todayActionSummary: string | null = null;
      let topCount = 1;
      for (const [label, count] of todayCounts.entries()) {
        if (count > topCount) {
          topCount = count;
          todayActionSummary = `${label} ${count} times today`;
        }
      }
      const isLegacy = item.history.some(
        (h) => !h.reasoningVersion || h.reasoningVersion < 2,
      );

      const relevanceScore = computeRelevanceScore({
        pinned,
        unresolvedIssues,
        futureIntentions,
        openQuestions,
        milestones,
        outcomes,
        decisions,
        signals,
        gapDays,
        history: historyEntries,
      });

      const customDescription =
        "description" in item && typeof item.description === "string" && item.description.trim()
          ? item.description.trim()
          : undefined;
      const workspaceSections: WorkspaceSection[] =
        "workspaceSections" in item && Array.isArray(item.workspaceSections)
          ? (item.workspaceSections as WorkspaceSection[])
          : [];

      // Respect later revocation/cancellation so stale recurrence preferences stop influencing current state!
      const isRevokedOrCancelled = historyEntries.some(
        (h) => h.semanticContract?.revoked === true || h.semanticContract?.cancelled === true,
      ) && !historyEntries.slice(-1)[0]?.role?.match(/^resume$/);
      const isTemporaryOrMemoryOnly = historyEntries.some(
        (h) =>
          h.semanticContract?.continuity === "temporary_circumstance" ||
          h.semanticContract?.continuity === "memory_only" ||
          typeof h.semanticContract?.boundedDurationDays === "number",
      ) && !historyEntries.some((h) => h.semanticContract?.continuity === "intentional_recurring_practice");

      const latestRecurrenceEntry =
        !isRevokedOrCancelled &&
        !isTemporaryOrMemoryOnly &&
        nature !== "finite_task" &&
        nature !== "event" &&
        nature !== "entity"
          ? [...historyEntries]
              .reverse()
              .find(
                (h) =>
                  Boolean(h.semantics?.recurrence) &&
                  isValidRecurringFrequency(h.semantics?.recurrence?.frequency),
              )
          : undefined;
      const recurrencePreference = latestRecurrenceEntry?.semantics?.recurrence
        ? {
            frequency: latestRecurrenceEntry.semantics.recurrence.frequency,
            interval: latestRecurrenceEntry.semantics.recurrence.interval,
            flexible: latestRecurrenceEntry.semantics.recurrence.flexible,
            flexibilityNote: latestRecurrenceEntry.semantics.recurrence.flexibilityNote,
            timesPerDay:
              latestRecurrenceEntry.semantics.recurrence.timesPerDay ??
              parseTimesPerDay(
                latestRecurrenceEntry.semantics.recurrence.frequency,
                latestRecurrenceEntry.source.quote || "",
              ),
            updatedAt: latestRecurrenceEntry.occurredAt,
          }
        : null;

      const reminderSchedule =
        "reminderSchedule" in item && item.reminderSchedule
          ? (item.reminderSchedule as ReminderSchedule)
          : null;
      const reminderOccurrences = (world.reminderOccurrences || []).filter(
        (o) => o.activityId === item.id,
      );
      const pinnedToDay = Boolean("pinnedToDay" in item && item.pinnedToDay);
      const hiddenFromDay = Boolean("hiddenFromDay" in item && item.hiddenFromDay);
      const wishFulfilled =
        Boolean("wishFulfilled" in item && item.wishFulfilled) ||
        historyEntries.some(
          (h) =>
            h.source.owner.toLowerCase() === "self" &&
            (isExplicitWishFulfilled(h.source.quote || "") ||
              (nature === "interest" && h.semantics?.kind === "experience" && h.semantics.performed === true)),
        );

      const latestPriorityRaw = [...item.history]
        .reverse()
        .find((h) => h.priority === "high" || h.priority === "normal" || h.priority === "low")?.priority;
      const inferredHighPriority =
        !latestPriorityRaw &&
        (nature === "finite_task" || nature === "temporary_responsibility") &&
        item.history.some((h) =>
          /\b(priority|urgent|asap|critical|bahut\s+important|very\s+important|high\s+priority|top\s+priority|must\s+do)\b/i.test(
            `${h.quote || ""} ${h.summary || ""}`,
          ),
        );
      const priority: FactPriority | null = latestPriorityRaw || (inferredHighPriority ? "high" : null);

      const latestDueRaw = [...historyEntries]
        .reverse()
        .find((h) => h.semantics?.scheduledFor && Number.isFinite(Date.parse(h.semantics.scheduledFor)))
        ?.semantics?.scheduledFor;
      const dueAt = latestDueRaw ? new Date(Date.parse(latestDueRaw)).toISOString() : null;

      const objectiveHint: ObjectiveHint | null =
        [...item.history].reverse().find((h) => Boolean(h.objectiveHint))?.objectiveHint || null;

      const stableVisualIdentity =
        item.history
          .map((h) => sanitizeVisualIdentity(h.visualIdentity))
          .find((v): v is WorkspaceVisualIdentity => Boolean(v)) || null;

      return {
        id: item.id,
        name: item.name,
        ...(customDescription ? { description: customDescription } : {}),
        kind: item.kind,
        nature,
        userRelation: dominantRelation,
        eligibility,
        owner,
        paths: pathsByItem.get(item.id) || item.history[0]?.paths || [],
        lifecycle,
        lifecycleSource,
        inactivityNote,
        pinned,
        ...(item.hiddenFromHome ? { hiddenFromHome: true } : {}),
        ...(item.excludedFromDiscovery ? { excludedFromDiscovery: true } : {}),
        ...(itemMeta.icon ? { icon: itemMeta.icon } : {}),
        ...(itemMeta.iconMode ? { iconMode: itemMeta.iconMode } : {}),
        ...(itemMeta.outlineIcon ? { outlineIcon: itemMeta.outlineIcon } : {}),
        ...(itemMeta.coverTheme ? { coverTheme: itemMeta.coverTheme } : {}),
        ...(stableVisualIdentity ? { visualIdentity: stableVisualIdentity } : {}),
        ...(itemMeta.color ? { color: itemMeta.color } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
        shortcuts,
        quickActions: customQuickActions,
        quickActionDefs: customQuickActionDefs,
        suggestedQuickActions,
        suggestedQuickActionDefs,
        todayActionSummary,
        recurrencePreference,
        ...(reminderSchedule ? { reminderSchedule } : {}),
        ...(reminderOccurrences.length ? { reminderOccurrences } : {}),
        ...(pinnedToDay ? { pinnedToDay: true } : {}),
        ...(hiddenFromDay ? { hiddenFromDay: true } : {}),
        ...(wishFulfilled ? { wishFulfilled: true } : {}),
        ...(priority ? { priority } : {}),
        ...(dueAt ? { dueAt } : {}),
        ...(objectiveHint ? { objectiveHint } : {}),
        ...("prereqDecisions" in item && Array.isArray(item.prereqDecisions) ? { prereqDecisions: item.prereqDecisions } : {}),
        ...("plannedBlock" in item ? { plannedBlock: item.plannedBlock } : {}),
        ...("partialWork" in item && Array.isArray(item.partialWork) ? { partialWork: item.partialWork } : {}),
        ...("savedLinks" in item && Array.isArray(item.savedLinks) ? { savedLinks: item.savedLinks } : {}),
        currentState: item.status,
        readableSummary,
        relevanceScore,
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
        workspaceSections,
        parentId,
        childIds,
        relatedEntities,
        history: historyEntries,
        sameDayInteractionCount,
        isLegacy,
      };
    })
    .sort((a, b) => b.lastInvolvedAt.localeCompare(a.lastInvolvedAt));
  const cacheMap = byOptions ?? new Map<string, ActivityRecord[]>();
  if (!byOptions) ACTIVITIES_CACHE.set(world, cacheMap);
  cacheMap.set(cacheKey, result);
  return result;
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
    summary: i.summary,
    at: i.occurredAt,
    sources: [i.source],
  }));

  const alreadyTried = activity.experiments.map((e) => ({
    summary: e.summary,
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
      value: latest.summary,
      sources: [latest.source],
    },
  ];
  if (lastProgress) {
    facts.push({
      label: "Last recorded progress",
      value: lastProgress.progressSummary || lastProgress.summary,
      sources: [lastProgress.source],
    });
  }
  if (notWorking.length) {
    facts.push({
      label: "Open unresolved issues",
      value: notWorking.map((n) => n.summary).join(" · "),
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

  const suggestions: ResumeSuggestion[] = [];
  if (notWorking.length && !lastIntention) {
    suggestions.push({
      origin: "suggestion",
      text: `You could revisit the unresolved issue: "${notWorking.at(-1)!.summary}"`,
      basis: "Derived from an unresolved issue; no explicit next step was recorded.",
      groundedIn: notWorking.at(-1)!.sources,
    });
  }
  if (activity.openQuestions.length) {
    const q = activity.openQuestions.at(-1)!;
    suggestions.push({
      origin: "suggestion",
      text: `Open question still unanswered: "${q.openQuestion}"`,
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
      summary: latest.summary,
      sources: [latest.source],
    },
    why: whyEntry
      ? { summary: whyEntry.reasoning, sources: [whyEntry.source] }
      : null,
    lastAccomplished: lastProgress
      ? {
          summary: lastProgress.progressSummary || lastProgress.summary,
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

export function buildActivityProgressProfile(
  activity: ActivityRecord,
  now: Date = new Date(),
  timezone = "UTC",
): ActivityProgressProfile {
  const emptyBucket = (): ProgressPeriodBucket => ({
    interactions: 0,
    progress: 0,
    milestones: 0,
    outcomes: 0,
    decisions: 0,
    effort: 0,
  });

  const todayBucket = emptyBucket();
  const weekBucket = emptyBucket();
  const monthBucket = emptyBucket();

  const todayKey = localDayAt(now.toISOString(), timezone);
  const weekSince = now.getTime() - 7 * MS_PER_DAY;
  const monthSince = now.getTime() - 30 * MS_PER_DAY;

  const actionCounts = new Map<
    string,
    { label: string; today: number; week: number; month: number; total: number }
  >();
  const practiceDaysSet = new Set<string>();
  let practiceSessions = 0;
  let totalPracticeMinutes = 0;

  const bump = (bucket: ProgressPeriodBucket, h: ActivityHistoryEntry) => {
    if (h.eventCategory === "background_info" || h.eventCategory === "existing_activity") return;
    bucket.interactions += h.attentionCount ?? 1;
    if (h.eventCategory === "milestone") bucket.milestones += 1;
    if (h.eventCategory === "progress") bucket.progress += 1;
    if (h.eventCategory === "outcome") bucket.outcomes += 1;
    if (h.eventCategory === "decision") bucket.decisions += 1;
    if (h.eventCategory === "effort") bucket.effort += 1;
  };

  for (const h of activity.history) {
    const ms = Date.parse(h.occurredAt);
    const localDay = localDayAt(h.occurredAt, timezone);
    const inToday = localDay === todayKey;
    const inWeek = Number.isFinite(ms) ? ms >= weekSince : false;
    const inMonth = Number.isFinite(ms) ? ms >= monthSince : false;

    if (inToday) bump(todayBucket, h);
    if (inWeek) bump(weekBucket, h);
    if (inMonth) bump(monthBucket, h);

    if (h.semantics?.kind === "practice_session" && h.semantics.performed && h.source.owner === "self") {
      practiceSessions += h.semantics.unit === "sessions" ? h.semantics.quantity || 1 : 1;
      if (h.semantics.durationMinutes && h.semantics.durationMinutes > 0) {
        totalPracticeMinutes += h.semantics.durationMinutes;
      }
      practiceDaysSet.add(localDay);
    }

    const label = h.quickActionLabel?.trim();
    if (label) {
      const k = label.toLowerCase();
      if (!actionCounts.has(k)) {
        actionCounts.set(k, { label, today: 0, week: 0, month: 0, total: 0 });
      }
      const row = actionCounts.get(k)!;
      const inc = h.attentionCount ?? 1;
      row.total += inc;
      if (inToday) row.today += inc;
      if (inWeek) row.week += inc;
      if (inMonth) row.month += inc;
    }
  }

  // Confirmed capability & milestone journey (never invents completion %)
  const journeyNodes: ActivityProgressProfile["journeyNodes"] = [];
  for (const h of activity.history) {
    if (h.eventCategory === "milestone" || h.eventCategory === "progress" || h.eventCategory === "outcome") {
      journeyNodes.push({
        id: h.observationId,
        label: truncateClean(h.outcomeSummary || h.progressSummary || h.summary, 110),
        state: "confirmed",
        at: h.occurredAt,
      });
    } else if (h.eventCategory === "decision") {
      journeyNodes.push({
        id: h.observationId,
        label: truncateClean(h.summary, 110),
        state: "decision",
        at: h.occurredAt,
      });
    }
  }
  for (const issue of activity.unresolvedIssues) {
    journeyNodes.push({
      id: `open:${issue.observationId}`,
      label: truncateClean(issue.summary, 110),
      state: "investigating",
      at: issue.occurredAt,
    });
  }

  const actionBreakdown = [...actionCounts.values()]
    .sort((a, b) => b.month - a.month || b.total - a.total)
    .slice(0, 8);

  // Adaptive visual style based on actual recorded evidence (zero hardcoded domain names!)
  let visualStyle: ActivityProgressProfile["visualStyle"] = "continuous_pulse";
  if (
    activity.nature === "research" ||
    activity.nature === "interest" ||
    practiceSessions > 0 ||
    Boolean(activity.recurrencePreference)
  ) {
    visualStyle = "learning_log";
  } else if (
    actionBreakdown.length >= 2 &&
    (activity.outcomes.length > 0 ||
      actionBreakdown.some((b) => /\b(applied|response|interview|offer|opportunity)\b/i.test(b.label)))
  ) {
    visualStyle = "funnel_activity";
  } else if (journeyNodes.length >= 1 && (activity.nature === "project" || activity.milestones.length > 0 || activity.unresolvedIssues.length > 0)) {
    visualStyle = "capability_journey";
  }

  return {
    visualStyle,
    journeyNodes: journeyNodes.slice(-10),
    periods: { today: todayBucket, week: weekBucket, month: monthBucket },
    actionBreakdown,
    practiceDays: [...practiceDaysSet].sort().slice(-14),
    practiceSessions,
    totalPracticeMinutes,
    totals: {
      milestones: activity.milestones.length,
      progressEvents: activity.signals.progressEvents,
      outcomes: activity.outcomes.length,
      decisions: activity.decisions.length,
      effortSessions: activity.signals.effortSessions,
      openIssues: activity.unresolvedIssues.length,
    },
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
  const progressProfile = buildActivityProgressProfile(activity, options.now || new Date(), options.timezone || "UTC");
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
      readableSummary: c.readableSummary,
      lastInvolvedAt: c.lastInvolvedAt,
      signals: c.signals,
    })),
    resumeContext,
    progressProfile,
  };
}

function toResumeSnapshot(a: ActivityRecord): ResumeSnapshot {
  const latest = a.history.at(-1)!;
  const lastIntention = a.futureIntentions.at(-1);
  return {
    activityId: a.id,
    name: a.name,
    nature: a.nature,
    userRelation: a.userRelation,
    eligibility: a.eligibility,
    lifecycle: a.lifecycle,
    inactivityNote: a.inactivityNote,
    currentState: a.currentState,
    pinned: a.pinned,
    ...(a.icon ? { icon: a.icon } : {}),
    ...(a.iconMode ? { iconMode: a.iconMode } : {}),
    ...(a.outlineIcon ? { outlineIcon: a.outlineIcon } : {}),
    ...(a.coverTheme ? { coverTheme: a.coverTheme } : {}),
    ...(a.visualIdentity ? { visualIdentity: a.visualIdentity } : {}),
    ...(a.color ? { color: a.color } : {}),
    ...(a.sortOrder !== undefined ? { sortOrder: a.sortOrder } : {}),
    todayActionSummary: a.todayActionSummary,
    lastInvolvedAt: a.lastInvolvedAt,
    gapDays: a.gapDays,
    lastSummary: a.todayActionSummary || a.readableSummary,
    unresolvedIssueCount: a.unresolvedIssues.length,
    hasExplicitNextStep: Boolean(lastIntention),
    plannedNext: lastIntention?.futureIntention || null,
    quickActions: a.quickActions.length ? a.quickActions : a.suggestedQuickActions,
    quickActionDefs: a.quickActionDefs.length ? a.quickActionDefs : a.suggestedQuickActionDefs,
    sources: [latest.source],
  };
}

function parseAttentionState(
  raw: string | undefined,
  now: Date,
): { status: AttentionStatus; deferredUntil: string | null } {
  if (!raw || raw === "open") return { status: "open", deferredUntil: null };
  if (raw === "dismissed") return { status: "dismissed", deferredUntil: null };
  if (raw === "resolved") return { status: "resolved", deferredUntil: null };
  if (raw.startsWith("deferred:")) {
    const iso = raw.slice("deferred:".length);
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) {
      if (ms > now.getTime()) return { status: "deferred", deferredUntil: new Date(ms).toISOString() };
      return { status: "open", deferredUntil: null };
    }
  }
  return { status: "open", deferredUntil: null };
}

function isCasualComplaintOrFragment(quote: string): boolean {
  const cleaned = quote.replace(/\s+/g, " ").trim();
  if (!cleaned) return true;
  const words = cleaned.split(/\s+/);
  // Very short / unintelligible fragments lack actionable context
  if (words.length < 4 && !/\b(broken|crash|error|bug|fail|failing|pending|timeout)\b/i.test(cleaned)) {
    return true;
  }
  // Casual slang/emotional venting without a concrete broken component or action to take
  const hasEmotionalVent =
    /\b(so much cooked|is cooked|cooked|sucks|trash|garbage|annoying|frustrating|hate this|ugh|fml|bruh|worst|dumb|stupid|mess|tired of|fed up)\b/i.test(
      cleaned,
    );
  const hasConcreteTechnicalIssue =
    /\b(error|bug|crash|exception|timeout|500|404|403|broken rule|not working|fails? (on|to|when)|doesn'?t work|cannot|can'?t|nahi chal raha|pending|testing|verify|fix |fix:|deadline|submit|due)\b/i.test(
      cleaned,
    );
  if (hasEmotionalVent && !hasConcreteTechnicalIssue) return true;
  // Fragment starting mid-clause ("it just cross that writing journal option")
  if (/^(it|that|this)\s+(just|only|also|even)\s+/i.test(cleaned) && !hasConcreteTechnicalIssue) {
    return true;
  }
  return false;
}

function conciseAttentionSummary(raw: string, fallbackLabel: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallbackLabel;
  // Use the first sentence when a long multi-sentence journal dump arrives
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  return truncateClean(firstSentence, 120);
}

/**
 * Source-grounded "Needs Your Attention" detection with separate attention eligibility.
 * - Filters out casual emotional complaints, slang vents ("so much cooked"), and fragments.
 * - Excludes non-eligible generic Universe entities/tools/artifacts unless explicitly promoted/pinned.
 * - Consolidates multiple open issues for the same activity into one actionable item.
 * - Automatically clears items when a later observation resolves them.
 * - Supports dismiss, defer, resolve, and reopen via universe_changes.
 */
export function getAttentionItems(
  world: ProjectedWorld,
  options: ActivityOptions & { includeHidden?: boolean } = {},
): AttentionItem[] {
  const now = options.now || new Date();
  const attentionStates: Record<string, string> =
    "attentionStates" in world && world.attentionStates ? world.attentionStates : {};
  const hiddenHomeSet = new Set<string>(
    "hiddenFromHome" in world && Array.isArray(world.hiddenFromHome) ? world.hiddenFromHome : [],
  );
  const activities = buildActivities(world, options);
  const items: AttentionItem[] = [];

  for (const a of activities) {
    if (normalizeNameToken(a.owner) !== "self") continue;
    if (!options.includeHidden && (a.hiddenFromHome || hiddenHomeSet.has(a.id))) continue;
    if (a.lifecycle === "paused" || a.lifecycle === "archived" || a.lifecycle === "concluded")
      continue;

    const visibleHistory = options.includeHidden
      ? a.history
      : a.history.filter((h) => !hiddenHomeSet.has(h.noteId));
    if (!visibleHistory.length) continue;

    const latestResolutionAt =
      visibleHistory
        .filter((h) => h.role === "resolution" || h.role === "milestone")
        .at(-1)?.occurredAt || "";

    // 1. Verification pending (always actionable when explicitly recorded)
    const pendingVerify = [...visibleHistory]
      .reverse()
      .find(
        (h) =>
          h.verificationPending &&
          (!latestResolutionAt || h.occurredAt >= latestResolutionAt),
      );
    if (pendingVerify) {
      const id = `attn:verification:${a.id}:${pendingVerify.observationId}`;
      const state = parseAttentionState(attentionStates[id], now);
      if (options.includeHidden || state.status === "open") {
        items.push({
          id,
          activityId: a.id,
          activityName: a.name,
          kind: "verification_pending",
          title: `${a.name} — verification pending`,
          summary: conciseAttentionSummary(pendingVerify.summary, "Testing or verification is still pending."),
          why: "Implementation was recorded as finished, with testing or verification still pending.",
          status: state.status,
          deferredUntil: state.deferredUntil,
          at: pendingVerify.occurredAt,
          gapDays: diffDays(pendingVerify.occurredAt, now),
          sources: [pendingVerify.source],
        });
      }
      continue;
    }

    // Separate attention eligibility: generic Universe-only tools/artifacts/fragments don't alert Home.
    if (!a.eligibility.eligible && !a.pinned) continue;

    // 2. Confirmed unresolved issues (filter complaints/fragments & consolidate per activity!)
    const actionableIssues = a.unresolvedIssues.filter(
      (i) => !isCasualComplaintOrFragment(i.source.quote),
    );
    if (actionableIssues.length) {
      const latest = actionableIssues.at(-1)!;
      const id = `attn:issue:${a.id}:${latest.observationId}`;
      const state = parseAttentionState(attentionStates[id], now);
      if (options.includeHidden || state.status === "open") {
        const gap = diffDays(latest.occurredAt, now) ?? 0;
        const isHistorical = gap >= 21;
        items.push({
          id,
          activityId: a.id,
          activityName: a.name,
          kind: "unresolved_issue",
          title:
            actionableIssues.length > 1
              ? `${a.name} — ${actionableIssues.length} open issues`
              : `${a.name} — ${isHistorical ? "older issue (status unknown)" : "unresolved issue"}`,
          summary: conciseAttentionSummary(
            latest.summary,
            `Unresolved issue recorded for ${a.name}.`,
          ),
          why: isHistorical
            ? `Recorded ${gap} days ago with no later resolution — current status is unknown.`
            : actionableIssues.length > 1
              ? `Consolidated ${actionableIssues.length} related unresolved issues for ${a.name}.`
              : "You recorded a concrete unresolved problem with no subsequent fix recorded yet.",
          status: state.status,
          deferredUntil: state.deferredUntil,
          at: latest.occurredAt,
          gapDays: gap,
          sources: dedupeSources(actionableIssues.map((i) => i.source)),
        });
      }
      continue;
    }

    // 3. Unanswered open question
    if (a.openQuestions.length) {
      const q = a.openQuestions.at(-1)!;
      if (
        (!latestResolutionAt || q.occurredAt > latestResolutionAt) &&
        !isCasualComplaintOrFragment(q.source.quote)
      ) {
        const id = `attn:question:${a.id}:${q.observationId}`;
        const state = parseAttentionState(attentionStates[id], now);
        if (options.includeHidden || state.status === "open") {
          items.push({
            id,
            activityId: a.id,
            activityName: a.name,
            kind: "unanswered_question",
            title: `${a.name} — open question`,
            summary: conciseAttentionSummary(q.openQuestion || q.summary, "Unanswered question."),
            why: "An explicit question from your notes has no recorded answer yet.",
            status: state.status,
            deferredUntil: state.deferredUntil,
            at: q.occurredAt,
            gapDays: diffDays(q.occurredAt, now),
            sources: [q.source],
          });
        }
        continue;
      }
    }

    // 4. Explicit committed intention / responsibility with no follow-up (never pester for tentative "I might explore..." thoughts!)
    const committedIntentions = a.futureIntentions.filter((i) => !i.isExploratoryIntention);
    if (committedIntentions.length) {
      const intent = committedIntentions.at(-1)!;
      const gap = diffDays(intent.occurredAt, now) ?? 0;
      const isReturn = /\b(return|revisit|check back|come back|later|again)\b/i.test(
        intent.futureIntention + " " + intent.source.quote,
      );
      if (gap >= 3 || a.nature === "temporary_responsibility") {
        const kind: AttentionKind = isReturn ? "return_intention" : "commitment_followup";
        const id = `attn:${kind}:${a.id}:${intent.observationId}`;
        const state = parseAttentionState(attentionStates[id], now);
        if (options.includeHidden || state.status === "open") {
          items.push({
            id,
            activityId: a.id,
            activityName: a.name,
            kind,
            title: `${a.name} — ${isReturn ? "intended to revisit" : "planned next step"}`,
            summary: conciseAttentionSummary(intent.futureIntention, "Explicit planned next step."),
            why: isReturn
              ? "You noted wanting to come back to this, with no follow-up recorded yet."
              : "You recorded an explicit plan here with no follow-up recorded yet.",
            status: state.status,
            deferredUntil: state.deferredUntil,
            at: intent.occurredAt,
            gapDays: gap,
            sources: [intent.source],
          });
        }
      }
    }
  }

  const priority: Record<AttentionKind, number> = {
    verification_pending: 5,
    unresolved_issue: 4,
    commitment_followup: 3,
    unanswered_question: 2,
    return_intention: 1,
  };
  return items
    .sort((a, b) => priority[b.kind] - priority[a.kind] || b.at.localeCompare(a.at))
    .slice(0, 12);
}

/** Personal discoveries from older Universe memories, evolution, and milestones, respecting user feedback.
 * Deduplicates entity-cluster permutations and requires genuine cross-time or cross-area signal. */
export function getPersonalDiscoveries(
  world: ProjectedWorld,
  options: ActivityOptions & { includeHidden?: boolean } = {},
): PersonalDiscovery[] {
  const activities = buildActivities(world, options);
  const byToken = new Map<string, ActivityRecord>();
  for (const a of activities) {
    byToken.set(normalizeNameToken(a.name), a);
  }
  const feedback: Record<string, string> =
    "discoveryFeedback" in world && world.discoveryFeedback ? world.discoveryFeedback : {};
  const excludedDiscoverySet = new Set<string>(
    "excludedFromDiscovery" in world && Array.isArray(world.excludedFromDiscovery)
      ? world.excludedFromDiscovery
      : [],
  );
  const discoveries: PersonalDiscovery[] = [];
  const seenConnectionClusters = new Set<string>();

  const push = (d: PersonalDiscovery) => {
    if (!options.includeHidden) {
      if (excludedDiscoverySet.has(d.activityId)) return;
      if (d.sources.some((s) => excludedDiscoverySet.has(s.noteId))) return;
    }
    const fb = feedback[d.id];
    if (!options.includeHidden && fb === "not_relevant") return;
    if (!options.includeHidden && fb?.startsWith("remind:")) {
      const until = Date.parse(fb.slice("remind:".length));
      if (Number.isFinite(until) && until > (options.now || new Date()).getTime()) return;
    }
    discoveries.push(d);
  };

  const isToolOrArtifact = (record: ActivityRecord | undefined, kindHint = "") => {
    const k = (record?.kind || kindHint).toLowerCase();
    if (record && ["using_tool", "creating_artifact", "referencing"].includes(record.userRelation)) {
      return true;
    }
    return /^(tool|software|app|application|library|framework|language|platform|website|ide|agent|editor|file|script)$/.test(
      k,
    );
  };

  for (const a of activities) {
    if (normalizeNameToken(a.owner) !== "self") continue;
    if (!options.includeHidden && (a.excludedFromDiscovery || excludedDiscoverySet.has(a.id))) continue;
    const gap = a.gapDays ?? 0;
    const distinctDays = new Set(a.history.map((h) => h.day));

    // 1. Struggle / hurdle overcome across time (e.g. struggled with SSH 3 months ago -> deploying now)
    const earlierIssue = a.history.find(
      (h) =>
        (h.role === "issue" || h.eventCategory === "effort") &&
        !isCasualComplaintOrFragment(h.source.quote),
    );
    if (earlierIssue) {
      const laterBreakthrough = [...a.history]
        .reverse()
        .find(
          (h) =>
            h.observationId !== earlierIssue.observationId &&
            h.occurredAt > earlierIssue.occurredAt &&
            (diffDays(earlierIssue.occurredAt, new Date(h.occurredAt)) ?? 0) >= 2 &&
            (h.role === "resolution" || h.role === "milestone" || h.progress || h.outcome),
        );
      if (laterBreakthrough) {
        const spanDays = diffDays(earlierIssue.occurredAt, new Date(laterBreakthrough.occurredAt)) ?? 0;
        push({
          id: `disc:overcome:${a.id}:${laterBreakthrough.observationId}`,
          activityId: a.id,
          title: `Overcame an earlier hurdle in ${a.name}`,
          kind: "evolution",
          summary: `Earlier: ${truncateClean(humanizeSummary(earlierIssue.summary), 90)} → Later: ${truncateClean(humanizeSummary(laterBreakthrough.outcomeSummary || laterBreakthrough.progressSummary || laterBreakthrough.summary), 90)}.`,
          why: `Progress across ${spanDays} days of your recorded notes.`,
          at: laterBreakthrough.occurredAt,
          sources: [earlierIssue.source, laterBreakthrough.source],
        });
      }
    }

    // 2. Previously unresolved question that later became clear
    const earlierQuestion = a.openQuestions[0];
    if (earlierQuestion) {
      const laterClarity = [...a.history]
        .reverse()
        .find(
          (h) =>
            h.observationId !== earlierQuestion.observationId &&
            h.occurredAt > earlierQuestion.occurredAt &&
            (h.role === "decision" || h.role === "resolution" || h.progress || h.outcome),
        );
      if (laterClarity) {
        push({
          id: `disc:clarity:${a.id}:${earlierQuestion.observationId}`,
          activityId: a.id,
          title: `Clarity gained on ${a.name}`,
          kind: "evolution",
          summary: `You once wondered “${truncateClean(earlierQuestion.openQuestion, 85)}” — later noted: ${truncateClean(humanizeSummary(laterClarity.summary), 95)}.`,
          why: "An earlier open question connected to a later development.",
          at: laterClarity.occurredAt,
          sources: [earlierQuestion.source, laterClarity.source],
        });
      }
    }

    // 3. Past decision connected to a later outcome
    const earlierDecision = a.decisions[0];
    if (earlierDecision) {
      const laterOutcome = [...a.outcomes]
        .reverse()
        .find((o) => o.occurredAt > earlierDecision.at);
      if (laterOutcome) {
        push({
          id: `disc:dec-out:${a.id}:${laterOutcome.observationId}`,
          activityId: a.id,
          title: `Decision and outcome in ${a.name}`,
          kind: "evolution",
          summary: `Decided: ${truncateClean(humanizeSummary(earlierDecision.summary), 85)} → Outcome: ${truncateClean(humanizeSummary(laterOutcome.outcomeSummary || laterOutcome.summary), 85)}.`,
          why: "Connects your recorded decision to what happened afterward.",
          at: laterOutcome.occurredAt,
          sources: [earlierDecision.source, laterOutcome.source],
        });
      }
    }

    // 4. Real evolution / preference shift across at least 2 distinct days with a genuine state change
    if (a.stateChanges.length >= 1 && a.history.length >= 2 && distinctDays.size >= 2) {
      const first = a.history[0];
      const latest = a.history.at(-1)!;
      const fromText = first.status || first.summary;
      const toText = latest.status || latest.summary;
      if (fromText.toLowerCase() !== toText.toLowerCase()) {
        push({
          id: `disc:evo:${a.id}`,
          activityId: a.id,
          title: `How ${a.name} evolved`,
          kind: "evolution",
          summary: `Shifted from "${humanizeSummary(fromText)}" to "${humanizeSummary(toText)}" across ${a.history.length} notes.`,
          why: `Spans ${distinctDays.size} days of your own notes.`,
          at: latest.occurredAt,
          sources: [first.source, latest.source],
        });
      }
    }

    // 5. Older interest / curiosity worth revisiting
    if (
      (a.nature === "interest" || a.nature === "research") &&
      a.lifecycle !== "archived" &&
      gap >= 7
    ) {
      const latest = a.history.at(-1)!;
      push({
        id: `disc:interest:${a.id}`,
        activityId: a.id,
        title: a.name,
        kind: "older_interest",
        summary: humanizeSummary(latest.summary),
        why: `You explored this ${gap} days ago.`,
        at: latest.occurredAt,
        sources: [latest.source],
      });
    }

    // 6. Genuine forgotten milestone or outcome (never a background project intro)
    const genuineAchievements = [...a.outcomes, ...a.milestones].filter(
      (m) => !isBackgroundIntroduction({ quote: m.source.quote, summary: m.summary, intent: m.intent }),
    );
    if (genuineAchievements.length > 0) {
      const m = genuineAchievements.at(-1)!;
      const mGap = diffDays(m.occurredAt, options.now || new Date()) ?? gap;
      if (mGap >= 3) {
        push({
          id: `disc:milestone:${a.id}`,
          activityId: a.id,
          title: `Milestone in ${a.name}`,
          kind: "forgotten_milestone",
          summary: humanizeSummary(m.outcomeSummary || m.progressSummary || m.summary),
          why: `Achieved ${mGap} days ago.`,
          at: m.occurredAt,
          sources: [m.source],
        });
      }
    }

    // 7. Meaningful non-redundant cross-experience connection
    //    - Never surface tool-project pairs (e.g., GestureOS × Codex × Antigravity)
    //    - Deduplicate equivalent entity clusters so {A, B, C} produces at most ONE card
    //    - Require bridging genuinely different life areas across distinct notes
    if (a.relatedEntities.length >= 1 && !isToolOrArtifact(a)) {
      const resolvedPeers = a.relatedEntities
        .map((name) => ({ name, record: byToken.get(normalizeNameToken(name)) }))
        .filter((p) => normalizeNameToken(p.name) !== normalizeNameToken(a.name));

      const meaningfulPeers = resolvedPeers.filter(
        (p) => p.record && !isToolOrArtifact(p.record),
      );

      if (meaningfulPeers.length >= 1) {
        const peerNames = meaningfulPeers.slice(0, 2).map((p) => p.name);
        const clusterKey = [a.name, ...peerNames]
          .map(normalizeNameToken)
          .sort()
          .join("|");

        if (!seenConnectionClusters.has(clusterKey)) {
          const allNotes = new Set<string>(a.history.map((h) => h.noteId));
          const allAreas = new Set<string>(
            a.paths.map((p) => (p[0] || "").toLowerCase()).filter(Boolean),
          );
          for (const p of meaningfulPeers.slice(0, 2)) {
            if (p.record) {
              for (const h of p.record.history) allNotes.add(h.noteId);
              for (const path of p.record.paths) {
                if (path[0]) allAreas.add(path[0].toLowerCase());
              }
            }
          }

          // Require genuinely different life areas AND multiple notes to avoid trivial co-mentions
          const spansMultipleNotes = allNotes.size >= 2;
          const spansMultipleAreas = allAreas.size >= 2;
          if (spansMultipleNotes && spansMultipleAreas) {
            seenConnectionClusters.add(clusterKey);
            const latest = a.history.at(-1)!;
            push({
              id: `disc:conn:${clusterKey}`,
              activityId: a.id,
              title: `${a.name} × ${peerNames.join(" & ")}`,
              kind: "connection",
              summary: humanizeSummary(latest.summary),
              why: `Connects genuinely different parts of your life across ${allNotes.size} notes.`,
              at: latest.occurredAt,
              sources: [latest.source],
            });
          }
        }
      }
    }
  }

  // Cross-activity skill/hurdle progression (Part 15 example: struggled with SSH earlier -> deploying on cloud servers now)
  const struggleEntries: Array<{ activity: ActivityRecord; entry: ActivityHistoryEntry; tokens: Set<string> }> = [];
  const capabilityEntries: Array<{ activity: ActivityRecord; entry: ActivityHistoryEntry; tokens: Set<string> }> = [];
  const techToken = (text: string) =>
    new Set(
      (text.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(
        (t) =>
          ![
            "the", "and", "with", "that", "this", "for", "was", "have", "from", "about", "today",
            "into", "been", "were", "still", "some", "more", "very", "just", "now", "but", "not",
          ].includes(t),
      ),
    );
  for (const a of activities) {
    if (normalizeNameToken(a.owner) !== "self") continue;
    if (!options.includeHidden && (a.excludedFromDiscovery || excludedDiscoverySet.has(a.id))) continue;
    for (const h of a.history) {
      const txt = `${a.name} ${h.summary} ${h.progressSummary} ${h.source.quote}`;
      if (h.role === "issue" || h.eventCategory === "effort" || /\b(struggl|stuck|failed|couldn'?t|error)\b/i.test(txt)) {
        struggleEntries.push({ activity: a, entry: h, tokens: techToken(txt) });
      }
      if (h.role === "milestone" || h.role === "resolution" || h.progress || /\b(deploy|shipped|working|installed|configured|server|cloud)\b/i.test(txt)) {
        capabilityEntries.push({ activity: a, entry: h, tokens: techToken(txt) });
      }
    }
  }
  const DOMAIN_BRIDGES: Array<[RegExp, RegExp]> = [
    [/\b(ssh|linux|debian|ubuntu|terminal|bash|docker|nginx|dns)\b/i, /\b(cloud|server|deploy|vps|production|hosting)\b/i],
    [/\b(voice|speech|whisper|audio|mic)\b/i, /\b(command|offline|control|prototype|assistant)\b/i],
  ];
  const seenCrossGrowth = new Set<string>();
  for (const s of struggleEntries) {
    for (const c of capabilityEntries) {
      if (s.activity.id === c.activity.id) continue;
      if (c.entry.occurredAt <= s.entry.occurredAt) continue;
      const spanDays = diffDays(s.entry.occurredAt, new Date(c.entry.occurredAt)) ?? 0;
      if (spanDays < 14) continue;
      const sText = `${s.activity.name} ${s.entry.summary} ${s.entry.source.quote}`;
      const cText = `${c.activity.name} ${c.entry.summary} ${c.entry.progressSummary} ${c.entry.source.quote}`;
      const sharedTokens = [...s.tokens].filter((t) => c.tokens.has(t));
      const bridgeMatch = DOMAIN_BRIDGES.some(([aRe, bRe]) => aRe.test(sText) && bRe.test(cText));
      if (sharedTokens.length >= 2 || bridgeMatch) {
        const pairKey = [s.activity.id, c.activity.id].sort().join("|");
        if (seenCrossGrowth.has(pairKey)) continue;
        seenCrossGrowth.add(pairKey);
        push({
          id: `disc:growth:${pairKey}`,
          activityId: c.activity.id,
          title: `Look how far you've come: ${s.activity.name} → ${c.activity.name}`,
          kind: "evolution",
          summary: `${spanDays} days ago: ${truncateClean(humanizeSummary(s.entry.summary), 85)}. Recently: ${truncateClean(humanizeSummary(c.entry.progressSummary || c.entry.summary), 85)}.`,
          why: `Connects an earlier difficulty to a capability you achieved ${spanDays} days later.`,
          at: c.entry.occurredAt,
          sources: [s.entry.source, c.entry.source],
        });
      }
    }
  }

  // Saved/pinned & "more_like_this" discoveries float cleanly to the top
  return discoveries
    .sort((a, b) => {
      const fa = feedback[a.id] === "save" ? 2 : feedback[a.id] === "more_like_this" ? 1 : 0;
      const fb = feedback[b.id] === "save" ? 2 : feedback[b.id] === "more_like_this" ? 1 : 0;
      return fb - fa || b.at.localeCompare(a.at);
    })
    .slice(0, 24);
}

export type GlobalHistoryEntry = {
  id: string;
  activityId: string;
  activityName: string;
  nature: ActivityNature;
  role: ActivityEventRole;
  eventCategory: ProgressEventCategory;
  isBackgroundFact: boolean;
  day: string;
  occurredAt: string;
  writtenAt: string;
  summary: string;
  status: string;
  attention: boolean;
  attentionCount: number | null;
  progress: boolean;
  outcome: boolean;
  source: SourceRef;
};

export type JournalNoteSummary = {
  noteId: string;
  day: string;
  occurredAt: string;
  subjectCount: number;
  subjectNames: string[];
  activityIds: string[];
  quote: string;
};

/**
 * Global Activity History — answers "What did I actually do today?" (Part 16)
 * Clearly distinguishes real recorded activity events from AI-extracted background facts:
 * if 1 introductory journal entry produces 17 extracted subjects, groups them as
 * "1 journal entry with 17 understood subjects" instead of claiming 17 activities today.
 */
export function getGlobalActivityHistory(
  world: ProjectedWorld,
  options: ActivityOptions & {
    from?: string;
    to?: string;
    activityId?: string;
    role?: string;
    q?: string;
    limit?: number;
  } = {},
): {
  entries: GlobalHistoryEntry[];
  totalCount: number;
  eventCount: number;
  backgroundNoteCount: number;
  days: Array<{
    day: string;
    count: number;
    eventCount: number;
    entries: GlobalHistoryEntry[];
    backgroundNotes: JournalNoteSummary[];
  }>;
} {
  const activities = buildActivities(world, options);
  const fromMs = options.from && Number.isFinite(Date.parse(options.from)) ? Date.parse(options.from) : null;
  const toMs = options.to && Number.isFinite(Date.parse(options.to)) ? Date.parse(options.to) : null;
  const q = options.q?.trim().toLowerCase() || "";

  const entries: GlobalHistoryEntry[] = [];
  for (const a of activities) {
    if (options.activityId && a.id !== options.activityId) continue;
    for (const h of a.history) {
      if (options.role && h.role !== options.role) continue;
      const ms = Date.parse(h.occurredAt);
      if (fromMs !== null && Number.isFinite(ms) && ms < fromMs) continue;
      if (toMs !== null && Number.isFinite(ms) && ms > toMs) continue;
      if (
        q &&
        !`${a.name} ${h.summary} ${h.status} ${h.source.quote}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }
      const isBg =
        h.eventCategory === "background_info" ||
        h.eventCategory === "existing_activity" ||
        (h.role === "mention" &&
          !h.progress &&
          !h.outcome &&
          isBackgroundIntroduction({ quote: h.source.quote, summary: h.summary, intent: h.intent }));
      entries.push({
        id: h.observationId,
        activityId: a.id,
        activityName: a.name,
        nature: a.nature,
        role: h.role,
        eventCategory: h.eventCategory,
        isBackgroundFact: isBg,
        day: h.day,
        occurredAt: h.occurredAt,
        writtenAt: h.writtenAt,
        summary: h.summary,
        status: h.status,
        attention: h.attention,
        attentionCount: h.attentionCount,
        progress: h.progress,
        outcome: h.outcome,
        source: h.source,
      });
    }
  }

  entries.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  const sliced = entries.slice(0, options.limit ?? 200);

  // Detect single notes that extracted 3+ mention/background subjects (e.g. introductory life-dump note)
  const noteSubjects = new Map<string, GlobalHistoryEntry[]>();
  for (const e of sliced) {
    const nid = e.source.noteId;
    if (!nid) continue;
    if (!noteSubjects.has(nid)) noteSubjects.set(nid, []);
    noteSubjects.get(nid)!.push(e);
  }
  const bulkIntroNotes = new Set<string>();
  for (const [nid, list] of noteSubjects) {
    const nonActionCount = list.filter(
      (e) => e.isBackgroundFact || (e.role === "mention" && !e.progress && !e.outcome),
    ).length;
    if (list.length >= 3 && nonActionCount >= Math.ceil(list.length * 0.7)) {
      bulkIntroNotes.add(nid);
    }
  }

  const byDay = new Map<
    string,
    { events: GlobalHistoryEntry[]; bgByNote: Map<string, JournalNoteSummary> }
  >();
  for (const e of sliced) {
    if (!byDay.has(e.day)) {
      byDay.set(e.day, { events: [], bgByNote: new Map() });
    }
    const bucket = byDay.get(e.day)!;
    const collapseIntoJournalNote =
      !options.activityId &&
      !options.role &&
      (e.isBackgroundFact || (bulkIntroNotes.has(e.source.noteId) && !e.progress && !e.outcome && e.role === "mention"));

    if (collapseIntoJournalNote && e.source.noteId) {
      const existing = bucket.bgByNote.get(e.source.noteId);
      if (existing) {
        if (!existing.subjectNames.includes(e.activityName)) {
          existing.subjectNames.push(e.activityName);
          existing.activityIds.push(e.activityId);
          existing.subjectCount = existing.subjectNames.length;
        }
      } else {
        bucket.bgByNote.set(e.source.noteId, {
          noteId: e.source.noteId,
          day: e.day,
          occurredAt: e.occurredAt,
          subjectCount: 1,
          subjectNames: [e.activityName],
          activityIds: [e.activityId],
          quote: e.source.quote,
        });
      }
    } else {
      bucket.events.push(e);
    }
  }

  let totalEvents = 0;
  let totalBgNotes = 0;
  const days = [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, data]) => {
      const backgroundNotes = [...data.bgByNote.values()].sort((a, b) =>
        b.occurredAt.localeCompare(a.occurredAt),
      );
      totalEvents += data.events.length;
      totalBgNotes += backgroundNotes.length;
      return {
        day,
        count: data.events.length + backgroundNotes.length,
        eventCount: data.events.length,
        entries: data.events,
        backgroundNotes,
      };
    });

  return {
    entries: sliced,
    totalCount: totalEvents + totalBgNotes,
    eventCount: totalEvents,
    backgroundNoteCount: totalBgNotes,
    days,
  };
}

function relativePeriodLabel(daysAgo: number | null): string {
  if (daysAgo === null || daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo <= 4) return `${daysAgo} days ago`;
  if (daysAgo <= 10) return "Last week";
  if (daysAgo <= 24) return `${Math.round(daysAgo / 7)} weeks ago`;
  return "Earlier";
}

/**
 * Grounded Meaningful Progress highlights for Home (Part 5B).
 * Surfaces concrete milestones, outcomes, resolved issues, decisions, and
 * concise historical before/after comparisons when supported by evidence.
 * Never invents percentages or manufactures accomplishments.
 */
export function getMeaningfulProgress(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ProgressHighlight[] {
  const now = options.now || new Date();
  const windowDays = options.recentDays ?? 14;
  const sinceMs = now.getTime() - windowDays * MS_PER_DAY;
  const hiddenHomeSet = new Set<string>(
    "hiddenFromHome" in world && Array.isArray(world.hiddenFromHome) ? world.hiddenFromHome : [],
  );
  const activities = buildActivities(world, options);
  const highlights: ProgressHighlight[] = [];

  for (const a of activities) {
    if (normalizeNameToken(a.owner) !== "self") continue;
    if (a.hiddenFromHome || hiddenHomeSet.has(a.id)) continue;

    const concreteEntries = a.history.filter(
      (h) =>
        !hiddenHomeSet.has(h.noteId) &&
        !isBackgroundIntroduction({ quote: h.source.quote, summary: h.summary, intent: h.intent }) &&
        (h.outcome ||
          h.role === "milestone" ||
          h.role === "resolution" ||
          h.role === "decision" ||
          h.progress),
    );
    if (!concreteEntries.length) continue;

    const recentConcrete = concreteEntries.filter((h) => {
      const ms = Date.parse(h.occurredAt);
      return Number.isFinite(ms) ? ms >= sinceMs : true;
    });
    const latest = recentConcrete.at(-1);
    if (!latest) continue;

    // Look for an earlier distinct entry (>= 2 days before latest) for a grounded comparison
    const latestMs = Date.parse(latest.occurredAt);
    const earlier = a.history.find((h) => {
      if (h.observationId === latest.observationId) return false;
      const ms = Date.parse(h.occurredAt);
      if (!Number.isFinite(ms) || !Number.isFinite(latestMs)) return false;
      if (latestMs - ms < 2 * MS_PER_DAY) return false;
      return h.summary.toLowerCase() !== latest.summary.toLowerCase();
    });

    const latestText = humanizeSummary(
      latest.outcomeSummary || latest.progressSummary || latest.summary,
    );
    if (earlier) {
      const earlierText = humanizeSummary(earlier.summary);
      const earlierDays = diffDays(earlier.occurredAt, now);
      const nowDays = diffDays(latest.occurredAt, now);
      highlights.push({
        id: `prog:cmp:${a.id}:${latest.observationId}`,
        activityId: a.id,
        activityName: a.name,
        kind: "comparison",
        headline: latestText,
        comparison: {
          earlierLabel: relativePeriodLabel(earlierDays),
          earlierText: truncateClean(earlierText, 110),
          nowLabel: relativePeriodLabel(nowDays),
          nowText: truncateClean(latestText, 110),
        },
        at: latest.occurredAt,
        sources: [earlier.source, latest.source],
      });
    } else {
      const kind: ProgressHighlight["kind"] = latest.outcome
        ? "outcome"
        : latest.role === "milestone"
          ? "milestone"
          : latest.role === "resolution"
            ? "resolution"
            : latest.role === "decision"
              ? "decision"
              : "progress";
      highlights.push({
        id: `prog:${kind}:${a.id}:${latest.observationId}`,
        activityId: a.id,
        activityName: a.name,
        kind,
        headline: truncateClean(latestText, 140),
        at: latest.occurredAt,
        sources: [latest.source],
      });
    }
  }

  // Prefer grounded comparisons, outcomes, and milestones, then recency
  const rank: Record<ProgressHighlight["kind"], number> = {
    comparison: 5,
    outcome: 4,
    milestone: 3,
    resolution: 3,
    decision: 2,
    progress: 1,
  };
  return highlights
    .sort((a, b) => rank[b.kind] - rank[a.kind] || b.at.localeCompare(a.at))
    .slice(0, 6);
}

/** A. What is currently happening in my life? */
export function getCurrentLifeSnapshot(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): LifeSnapshot {
  const now = options.now || new Date();
  const hiddenHomeSet = new Set<string>(
    "hiddenFromHome" in world && Array.isArray(world.hiddenFromHome) ? world.hiddenFromHome : [],
  );
  const activities = buildActivities(world, options);
  const homeVisibleActivities = activities.filter(
    (a) =>
      !a.hiddenFromHome &&
      !hiddenHomeSet.has(a.id) &&
      !a.history.every((h) => hiddenHomeSet.has(h.noteId)),
  );

  const sortByOrderThenRelevance = (a: ActivityRecord, b: ActivityRecord) => {
    const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return b.relevanceScore - a.relevanceScore || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt);
  };

  const pinnedActivities = homeVisibleActivities
    .filter((a) => a.eligibility.tier === "pinned")
    .sort(sortByOrderThenRelevance)
    .map(toResumeSnapshot);

  const ongoingActivities = homeVisibleActivities
    .filter(
      (a) =>
        a.eligibility.tier === "ongoing" &&
        a.lifecycle !== "paused" &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded",
    )
    .sort(sortByOrderThenRelevance)
    .slice(0, 10)
    .map(toResumeSnapshot);

  const responsibilities = homeVisibleActivities
    .filter(
      (a) =>
        a.eligibility.tier === "responsibility" &&
        a.lifecycle !== "paused" &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded",
    )
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, 8)
    .map(toResumeSnapshot);

  const finiteTasks = homeVisibleActivities
    .filter(
      (a) =>
        a.eligibility.tier === "finite_task" &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded",
    )
    .slice(0, 8)
    .map(toResumeSnapshot);

  const exploring = homeVisibleActivities
    .filter((a) => a.lifecycle === "exploring" && normalizeNameToken(a.owner) === "self")
    .slice(0, 8)
    .map(toResumeSnapshot);

  const attentionItems = getAttentionItems(world, options);
  const discoveries = getPersonalDiscoveries(world, options);
  const progressHighlights = getMeaningfulProgress(world, options);
  const recentAreas = world.groups
    .slice(0, 8)
    .map((g) => ({ path: g.path, count: g.items.length, latestAt: g.at }));

  return {
    generatedAt: now.toISOString(),
    activeActivities: [...pinnedActivities, ...ongoingActivities, ...responsibilities, ...finiteTasks].slice(0, 12),
    pinnedActivities,
    ongoingActivities,
    responsibilities,
    finiteTasks,
    exploring,
    attentionItems,
    discoveries,
    progressHighlights,
    pausedCount: activities.filter((a) => a.lifecycle === "paused").length,
    archivedCount: activities.filter((a) => a.lifecycle === "archived").length,
    concludedCount: activities.filter((a) => a.lifecycle === "concluded").length,
    dormantCount: activities.filter((a) => a.lifecycle === "dormant").length,
    universeEntityCount: activities.filter((a) => a.eligibility.tier === "universe_only").length,
    pendingClarifications: world.pending.length,
    recentAreas,
  };
}

/** B. What did I recently accomplish, discover, or experience? Collapses repetitive attention-only logs. */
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
    const attentionBucket: ActivityHistoryEntry[] = [];
    for (const h of a.history) {
      if (h.occurredAt < since && h.writtenAt < since) continue;
      // Skip passive background introductions and casual interest mentions so they don't pretend to be today's events.
      if (
        h.role === "mention" &&
        !h.progress &&
        !h.outcome &&
        (isBackgroundIntroduction({ quote: h.source.quote, summary: h.summary, intent: h.intent }) ||
          ((a.nature === "interest" || a.nature === "entity") && !h.attention))
      ) {
        continue;
      }
      const isNegativeOutcome =
        h.semanticContract?.valence === "negative" ||
        /\b(rejected|rejection|didn'?t get selected|did not get selected|failed audition|not selected|turned down)\b/i.test(
          `${h.summary} ${h.outcomeSummary} ${h.source.quote}`,
        );
      let kind: RecentDevelopmentItem["kind"] = "attention_only";
      if (isNegativeOutcome) {
        kind = "experience";
      } else if (h.outcome) {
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
        attentionBucket.push(h);
        continue;
      }
      items.push({
        activityId: a.id,
        activityName: a.name,
        nature: a.nature,
        kind,
        summary: h.summary,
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

    // Collapse repeated identical attention-only entries for one activity so 50 portfolio checks become 1 clean item!
    if (attentionBucket.length > 0) {
      const latest = attentionBucket.at(-1)!;
      const totalReported = attentionBucket.reduce(
        (sum, h) => sum + (h.attentionCount ?? 1),
        0,
      );
      items.push({
        activityId: a.id,
        activityName: a.name,
        nature: a.nature,
        kind: "attention_only",
        summary:
          attentionBucket.length > 1
            ? `${latest.summary} (${totalReported} interactions across ${attentionBucket.length} notes)`
            : latest.summary,
        at: latest.occurredAt,
        writtenAt: latest.writtenAt,
        attention: true,
        attentionCount: totalReported > 1 ? totalReported : latest.attentionCount,
        collapsedCount: attentionBucket.length,
        progress: false,
        outcome: false,
        linkedTo: null,
        source: latest.source,
      });
    }
  }

  // Prioritize meaningful changes (milestones/outcomes/progress/decisions/issues) ahead of attention-only checks when close in time
  items.sort((a, b) => {
    const aMeaningful = a.kind !== "attention_only" ? 1 : 0;
    const bMeaningful = b.kind !== "attention_only" ? 1 : 0;
    if (aMeaningful !== bMeaningful) return bMeaningful - aMeaningful;
    return b.at.localeCompare(a.at);
  });

  return {
    windowDays,
    since,
    items: items.slice(0, 40),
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
    if (normalizeNameToken(a.owner) !== "self") continue;
    if (
      a.lifecycle === "paused" ||
      a.lifecycle === "archived" ||
      a.lifecycle === "concluded"
    )
      continue;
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
        summary: latest.summary,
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
        summary: latest.summary,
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
        a.eligibility.eligible &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded" &&
        a.eligibility.tier !== "finite_task",
    )
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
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
      a.readableSummary,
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
      excerpt: latest.summary,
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
          summary: h.progressSummary || h.summary,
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
          summary: h.outcomeSummary || h.summary,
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

/**
 * Compact per-activity confirmation for a newly captured note (Part 13).
 * Groups clear updates by activity and preserves ambiguous mentions as unassigned.
 */
export function summarizeNoteUpdates(
  world: ProjectedWorld,
  noteId: string,
): Array<{
  activityId: string | null;
  activityName: string;
  summary: string;
  ambiguous?: boolean;
}> {
  if (!noteId) return [];
  const activities = buildActivities(world);
  const updates: Array<{
    activityId: string | null;
    activityName: string;
    summary: string;
    ambiguous?: boolean;
  }> = [];

  for (const a of activities) {
    const entries = a.history.filter((h) => h.noteId === noteId);
    if (!entries.length) continue;
    const latest = entries.at(-1)!;
    const totalCount = entries.reduce((sum, e) => sum + (e.attentionCount ?? 1), 0);
    const contract = latest.semanticContract;

    // Grounded, specific post-capture responses for key journeys (no generic filler)
    let summary = "";
    if (contract?.prerequisiteStatus === "confirmed") {
      const pLabel = contract.prerequisiteLabel?.trim() || "Prerequisite";
      summary = contract.prerequisiteChoice
        ? `${pLabel} chosen — ${contract.prerequisiteChoice}`
        : `${pLabel} chosen`;
    } else if (latest.semantics?.reminderAction === "cancel" || isExplicitReminderCancellation(latest.source.quote || "")) {
      summary = "Reminders stopped — memory kept";
    } else if (latest.semantics?.requestedTimes && latest.semantics.requestedTimes.length > 0) {
      const prettyTimes = latest.semantics.requestedTimes.map((t) => formatSlotTime(t)).join(", ");
      summary = `Reminder times noted (${prettyTimes})`;
    } else if (
      latest.semantics?.recurrence &&
      (latest.semantics.recurrence.timesPerDay || parseTimesPerDay(latest.semantics.recurrence.frequency, latest.source.quote))
    ) {
      const freqText = formatFrequencyLabel(
        latest.semantics.recurrence.frequency,
        latest.semantics.recurrence.timesPerDay ?? parseTimesPerDay(latest.semantics.recurrence.frequency, latest.source.quote),
      );
      summary = `${freqText} · Choose reminder times`;
    } else if (a.wishFulfilled && isExplicitWishFulfilled(latest.source.quote || "")) {
      summary = `Marked done — won't resurface ${a.name}`;
    } else if (
      (a.nature === "interest" ||
        contract?.actionRequirement === "optional_possibility" ||
        latest.semantics?.kind === "aspiration" ||
        latest.semantics?.kind === "tentative_intention") &&
      !latest.semantics?.performed
    ) {
      summary = `Saved for a free evening · ${a.name}`;
    } else {
      summary = humanizeSummary(
        latest.outcomeSummary || latest.progressSummary || latest.summary || latest.source.quote,
      );
      if (entries.length === 1 && (latest.attentionCount ?? 0) >= 2 && !/\b\d+|twice|two|three|four|five\b/i.test(summary)) {
        summary = `${summary} (${latest.attentionCount}× recorded)`;
      } else if (entries.length > 1 && totalCount > 1) {
        summary = `${summary} (${totalCount} updates recorded)`;
      }
    }
    updates.push({
      activityId: a.id,
      activityName: a.name,
      summary: truncateClean(summary, 130),
    });
  }

  for (const p of world.pending || []) {
    if (p.note !== noteId) continue;
    updates.push({
      activityId: null,
      activityName: p.name || "Unassigned mention",
      summary: `Kept unassigned for clarification: “${truncateClean(p.quote, 90)}”`,
      ambiguous: true,
    });
  }

  return updates.slice(0, 6);
}
