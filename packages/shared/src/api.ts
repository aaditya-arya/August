/** The HTTP contract consumed by both Next.js and the native app. No server secrets. */
export type Period = "7" | "30" | "all";
export type Moment = {
  id: string; note_id?: string; category: string; content: string; tags?: string[];
  event_timestamp: string; created_at: string;
  memory?: { title: string } | null;
};
export type ItemsResponse = { items: Moment[] };
export type AuthConfig = { supabaseUrl: string; supabaseAnonKey: string; googleEnabled: boolean };
export type OrganizationStatus = "organized" | "saved_pending_ai" | "saved_no_ai";
export type OrganizedCaptureUpdate = {
  activityId: string | null;
  activityName: string;
  summary: string;
  ambiguous?: boolean;
};
export type NoteSubmission = {
  content: string;
  key: string;
  currentTime: string;
  timezone: string;
  skipAi?: boolean;
  hideFromHome?: boolean;
  excludeFromDiscovery?: boolean;
  preserveOnAiFailure?: boolean;
  quickCapture?: boolean;
};
export type SaveNoteResponse = {
  success: boolean;
  noteId: string;
  extractedCount: number;
  items: Moment[];
  organizationStatus?: OrganizationStatus;
  organizedUpdates?: OrganizedCaptureUpdate[];
  aiError?: string;
};
export type Insight = { title: string; meaning: string; takeaway: string; source_ids: string[] };
export type ReviewData = {
  status: "ready" | "unavailable"; message?: string; context_count: number; selected_count: number;
  review: null | {
    opening: string; focus: Insight | null; progress: Insight[]; experiences: Insight[];
    lessons: Insight[]; patterns: Insight[]; next_step: Insight | null; question: string;
  };
};
export type UniverseObservation = { id: string; name: string; kind: string; note: string; at: string; owner: string; intent: string; quote: string; options: string[] }
export type UniverseData = {
  groups: { id: string; path: string[]; items: string[]; at: string; style: string }[]
  items: { id: string; name: string; status: string; history: UniverseObservation[] }[]
  pending: UniverseObservation[]
  jobs: { state: string; note: string }[]
  links: { id: string; from: string; to: string; confirmed: boolean }[]
  lookup: boolean
  undo?: string
}

// --- Continuous Activity & Return-Experience Contracts (Stitch UI Ready) ---
export type ActivityNature =
  | "finite_task"
  | "ongoing_activity"
  | "long_term_ambition"
  | "project"
  | "interest"
  | "research"
  | "event"
  | "decision"
  | "observation"
  | "temporary_responsibility"
  | "entity";

export type ActivityLifecycle =
  | "active"
  | "exploring"
  | "paused"
  | "archived"
  | "concluded"
  | "dormant";

export type ActivityLifecycleAction = "pause" | "resume" | "archive" | "conclude";

export type UserRelation =
  | "pursuing"
  | "maintaining"
  | "using_tool"
  | "creating_artifact"
  | "referencing"
  | "exploring"
  | "experiencing"
  | "observing"
  | "other_person";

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
  sources: ActivitySourceRef[];
};

export type PersonalDiscovery = {
  id: string;
  activityId: string;
  title: string;
  kind: "older_interest" | "evolution" | "forgotten_milestone" | "connection";
  summary: string;
  why: string;
  at: string;
  sources: ActivitySourceRef[];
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
  sources: ActivitySourceRef[];
};

export type ActivitySourceRef = {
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

export type SemanticDetails = {
  kind: string;
  performed: boolean;
  durationMinutes: number | null;
  quantity: number | null;
  unit: string;
  recurrence: { frequency: string; interval: number | null; flexible: boolean; flexibilityNote: string } | null;
  schedulingRequested: boolean;
  reminderRequested: boolean;
  scheduledFor: string;
  historical: boolean | null;
  certainty: "explicit" | "inferred" | "uncertain";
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
  totalPracticeMinutes?: number;
  totals: {
    milestones: number;
    progressEvents: number;
    outcomes: number;
    decisions: number;
    effortSessions: number;
    openIssues: number;
  };
};

export type ActivitySignals = {
  attentionEvents: number;
  reportedAttentionCount: number;
  progressEvents: number;
  outcomeEvents: number;
  effortSessions?: number;
  zeroProgressSessions: number;
};

export type ActivityStateChange = {
  from: string;
  to: string;
  at: string;
  source: ActivitySourceRef;
};

export type ActivityHistoryEntry = {
  observationId: string;
  noteId: string;
  writtenAt: string;
  occurredAt: string;
  occurredDiffersFromWritten: boolean;
  day: string;
  role: string;
  eventCategory?: ProgressEventCategory;
  semantics?: SemanticDetails | null;
  semanticContract?: Record<string, unknown> | null;
  isExploratoryIntention?: boolean;
  intent: string;
  status: string;
  summary?: string;
  quickActionId?: string;
  quickActionLabel?: string;
  verificationPending?: boolean;
  resolvesVerificationOnly?: boolean;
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
  source: ActivitySourceRef;
};

export type ActivityDecision = {
  summary: string;
  reasoning: string;
  at: string;
  source: ActivitySourceRef;
};

export type QuickActionBehavior =
  | "interaction"
  | "count_increment"
  | "state_transition"
  | "observation"
  | "issue"
  | "milestone"
  | "outcome"
  | "decision"
  | "confirmation";

export type ActivityQuickAction = {
  id: string;
  label: string;
  behavior: QuickActionBehavior;
  nextState?: string;
  setsVerificationPending?: boolean;
  clearsVerificationPending?: boolean;
  incrementCounter?: boolean;
  requestOptionalNote?: boolean;
  createFollowUp?: boolean;
};

export type ActivityShortcut = {
  id: string;
  label: string;
  url: string;
};

export type WorkspaceChecklistItem = {
  id: string;
  text: string;
  done: boolean;
};

export type WorkspaceResourceItem = {
  id: string;
  label: string;
  url?: string;
  note?: string;
};

export type WorkspaceSection = {
  id: string;
  title: string;
  kind: "notes" | "checklist" | "decisions" | "problems" | "resources";
  body?: string;
  items?: WorkspaceChecklistItem[];
  resources?: WorkspaceResourceItem[];
  updatedAt: string;
};

export type WorkspaceIconMode = "auto" | "custom" | "none";

export type WorkspaceCoverTheme =
  | "sunrise"
  | "forest"
  | "dusk"
  | "linen"
  | "none"
  | "auto"
  | "art:lake"
  | "art:yoga"
  | "art:film"
  | "art:notebook"
  | "art:build"
  | "art:briefcase"
  | "art:game"
  | "art:telescope"
  | "art:photos";

export type WorkspaceVisualIdentity = {
  recommendedEmoji: string | null;
  suggestedEmojis: string[];
  outlineIcon: string;
  preferOutline: boolean;
};

export type ActivitySummary = {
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
  outlineIcon?: string;
  coverTheme?: WorkspaceCoverTheme;
  visualIdentity?: WorkspaceVisualIdentity | null;
  color?: string;
  sortOrder?: number;
  shortcuts?: ActivityShortcut[];
  quickActions: string[];
  quickActionDefs?: ActivityQuickAction[];
  suggestedQuickActions: string[];
  suggestedQuickActionDefs?: ActivityQuickAction[];
  todayActionSummary?: string | null;
  recurrencePreference?: {
    frequency: string;
    interval: number | null;
    flexible: boolean;
    flexibilityNote: string;
    timesPerDay?: number | null;
    updatedAt: string;
  } | null;
  reminderSchedule?: {
    id: string;
    activityId: string;
    activityName: string;
    status: "unconfigured" | "active" | "paused" | "paused_today" | "stopped";
    timesPerDay: number | null;
    frequencyLabel: string | null;
    slots: string[];
    timezone: string;
    channel: "web_push" | "in_app_only";
    lockScreenDetail: "minimal" | "detailed";
    quietHours: { start: string; end: string } | null;
    pausedOnDay?: string | null;
    updatedAt: string;
    changeId?: string;
  } | null;
  reminderOccurrences?: Array<{
    occurrenceKey: string;
    activityId: string;
    dateKey: string;
    slot: string;
    action: "complete" | "skip" | "snooze" | "cancel" | "delivery";
    snoozeUntilIso?: string | null;
    noteId?: string | null;
    deliveryStatus?: string;
    at: string;
    changeId?: string;
  }>;
  pinnedToDay?: boolean;
  hiddenFromDay?: boolean;
  wishFulfilled?: boolean;
  priority?: "high" | "normal" | "low" | null;
  dueAt?: string | null;
  objectiveHint?: string | null;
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
  plannedBlock?: {
    id: string;
    startIso: string;
    durationMinutes: number;
    note?: string;
    confirmedAt: string;
    cancelled?: boolean;
    externalCalendarSynced?: boolean;
  } | null;
  partialWork?: Array<{
    id: string;
    occurredAt: string;
    durationMinutes: number | null;
    detail: string;
    sourceNoteId?: string;
    sourceQuote?: string;
  }>;
  savedLinks?: Array<{
    id: string;
    label: string;
    url: string;
  }>;
  currentState: string;
  readableSummary: string;
  relevanceScore: number;
  firstMentionedAt: string;
  lastInvolvedAt: string;
  previousInvolvedAt: string | null;
  lastWrittenAt: string;
  gapDays: number | null;
  signals: ActivitySignals;
  parentId: string | null;
  childIds: string[];
  relatedEntities: string[];
  isLegacy?: boolean;
  workspaceSections?: WorkspaceSection[];
  history?: ActivityHistoryEntry[];
  unresolvedIssueCount?: number;
};

export type ActivityRecord = ActivitySummary & {
  stateChanges: ActivityStateChange[];
  milestones: ActivityHistoryEntry[];
  experiments: ActivityHistoryEntry[];
  unresolvedIssues: ActivityHistoryEntry[];
  decisions: ActivityDecision[];
  outcomes: ActivityHistoryEntry[];
  futureIntentions: ActivityHistoryEntry[];
  openQuestions: ActivityHistoryEntry[];
  resources: string[];
  workspaceSections?: WorkspaceSection[];
  history: ActivityHistoryEntry[];
  sameDayInteractionCount: Record<string, number>;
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
  outlineIcon?: string;
  coverTheme?: WorkspaceCoverTheme;
  visualIdentity?: WorkspaceVisualIdentity | null;
  color?: string;
  sortOrder?: number;
  todayActionSummary?: string | null;
  lastInvolvedAt: string;
  gapDays: number | null;
  lastSummary: string;
  unresolvedIssueCount: number;
  hasExplicitNextStep: boolean;
  plannedNext: string | null;
  quickActions: string[];
  quickActionDefs?: ActivityQuickAction[];
  sources: ActivitySourceRef[];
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
  lastDoing: { summary: string; sources: ActivitySourceRef[] } | null;
  why: { summary: string; sources: ActivitySourceRef[] } | null;
  lastAccomplished: { summary: string; at: string; sources: ActivitySourceRef[] } | null;
  notWorking: Array<{ summary: string; at: string; sources: ActivitySourceRef[] }>;
  alreadyTried: Array<{ summary: string; at: string; sources: ActivitySourceRef[] }>;
  decisions: ActivityDecision[];
  plannedNext: {
    status: "specified" | "unspecified";
    summary: string | null;
    note: string;
    sources: ActivitySourceRef[];
  };
  relevantResources: string[];
  changesSincePrevious: ActivityStateChange[];
  facts: Array<{ label: string; value: string; sources: ActivitySourceRef[] }>;
  suggestions: Array<{ origin: "suggestion"; text: string; basis: string; groundedIn: ActivitySourceRef[] }>;
  sources: ActivitySourceRef[];
};

export type ActivityDetailResponse = {
  activity: ActivityRecord;
  parent: { id: string; name: string; nature: ActivityNature; lifecycle: ActivityLifecycle } | null;
  children: Array<{
    id: string;
    name: string;
    nature: ActivityNature;
    lifecycle: ActivityLifecycle;
    currentState: string;
    readableSummary?: string;
    lastInvolvedAt: string;
    signals: ActivitySignals;
  }>;
  resumeContext: ResumeContext | null;
  progressProfile?: ActivityProgressProfile;
};

export type LifeSnapshot = {
  generatedAt: string;
  activeActivities: ResumeSnapshot[];
  pinnedActivities: ResumeSnapshot[];
  ongoingActivities: ResumeSnapshot[];
  responsibilities: ResumeSnapshot[];
  finiteTasks: ResumeSnapshot[];
  exploring: ResumeSnapshot[];
  attentionItems: AttentionItem[];
  discoveries: PersonalDiscovery[];
  progressHighlights?: ProgressHighlight[];
  pausedCount: number;
  archivedCount: number;
  concludedCount: number;
  dormantCount: number;
  universeEntityCount: number;
  pendingClarifications: number;
  recentAreas: Array<{ path: string[]; count: number; latestAt: string }>;
};

export type RecentDevelopments = {
  windowDays: number;
  since: string;
  items: Array<{
    activityId: string;
    activityName: string;
    nature: ActivityNature;
    kind: "milestone" | "progress" | "outcome" | "discovery" | "experience" | "issue" | "decision" | "attention_only";
    summary: string;
    at: string;
    writtenAt: string;
    attention: boolean;
    attentionCount: number | null;
    progress: boolean;
    outcome: boolean;
    linkedTo: string | null;
    source: ActivitySourceRef;
  }>;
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
  sources: ActivitySourceRef[];
  dismissable: true;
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
  source: ActivitySourceRef;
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
  sources: ActivitySourceRef[];
};

export type EvolutionOverview = {
  totalTracked: number;
  withTransitions: Array<{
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
  }>;
  emergingInterests: EvolutionOverview["withTransitions"];
  steadyProjects: EvolutionOverview["withTransitions"];
  concluded: EvolutionOverview["withTransitions"];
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
    sources: ActivitySourceRef[];
  }>;
  newlyResolvedPendingNoteIds: string[];
};

export type ReopenOverviewResponse = {
  snapshot: LifeSnapshot;
  developments: RecentDevelopments;
  forgotten: ForgottenIntention[];
  resume: ResumeSnapshot[];
  evolution: EvolutionOverview;
  changes: ChangesSinceResult | null;
  organization?: {
    state: "empty" | "processing" | "organized" | "failed";
    pendingCount: number;
    failedCount: number;
    staleCount?: number;
    pendingNoteIds?: string[];
    failedNoteIds?: string[];
    hasContext: boolean;
  };
  preferredName?: string;
  quietMode?: boolean;
  dismissedPrompts?: string[];
  sample?: boolean;
};

export type UniverseAction =
  | ActivityLifecycleAction
  | "rename"
  | "relocate"
  | "merge"
  | "identify"
  | "move"
  | "split"
  | "status"
  | "hide"
  | "parent"
  | "answer"
  | "lookup"
  | "link"
  | "dismiss_suggestion"
  | "restore_suggestion"
  | "pin"
  | "unpin"
  | "promote"
  | "demote"
  | "attention_state"
  | "discovery_feedback"
  | "quick_actions"
  | "quick_action_log"
  | "update_quick_action"
  | "user_pref"
  | "prereq_decision"
  | "plan_block"
  | "partial_work"
  | "activity_links"
  | "reminder_schedule"
  | "reminder_occurrence"
  | "day_pin"
  | "wish_fulfilled"
  | "dismiss_prompt"
  | "quiet_mode"
  | "undo_change"
  | "activity_meta"
  | "create_activity"
  | "description"
  | "workspace_sections"
  | "external_url"
  | "reorder"
  | "hide_from_home"
  | "exclude_discovery"
  | "retry_pending"
  | "reinterpret"
  | "reinterpret_note"
  | "undo"
  | "history"
  | "retry"
  | "research";
export type GraphData = {
  nodes: { id: string; name: string; group: string; color: string; tags: string[] }[];
  links: { source: string; target: string; weight: number; link_type: string }[];
};

export function normalizeServerUrl(value: string, allowInsecure = false) {
  const parsed = new URL(value.trim());
  if (!['https:', ...(allowInsecure ? ['http:'] : [])].includes(parsed.protocol)) {
    throw new Error(allowInsecure ? "Use an http:// or https:// server address." : "A production server must use HTTPS.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || !['', '/'].includes(parsed.pathname)) {
    throw new Error("Use the server origin only, without credentials, a path, or query parameters.");
  }
  return parsed.origin;
}

export function createAugustApi(baseUrl = "", fetcher: typeof fetch = fetch, auth?: { accessToken: () => Promise<string | null> }) {
  const origin = baseUrl.replace(/\/$/, "");
  async function request<T>(path: string, options: RequestInit = {}, timeout = 300_000): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (options.signal?.aborted) abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeout);
    try {
      let headers = options.headers;
      if (auth) {
        const token = await auth.accessToken();
        if (!token) throw new Error('Sign in to access your journal.');
        const authenticated = new Headers(headers);
        authenticated.set('Authorization', `Bearer ${token}`);
        headers = authenticated;
      }
      const response = await fetcher(`${origin}${path}`, { ...options, headers, signal: controller.signal });
      let body: unknown;
      try { body = await response.json(); }
      catch { throw new Error("The server returned an unreadable response. Please try again."); }
      if (!response.ok) {
        const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "The request could not be completed.";
        throw new Error(message);
      }
      return body as T;
    } catch (error) {
      if (controller.signal.aborted && !options.signal?.aborted) throw new Error("The server took too long to respond. Your draft is still on this device; try again.");
      throw error;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }
  return {
    authConfig: () => request<AuthConfig>('/api/auth/config', {}, 15_000),
    items: (period: Period = "7", signal?: AbortSignal) => request<ItemsResponse>(`/api/items?days=${period}`, { signal }, 30_000),
    saveNote: ({ key, ...body }: NoteSubmission) => request<SaveNoteResponse>("/api/notes", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body),
    }),
    review: (period: Period, timezone: string, refresh = false, signal?: AbortSignal) => request<ReviewData>(`/api/digest/synthesis?days=${period}&timezone=${encodeURIComponent(timezone)}${refresh ? '&refresh=1' : ''}`, { signal }),
    universe: (signal?: AbortSignal) => request<UniverseData>("/api/universe", { signal }),
    activities: (params?: { nature?: ActivityNature; lifecycle?: ActivityLifecycle; includeArchived?: boolean }, signal?: AbortSignal) => {
      const qs = new URLSearchParams({ view: "activities" });
      if (params?.nature) qs.set("nature", params.nature);
      if (params?.lifecycle) qs.set("lifecycle", params.lifecycle);
      if (params?.includeArchived) qs.set("includeArchived", "1");
      return request<{ activities: ActivitySummary[]; sample?: boolean }>(`/api/universe?${qs}`, { signal });
    },
    activityDetail: (id: string, signal?: AbortSignal) =>
      request<ActivityDetailResponse>(`/api/universe?view=activity&id=${encodeURIComponent(id)}`, { signal }),
    activityHistory: (id: string, signal?: AbortSignal) =>
      request<{ activityId: string; name: string; history: ActivityHistoryEntry[]; stateChanges: ActivityStateChange[] }>(`/api/universe?view=history&id=${encodeURIComponent(id)}`, { signal }),
    resumeContext: (id: string, signal?: AbortSignal) =>
      request<ResumeContext>(`/api/universe?view=resume&id=${encodeURIComponent(id)}`, { signal }),
    reopenOverview: (params?: { since?: string; days?: number }, signal?: AbortSignal) => {
      const qs = new URLSearchParams({ view: "overview" });
      if (params?.since) qs.set("since", params.since);
      if (params?.days) qs.set("days", String(params.days));
      return request<ReopenOverviewResponse>(`/api/universe?${qs}`, { signal });
    },
    recentDevelopments: (days = 14, signal?: AbortSignal) =>
      request<RecentDevelopments>(`/api/universe?view=developments&days=${days}`, { signal }),
    forgottenIntentions: (days = 7, signal?: AbortSignal) =>
      request<{ items: ForgottenIntention[] }>(`/api/universe?view=forgotten&days=${days}`, { signal }),
    personalMilestones: (signal?: AbortSignal) =>
      request<{ milestones: PersonalMilestone[] }>("/api/universe?view=milestones", { signal }),
    relevantMemories: (query: string, limit = 10, signal?: AbortSignal) =>
      request<{ query: string; matches: RelevantMemoryMatch[] }>(`/api/universe?view=memories&q=${encodeURIComponent(query)}&limit=${limit}`, { signal }),
    universeAction: (action: UniverseAction, target = "", value = "", signal?: AbortSignal) =>
      request<UniverseData>("/api/universe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, target, value }),
        signal,
      }),
    graph: (signal?: AbortSignal) => request<GraphData>("/api/graph", { signal }, 30_000),
  };
}
