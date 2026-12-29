import { isValidRecurringFrequency } from "./recurrence";

export const SEMANTIC_CONTRACT_VERSION = 3 as const;

export type ActionRequirement =
  | "none"
  | "optional_possibility"
  | "explicit_finite_responsibility"
  | "requested_reminder"
  | "existing_responsibility_update";

export type ContinuityMode =
  | "memory_only"
  | "temporary_circumstance"
  | "bounded_activity"
  | "ongoing_initiative"
  | "intentional_recurring_practice"
  | "recurring_monitoring"
  | "existing_activity_association";

export type ActivityIdentityMode =
  | "new_activity"
  | "existing_activity_update"
  | "contextual_association"
  | "supporting_resource"
  | "child_subject"
  | "no_workspace";

export type OutcomeValence = "positive" | "neutral" | "negative" | "unknown";

export type FollowUpMode =
  | "none"
  | "contextually_relevant_later"
  | "user_requested_reminder"
  | "pending_explicit_verification";

export type CapabilityId =
  | "memory"
  | "history"
  | "deadline"
  | "prerequisite_path"
  | "checklist"
  | "setup_tracking"
  | "external_resource"
  | "work_board"
  | "resolution"
  | "verification"
  | "application_pipeline"
  | "monitoring"
  | "intentional_practice"
  | "practice_calendar"
  | "personal_progress"
  | "notes";

export type AuthoritativeLayout =
  | "memory_only"
  | "responsibility"
  | "setup"
  | "practice"
  | "project";

export type AuthoritativePracticeSubtype =
  | "personal_habit"
  | "health_exercise"
  | "training"
  | "learning_practice";

export type PrerequisiteKind = "decision" | "artifact" | "action";
export type PrerequisiteStatus = "open" | "confirmed" | "removed" | "reopened";

export type SemanticPrerequisite = {
  id: string;
  label: string;
  kind: PrerequisiteKind;
  status: PrerequisiteStatus;
  value?: string;
  candidates?: string[];
  confirmedAt?: string;
  updatedAt?: string;
  sourceNoteId?: string;
  sourceQuote?: string;
};

export type PlannedTimeBlock = {
  id: string;
  startIso: string;
  durationMinutes: number;
  note?: string;
  confirmedAt: string;
  cancelled?: boolean;
  externalCalendarSynced?: boolean;
};

export type PartialWorkRecord = {
  id: string;
  occurredAt: string;
  durationMinutes: number | null;
  detail: string;
  sourceNoteId?: string;
  sourceQuote?: string;
};

export type SavedDestinationLink = {
  id: string;
  label: string;
  url: string;
};

/**
 * Compact per-observation v3 semantic fields produced by Gemini or user actions.
 * Every field is optional on legacy observations so older records degrade safely.
 */
export type ObservationSemanticContract = {
  version: 3;
  actionRequirement: ActionRequirement;
  continuity: ContinuityMode;
  activityIdentity: ActivityIdentityMode;
  valence: OutcomeValence;
  followUp: FollowUpMode;
  negated: boolean;
  cancelled: boolean;
  revoked: boolean;
  boundedDurationDays: number | null;
  effortEstimateMinutes: number | null;
  prerequisiteLabel: string;
  prerequisiteKind: PrerequisiteKind | null;
  prerequisiteStatus: PrerequisiteStatus | null;
  prerequisiteChoice: string;
  requiresSubmissionSeparately: boolean;
  filledOnly: boolean;
  submitted: boolean;
  partialWorkDetail: string;
  waitingOn: string;
  targetSubjectHint: string;
};

export type SemanticDiagnostic = {
  code: string;
  action: "accepted" | "rejected" | "downgraded" | "superseded";
  reason: string;
};

export type ActivityAuthorityDecision = {
  version: 3;
  source: "contract_v3" | "legacy_compat" | "user_override";
  owner: string;
  actionRequirement: ActionRequirement;
  continuity: ContinuityMode;
  activityIdentity: ActivityIdentityMode;
  followUp: FollowUpMode;
  layout: AuthoritativeLayout;
  practiceSubtype: AuthoritativePracticeSubtype | null;
  capabilities: CapabilityId[];
  homeEligible: boolean;
  workspaceEligible: boolean;
  isMemoryOnly: boolean;
  isRevokedOrCancelled: boolean;
  isCompleted: boolean;
  isHealthNeutral: boolean;
  diagnostics: SemanticDiagnostic[];
};

export const ACTION_REQUIREMENTS = new Set<ActionRequirement>([
  "none",
  "optional_possibility",
  "explicit_finite_responsibility",
  "requested_reminder",
  "existing_responsibility_update",
]);

export const CONTINUITY_MODES = new Set<ContinuityMode>([
  "memory_only",
  "temporary_circumstance",
  "bounded_activity",
  "ongoing_initiative",
  "intentional_recurring_practice",
  "recurring_monitoring",
  "existing_activity_association",
]);

export const ACTIVITY_IDENTITY_MODES = new Set<ActivityIdentityMode>([
  "new_activity",
  "existing_activity_update",
  "contextual_association",
  "supporting_resource",
  "child_subject",
  "no_workspace",
]);

export const OUTCOME_VALENCES = new Set<OutcomeValence>([
  "positive",
  "neutral",
  "negative",
  "unknown",
]);

export const FOLLOW_UP_MODES = new Set<FollowUpMode>([
  "none",
  "contextually_relevant_later",
  "user_requested_reminder",
  "pending_explicit_verification",
]);

export const PREREQUISITE_KINDS = new Set<PrerequisiteKind>(["decision", "artifact", "action"]);
export const PREREQUISITE_STATUSES = new Set<PrerequisiteStatus>([
  "open",
  "confirmed",
  "removed",
  "reopened",
]);

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeObservationContract(raw: unknown): ObservationSemanticContract | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const actionRequirement =
    typeof o.actionRequirement === "string" &&
    ACTION_REQUIREMENTS.has(o.actionRequirement as ActionRequirement)
      ? (o.actionRequirement as ActionRequirement)
      : "none";
  const continuity =
    typeof o.continuity === "string" &&
    CONTINUITY_MODES.has(o.continuity as ContinuityMode)
      ? (o.continuity as ContinuityMode)
      : "memory_only";
  const activityIdentity =
    typeof o.activityIdentity === "string" &&
    ACTIVITY_IDENTITY_MODES.has(o.activityIdentity as ActivityIdentityMode)
      ? (o.activityIdentity as ActivityIdentityMode)
      : "no_workspace";
  const valence =
    typeof o.valence === "string" && OUTCOME_VALENCES.has(o.valence as OutcomeValence)
      ? (o.valence as OutcomeValence)
      : "unknown";
  const followUp =
    typeof o.followUp === "string" && FOLLOW_UP_MODES.has(o.followUp as FollowUpMode)
      ? (o.followUp as FollowUpMode)
      : "none";

  const posNum = (v: unknown, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : null;

  return {
    version: 3,
    actionRequirement,
    continuity,
    activityIdentity,
    valence,
    followUp,
    negated: o.negated === true,
    cancelled: o.cancelled === true,
    revoked: o.revoked === true,
    boundedDurationDays: posNum(o.boundedDurationDays, 3650),
    effortEstimateMinutes: posNum(o.effortEstimateMinutes, 1440),
    prerequisiteLabel:
      typeof o.prerequisiteLabel === "string" ? o.prerequisiteLabel.trim().slice(0, 140) : "",
    prerequisiteKind:
      typeof o.prerequisiteKind === "string" &&
      PREREQUISITE_KINDS.has(o.prerequisiteKind as PrerequisiteKind)
        ? (o.prerequisiteKind as PrerequisiteKind)
        : null,
    prerequisiteStatus:
      typeof o.prerequisiteStatus === "string" &&
      PREREQUISITE_STATUSES.has(o.prerequisiteStatus as PrerequisiteStatus)
        ? (o.prerequisiteStatus as PrerequisiteStatus)
        : null,
    prerequisiteChoice:
      typeof o.prerequisiteChoice === "string" ? o.prerequisiteChoice.trim().slice(0, 140) : "",
    requiresSubmissionSeparately: o.requiresSubmissionSeparately === true,
    filledOnly: o.filledOnly === true,
    submitted: o.submitted === true,
    partialWorkDetail:
      typeof o.partialWorkDetail === "string" ? o.partialWorkDetail.trim().slice(0, 220) : "",
    waitingOn: typeof o.waitingOn === "string" ? o.waitingOn.trim().slice(0, 140) : "",
    targetSubjectHint:
      typeof o.targetSubjectHint === "string" ? o.targetSubjectHint.trim().slice(0, 120) : "",
  };
}

export type AuthorityHistoryEntry = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  role: string;
  intent?: string;
  status?: string;
  summary?: string;
  quickActionId?: string;
  quickActionLabel?: string;
  progress?: boolean;
  outcome?: boolean;
  verificationPending?: boolean;
  semantics?: {
    kind: string;
    performed: boolean;
    durationMinutes: number | null;
    quantity: number | null;
    unit: string;
    recurrence: {
      frequency: string;
      interval: number | null;
      flexible: boolean;
      flexibilityNote: string;
    } | null;
    schedulingRequested?: boolean;
    reminderRequested?: boolean;
    scheduledFor?: string;
    historical?: boolean | null;
    certainty?: string;
  } | null;
  semanticContract?: ObservationSemanticContract | Record<string, unknown> | null;
  source: {
    quote: string;
    owner: string;
  };
};

export type AuthorityActivityInput = {
  id: string;
  name: string;
  description?: string;
  kind: string;
  nature: string;
  userRelation?: string;
  owner?: string;
  lifecycle?: string;
  lifecycleSource?: "user" | "inferred";
  pinned?: boolean;
  hiddenFromHome?: boolean;
  paths: string[][];
  readableSummary?: string;
  objectiveHint?: string | null;
  priority?: "high" | "normal" | "low" | null;
  dueAt?: string | null;
  recurrencePreference?: {
    frequency: string;
    interval: number | null;
    flexible: boolean;
    flexibilityNote: string;
    updatedAt: string;
  } | null;
  eligibility?: {
    eligible: boolean;
    tier: string;
    overriddenByUser?: boolean;
  };
  workspaceSections?: Array<{
    id: string;
    title: string;
    kind: string;
    items?: Array<{ id: string; text: string; done: boolean }>;
  }>;
  history: AuthorityHistoryEntry[];
};

export type AuthorityOptions = {
  boardItems?: ReadonlyArray<{ project: string; kind?: string; state?: string }>;
  linkedTasks?: ReadonlyArray<{
    id: string;
    title: string;
    content: string;
    completed: boolean;
    due_at?: string | null;
    priority?: string;
    subtasks: Array<{ id: string; title: string; completed: boolean; completed_at?: string | null }>;
  }>;
  childCount?: number;
  explicitFlow?: string;
};

function isJournalEntry(h: AuthorityHistoryEntry): boolean {
  return !h.quickActionId && !h.quickActionLabel;
}

/**
 * Isolated legacy compatibility adapter for pre-v3 observations (reasoningVersion < 3).
 * Uses ONLY structural signals (nature, userRelation, semantics, recurrence, owner) —
 * NEVER activates practice/health capabilities from "doctor", "clinic", "clinical",
 * "prescribed", "dizziness", or broad category names!
 */
function adaptLegacySignals(activity: AuthorityActivityInput): {
  actionRequirement: ActionRequirement;
  continuity: ContinuityMode;
  activityIdentity: ActivityIdentityMode;
  followUp: FollowUpMode;
  isNegated: boolean;
  isRevoked: boolean;
  isCompleted: boolean;
  isTemporaryCourse: boolean;
  hasGroundedPracticeIntent: boolean;
  isHealthNeutral: boolean;
  diagnostics: SemanticDiagnostic[];
} {
  const diagnostics: SemanticDiagnostic[] = [];
  const journalEntries = activity.history.filter(isJournalEntry);
  const allEntries = activity.history;
  const latestJournal = journalEntries.at(-1) || allEntries.at(-1);
  const latestAny = allEntries.at(-1);
  const owner = (activity.owner || latestJournal?.source.owner || "self").toLowerCase();

  // Structural check for explicit negation/revocation/cancellation in chronological order
  let isRevoked = false;
  let isNegated = false;
  let isCompleted = activity.lifecycle === "concluded";

  for (const h of journalEntries) {
    const sem = h.semantics;
    const role = (h.role || "").toLowerCase();
    const status = (h.status || "").toLowerCase();
    if (role === "archive" || role === "conclude" || /\b(cancel|cancelled|canceled|stopped|quit|dropped|not doing|no longer)\b/.test(status)) {
      isRevoked = true;
    }
    if (role === "resume") {
      isRevoked = false;
    }
    if (
      sem?.kind === "action_performed" &&
      sem.performed === true &&
      activity.nature === "finite_task"
    ) {
      isCompleted = true;
    }
    if (role === "milestone" && activity.nature === "finite_task" && h.progress) {
      isCompleted = true;
    }
    if (/\b(not going to|won't|will not|don't want|decided not to|nahi karunga|nahi karna|skipping forever|quit)\b/i.test(h.intent || "")) {
      isNegated = true;
    }
  }

  // Non-self ownership is strictly memory-only
  if (owner !== "self" || activity.userRelation === "other_person") {
    diagnostics.push({
      code: "NON_SELF_OWNER",
      action: "downgraded",
      reason: "Subject belongs to another person; kept as memory-only.",
    });
    return {
      actionRequirement: "none",
      continuity: "memory_only",
      activityIdentity: "no_workspace",
      followUp: "none",
      isNegated,
      isRevoked,
      isCompleted,
      isTemporaryCourse: false,
      hasGroundedPracticeIntent: false,
      isHealthNeutral: false,
      diagnostics,
    };
  }

  // Bounded temporary circumstances (e.g. fever/flu/recovery/temporary medication course)
  const journalQuoteText = journalEntries.map((h) => `${h.summary || ""} ${h.source.quote || ""}`).join(" ");
  const isTemporaryMedicationOrIllness =
    (activity.nature === "observation" ||
      activity.nature === "event" ||
      activity.nature === "entity" ||
      activity.userRelation === "experiencing" ||
      activity.userRelation === "observing") &&
    !journalEntries.some((h) => h.semantics?.kind === "practice_session" && h.semantics.performed) &&
    !journalEntries.some((h) => h.semantics?.kind === "commitment" && Boolean(h.semantics.recurrence));

  // Valid recurring cadence from journal entries ONLY (erroneous quick-action taps cannot convert a non-practice into a habit!)
  const hasJournalValidRecurrence =
    !isRevoked &&
    !isNegated &&
    journalEntries.some(
      (h) =>
        Boolean(h.semantics?.recurrence) &&
        isValidRecurringFrequency(h.semantics?.recurrence?.frequency),
    );
  const hasJournalPerformedPractice =
    !isRevoked &&
    !isNegated &&
    journalEntries.some(
      (h) =>
        (h.semantics?.kind === "practice_session" || h.semantics?.kind === "partial_session") &&
        h.semantics.performed === true,
    );

  // Explicit health-routine neutrality (only meaningful if ALREADY grounded as an intentional exercise/practice!)
  const isHealthNeutral =
    activity.objectiveHint === "health_routine" ||
    (hasJournalPerformedPractice && /\b(vestibular|physio\w*|rehab\w*|physical therapy|therapeutic|mobility therapy)\b/i.test(`${activity.name} ${activity.kind}`));

  const kindLower = activity.kind.toLowerCase();
  const isExerciseOrHabitKind = /\b(exercise|habit|practice|routine|workout|training|physio\w*|rehab\w*)\b/.test(kindLower);
  const hasGroundedPracticeIntent =
    !isRevoked &&
    !isNegated &&
    !isTemporaryMedicationOrIllness &&
    activity.nature !== "finite_task" &&
    activity.nature !== "event" &&
    activity.nature !== "entity" &&
    activity.nature !== "observation" &&
    (hasJournalValidRecurrence ||
      hasJournalPerformedPractice ||
      (activity.objectiveHint === "recurring_practice" &&
        activity.userRelation !== "observing" &&
        activity.userRelation !== "experiencing" &&
        (hasJournalValidRecurrence ||
          hasJournalPerformedPractice ||
          isExerciseOrHabitKind ||
          journalEntries.some((h) => h.semantics?.kind === "commitment"))) ||
      (activity.objectiveHint === "health_routine" &&
        activity.userRelation !== "observing" &&
        activity.userRelation !== "experiencing" &&
        (hasJournalPerformedPractice ||
          hasJournalValidRecurrence ||
          (activity.nature === "ongoing_activity" && isExerciseOrHabitKind) ||
          journalEntries.some((h) => h.semantics?.kind === "commitment"))));

  // Reject ungrounded health_routine / recurring_practice hint!
  if (
    (activity.objectiveHint === "health_routine" || activity.objectiveHint === "recurring_practice") &&
    !hasGroundedPracticeIntent
  ) {
    diagnostics.push({
      code: "PRACTICE_UNGROUNDED",
      action: "rejected",
      reason: "Objective hint lacked grounded intentional practice commitment or performed exercise session.",
    });
  }

  let actionRequirement: ActionRequirement = "none";
  if (activity.nature === "finite_task" || activity.objectiveHint === "finite_responsibility") {
    actionRequirement = isCompleted || isRevoked ? "none" : "explicit_finite_responsibility";
  } else if (journalEntries.some((h) => h.semantics?.reminderRequested)) {
    actionRequirement = "requested_reminder";
  }

  let continuity: ContinuityMode = "memory_only";
  if (isRevoked || isNegated) {
    continuity = "memory_only";
    diagnostics.push({
      code: "INTENTION_REVOKED",
      action: "superseded",
      reason: "Later revocation or negation superseded earlier active continuity.",
    });
  } else if (hasGroundedPracticeIntent) {
    continuity = "intentional_recurring_practice";
  } else if (activity.objectiveHint === "monitoring" || /\b(portfolio|swing\s+trad\w*|watchlist|invest\w*)\b/i.test(`${activity.name} ${activity.kind}`)) {
    continuity = "recurring_monitoring";
  } else if (activity.nature === "finite_task" || activity.objectiveHint === "finite_responsibility") {
    continuity = "bounded_activity";
  } else if (
    activity.nature === "project" ||
    activity.nature === "ongoing_activity" ||
    activity.nature === "long_term_ambition" ||
    activity.objectiveHint === "setup_onboarding" ||
    activity.objectiveHint === "software_project" ||
    activity.objectiveHint === "creative_project" ||
    activity.objectiveHint === "job_search"
  ) {
    const excludedRelation =
      activity.userRelation === "other_person" ||
      activity.userRelation === "referencing" ||
      activity.userRelation === "using_tool";
    if (
      !excludedRelation &&
      (activity.userRelation === "pursuing" ||
        activity.userRelation === "maintaining" ||
        activity.eligibility?.eligible ||
        activity.objectiveHint === "setup_onboarding" ||
        activity.objectiveHint === "software_project" ||
        activity.objectiveHint === "creative_project" ||
        activity.objectiveHint === "job_search" ||
        activity.nature === "project")
    ) {
      continuity = "ongoing_initiative";
    }
  } else if (isTemporaryMedicationOrIllness) {
    continuity = "temporary_circumstance";
  }

  let activityIdentity: ActivityIdentityMode = "no_workspace";
  if (continuity === "ongoing_initiative" || continuity === "intentional_recurring_practice" || continuity === "recurring_monitoring") {
    activityIdentity = "new_activity";
  } else if (continuity === "bounded_activity") {
    activityIdentity = "no_workspace";
  }

  let followUp: FollowUpMode = "none";
  if (latestAny?.verificationPending) {
    followUp = "pending_explicit_verification";
  } else if (actionRequirement === "requested_reminder") {
    followUp = "user_requested_reminder";
  } else if (continuity === "bounded_activity" && !isCompleted && !isRevoked) {
    followUp = "contextually_relevant_later";
  }

  void journalQuoteText;
  return {
    actionRequirement,
    continuity,
    activityIdentity,
    followUp,
    isNegated,
    isRevoked,
    isCompleted,
    isTemporaryCourse: isTemporaryMedicationOrIllness,
    hasGroundedPracticeIntent,
    isHealthNeutral,
    diagnostics,
  };
}

/**
 * SINGLE AUTHORITATIVE SEMANTIC & CAPABILITY RESOLVER (Option B + Option C).
 * Every surface (Home, My World, Workspace Detail, Quick Actions, Progress, Journey, Review)
 * MUST consume this decision instead of running independent keyword classifiers.
 */
export function resolveActivityAuthority(
  activity: AuthorityActivityInput,
  options: AuthorityOptions = {},
): ActivityAuthorityDecision {
  const diagnostics: SemanticDiagnostic[] = [];
  const boardItems = options.boardItems || [];
  const linkedTasks = options.linkedTasks || [];
  const hasBoardItems = boardItems.some((b) => b.project === activity.id);
  const journalEntries = activity.history.filter(isJournalEntry);
  const latestJournal = journalEntries.at(-1) || activity.history.at(-1);
  const owner = (activity.owner || latestJournal?.source.owner || "self").toLowerCase();

  // Explicit user override (pin / promote / manual workflow) always has clear precedence,
  // except non-self items or explicitly demoted items.
  const userOverriddenOngoing =
    Boolean(activity.pinned) ||
    Boolean(activity.eligibility?.overriddenByUser && activity.eligibility.eligible);

  // Check for v3 structured semantic contract on journal observations
  const v3Entries = journalEntries
    .map((entry) => ({
      entry,
      contract: sanitizeObservationContract(entry.semanticContract),
    }))
    .filter((item): item is { entry: AuthorityHistoryEntry; contract: ObservationSemanticContract } =>
      Boolean(item.contract && item.contract.version === 3),
    );
  const hasV3 = v3Entries.length > 0;

  let actionRequirement: ActionRequirement;
  let continuity: ContinuityMode;
  let followUp: FollowUpMode;
  let isRevokedOrCancelled = false;
  let isCompleted = activity.lifecycle === "concluded";
  let isHealthNeutral = false;
  let source: ActivityAuthorityDecision["source"] = hasV3 ? "contract_v3" : "legacy_compat";

  if (hasV3) {
    // Chronologically fold v3 observations so later updates, completions, and revocations supersede stale state
    const firstV3 = v3Entries[0].contract;
    actionRequirement = firstV3.actionRequirement;
    continuity = firstV3.continuity;
    followUp = firstV3.followUp;

    let hasBoundedCourse = false;
    let hasGroundedPractice = false;
    let activeNegation = false;
    let hasOpenFinite = actionRequirement === "explicit_finite_responsibility";

    for (const { entry, contract: c } of v3Entries) {
      const sem = entry.semantics;

      if (c.boundedDurationDays !== null) hasBoundedCourse = true;
      if (c.negated) activeNegation = true;
      if (c.revoked || c.cancelled) {
        isRevokedOrCancelled = true;
        activeNegation = true;
        hasGroundedPractice = false;
        continuity = "memory_only";
        actionRequirement = "none";
        followUp = "none";
        diagnostics.push({
          code: c.cancelled ? "INTENTION_CANCELLED" : "INTENTION_REVOKED",
          action: "superseded",
          reason: "Explicit later cancellation/revocation superseded earlier active state.",
        });
        continue;
      }

      if (entry.role === "resume") {
        isRevokedOrCancelled = false;
        activeNegation = false;
      }

      // Check completion of finite responsibility (respecting partial work and filled vs submitted!)
      const isPartialWorkUpdate =
        Boolean(c.partialWorkDetail?.trim()) || sem?.kind === "partial_session";
      if (
        !isPartialWorkUpdate &&
        ((sem?.kind === "action_performed" && sem.performed) ||
          c.submitted ||
          (c.filledOnly && !c.requiresSubmissionSeparately) ||
          entry.role === "conclude")
      ) {
        if (hasOpenFinite || activity.nature === "finite_task") {
          if (c.requiresSubmissionSeparately && c.filledOnly && !c.submitted) {
            // Filled, but explicit submission still remains
            isCompleted = false;
          } else {
            isCompleted = true;
            actionRequirement = "none";
            followUp = "none";
          }
        }
      }

      if (c.actionRequirement === "explicit_finite_responsibility" && !isCompleted && !isRevokedOrCancelled) {
        actionRequirement = "explicit_finite_responsibility";
        hasOpenFinite = true;
      } else if (c.actionRequirement === "requested_reminder" && !isRevokedOrCancelled) {
        actionRequirement = "requested_reminder";
      }

      if (c.continuity !== "existing_activity_association" && !isRevokedOrCancelled) {
        // Never let a later minor observation overwrite a bounded finite task with practice
        if (!(hasOpenFinite && c.continuity === "intentional_recurring_practice")) {
          continuity = c.continuity;
        }
      }

      if (c.followUp !== "none" && !isCompleted && !isRevokedOrCancelled) {
        followUp = c.followUp;
      }

      const validRec =
        Boolean(sem?.recurrence) && isValidRecurringFrequency(sem?.recurrence?.frequency);
      const performedPractice =
        (sem?.kind === "practice_session" || sem?.kind === "partial_session") &&
        sem.performed === true;

      if (
        !c.negated &&
        !c.cancelled &&
        !c.revoked &&
        c.continuity === "intentional_recurring_practice" &&
        !hasBoundedCourse &&
        (validRec || performedPractice || sem?.kind === "commitment")
      ) {
        hasGroundedPractice = true;
      }
    }

    // SEMANTIC CONFLICT RESOLUTION (Section 5)
    // 1. Non-self ownership -> strictly memory-only
    if (owner !== "self" || activity.userRelation === "other_person") {
      continuity = "memory_only";
      actionRequirement = "none";
      followUp = "none";
      hasGroundedPractice = false;
      diagnostics.push({
        code: "NON_SELF_OWNER",
        action: "downgraded",
        reason: "Non-user-owned subject cannot become user responsibility or routine.",
      });
    }

    // 2. Temporary circumstance or bounded medication course NEVER activates practice calendar!
    if (continuity === "temporary_circumstance" || (hasBoundedCourse && activity.objectiveHint === "health_routine")) {
      if (hasGroundedPractice || activity.objectiveHint === "health_routine") {
        diagnostics.push({
          code: "TEMPORARY_CIRCUMSTANCE_NO_PRACTICE",
          action: "rejected",
          reason: "Temporary circumstance or bounded medication course cannot activate practice tracking.",
        });
      }
      hasGroundedPractice = false;
      if (continuity === "intentional_recurring_practice") {
        continuity = "temporary_circumstance";
      }
    }

    // 3. Ungrounded objectiveHint=health_routine / recurring_practice conflict check
    if (
      (activity.objectiveHint === "health_routine" || activity.objectiveHint === "recurring_practice") &&
      !hasGroundedPractice
    ) {
      diagnostics.push({
        code: "PRACTICE_UNGROUNDED",
        action: "rejected",
        reason: "High-level objective hint contradicted by missing intentional practice/exercise evidence.",
      });
      if (continuity === "intentional_recurring_practice") {
        continuity = "memory_only";
      }
    }

    // 4. Negated practice never activates routine
    if (activeNegation && continuity === "intentional_recurring_practice") {
      continuity = "memory_only";
      hasGroundedPractice = false;
      diagnostics.push({
        code: "NEGATED_PRACTICE_REJECTED",
        action: "rejected",
        reason: "Negated or declined practice cannot become an active routine.",
      });
    }

    isHealthNeutral =
      hasGroundedPractice && activity.objectiveHint === "health_routine";
  } else {
    const legacy = adaptLegacySignals(activity);
    actionRequirement = legacy.actionRequirement;
    continuity = legacy.continuity;
    followUp = legacy.followUp;
    isRevokedOrCancelled = legacy.isRevoked || legacy.isNegated;
    isCompleted = legacy.isCompleted;
    isHealthNeutral = legacy.isHealthNeutral;
    diagnostics.push(...legacy.diagnostics);
  }

  // Linked completed task also concludes a finite responsibility cleanly
  if (
    (continuity === "bounded_activity" || actionRequirement === "explicit_finite_responsibility") &&
    linkedTasks.length > 0 &&
    linkedTasks.every((t) => t.completed)
  ) {
    isCompleted = true;
  }

  // Check if any prerequisites exist in history (for finite responsibilities / goals)
  const hasPrerequisiteEvidence = activity.history.some(
    (h) => Boolean(sanitizeObservationContract(h.semanticContract)?.prerequisiteLabel?.trim()),
  );

  // Explicit user override (pin / manual promotion) can promote an otherwise memory-only item
  if (
    userOverriddenOngoing &&
    (continuity === "memory_only" || continuity === "temporary_circumstance") &&
    owner === "self" &&
    !isRevokedOrCancelled
  ) {
    source = "user_override";
    continuity = "ongoing_initiative";
  }

  // =========================================================================
  // AUTHORITATIVE LAYOUT & CAPABILITY SELECTION (Single Source of Truth!)
  // =========================================================================

  // 1. MEMORY-ONLY INVARIANT (Section 1, 5, 7)
  // Temporary circumstances (illness, doctor visits, bounded medication courses) stay memory_only
  // unless the user explicitly requested a reminder or manually promoted them.
  const isMemoryOnly =
    owner !== "self" ||
    activity.userRelation === "other_person" ||
    (!hasBoardItems &&
      !userOverriddenOngoing &&
      ((continuity === "temporary_circumstance" &&
        actionRequirement !== "requested_reminder" &&
        followUp !== "user_requested_reminder") ||
        (continuity === "memory_only" &&
          actionRequirement !== "explicit_finite_responsibility" &&
          actionRequirement !== "requested_reminder")));

  if (isMemoryOnly) {
    return {
      version: 3,
      source,
      owner,
      actionRequirement: "none",
      continuity: continuity === "temporary_circumstance" ? "temporary_circumstance" : "memory_only",
      activityIdentity: "no_workspace",
      followUp: "none",
      layout: "memory_only",
      practiceSubtype: null,
      capabilities: ["memory", "history"],
      homeEligible: false,
      workspaceEligible: false,
      isMemoryOnly: true,
      isRevokedOrCancelled,
      isCompleted,
      isHealthNeutral: false,
      diagnostics,
    };
  }

  // 2. EXPLICIT FINITE RESPONSIBILITY / BOUNDED GOAL (e.g. form, renewal, fee, permit)
  // Grounded intentional recurring practices (e.g. calligraphy 3x/week) take precedence even if a model
  // also emitted actionRequirement='explicit_finite_responsibility'.
  const isGroundedRecurringPractice =
    continuity === "intentional_recurring_practice" &&
    !isRevokedOrCancelled &&
    activity.nature !== "finite_task";

  if (
    !isGroundedRecurringPractice &&
    (continuity === "bounded_activity" ||
      actionRequirement === "explicit_finite_responsibility" ||
      activity.nature === "finite_task" ||
      activity.objectiveHint === "finite_responsibility") &&
    activity.objectiveHint !== "setup_onboarding" &&
    !hasBoardItems
  ) {
    const caps: CapabilityId[] = ["memory", "history", "resolution", "notes"];
    if (activity.dueAt || linkedTasks.some((t) => Boolean(t.due_at))) caps.push("deadline");
    if (hasPrerequisiteEvidence) caps.push("prerequisite_path");
    caps.push("external_resource");
    return {
      version: 3,
      source,
      owner,
      actionRequirement: isCompleted ? "none" : actionRequirement,
      continuity: "bounded_activity",
      activityIdentity: "no_workspace",
      followUp: isCompleted ? "none" : followUp,
      layout: "responsibility",
      practiceSubtype: null,
      capabilities: caps,
      homeEligible: !isCompleted && !isRevokedOrCancelled && !activity.hiddenFromHome,
      workspaceEligible: false, // Valid detail page WITHOUT cluttering long-lived Workspaces!
      isMemoryOnly: false,
      isRevokedOrCancelled,
      isCompleted,
      isHealthNeutral: false,
      diagnostics,
    };
  }

  // 3. INTENTIONAL RECURRING PRACTICE (Strictly gated — NEVER triggered by doctor/clinic/medication/finite tasks!)
  if (
    continuity === "intentional_recurring_practice" &&
    !hasBoardItems &&
    options.explicitFlow !== "Software" &&
    options.explicitFlow !== "Career" &&
    options.explicitFlow !== "Markets" &&
    options.explicitFlow !== "Competition" &&
    options.explicitFlow !== "Movies"
  ) {
    const subtype: AuthoritativePracticeSubtype = isHealthNeutral
      ? "health_exercise"
      : activity.objectiveHint === "learning"
        ? "learning_practice"
        : /\b(gym|strength|lifting|calisthenics|marathon|cardio|workout)\b/i.test(`${activity.name} ${activity.kind}`)
          ? "training"
          : "personal_habit";

    const caps: CapabilityId[] = [
      "memory",
      "history",
      "intentional_practice",
      "practice_calendar",
      "personal_progress",
      "notes",
    ];
    return {
      version: 3,
      source,
      owner,
      actionRequirement,
      continuity: "intentional_recurring_practice",
      activityIdentity: "new_activity",
      followUp,
      layout: "practice",
      practiceSubtype: subtype,
      capabilities: caps,
      homeEligible: !activity.hiddenFromHome && activity.lifecycle !== "paused" && activity.lifecycle !== "archived" && activity.lifecycle !== "concluded",
      workspaceEligible: true,
      isMemoryOnly: false,
      isRevokedOrCancelled,
      isCompleted,
      isHealthNeutral,
      diagnostics,
    };
  }

  // 4. SETUP / ONBOARDING TRACKING (e.g. account/profile/store/merchant setup — generalized, NO brand hardcoding!)
  const hasMultiStepSetupTasks =
    linkedTasks.reduce((sum, t) => sum + t.subtasks.length, 0) >= 2 &&
    linkedTasks.some((t) =>
      /\b(profile|setup|set\s+up|verify|account|merchant|store|onboard|kyc|showcase)\b/i.test(
        `${t.title} ${t.subtasks.map((s) => s.title).join(" ")}`,
      ),
    );
  const isSetup =
    activity.objectiveHint === "setup_onboarding" ||
    hasMultiStepSetupTasks ||
    (/\b(profile\s+setup|account\s+setup|store\s+setup|merchant\s+setup|onboarding|setting\s+up\s+(?:my\s+|a\s+)?(?:\w+\s+){0,2}(?:profile|account|store))\b/i.test(
      `${activity.name} ${activity.description || ""}`,
    ) &&
      activity.objectiveHint !== "job_search");

  if (isSetup && activity.objectiveHint !== "job_search") {
    const caps: CapabilityId[] = [
      "memory",
      "history",
      "setup_tracking",
      "checklist",
      "verification",
      "external_resource",
      "personal_progress",
      "notes",
    ];
    return {
      version: 3,
      source,
      owner,
      actionRequirement,
      continuity: "ongoing_initiative",
      activityIdentity: "new_activity",
      followUp,
      layout: "setup",
      practiceSubtype: null,
      capabilities: caps,
      homeEligible: !activity.hiddenFromHome && activity.lifecycle !== "paused" && activity.lifecycle !== "archived" && activity.lifecycle !== "concluded",
      workspaceEligible: true,
      isMemoryOnly: false,
      isRevokedOrCancelled,
      isCompleted,
      isHealthNeutral: false,
      diagnostics,
    };
  }

  // 5. ONGOING INITIATIVES & MONITORING (Software, Job Search, Creative, Research, Markets, General)
  const caps: CapabilityId[] = ["memory", "history", "external_resource", "notes"];
  const kindNorm = activity.kind.toLowerCase();
  const pathWords = activity.paths.flat().map((p) => p.toLowerCase());
  const isLegacyJobSearch =
    (kindNorm === "career" || kindNorm === "job search" || kindNorm === "job hunt") &&
    !isSetup &&
    (activity.history.some((h) => /\b(application|applications|interview|interviews|offer|offers)\b/i.test(`${h.semantics?.unit || ""} ${h.summary || ""}`)) ||
      /\b(job\s+search|job\s+hunt|full-time\s+job)\b/i.test(activity.name));
  const isLegacySoftwareOrComp =
    !isSetup &&
    (pathWords.some((p) => p === "software" || p === "competitions" || p === "competition") ||
      (activity.nature === "project" &&
        /\b(software|os|operating system|app|webapp|codebase|desktop)\b/i.test(
          `${activity.kind} ${activity.description || ""} ${activity.history.slice(-3).map((h) => h.summary || h.source.quote || "").join(" ")}`,
        )));

  if (
    activity.objectiveHint === "job_search" ||
    options.explicitFlow === "Career" ||
    isLegacyJobSearch ||
    boardItems.some((b) => b.project === activity.id && ["Application", "Interview", "Offer", "Opportunity"].includes(b.kind || ""))
  ) {
    caps.push("application_pipeline", "personal_progress");
  } else if (continuity === "recurring_monitoring" || activity.objectiveHint === "monitoring" || options.explicitFlow === "Markets") {
    caps.push("monitoring");
  } else if (
    activity.objectiveHint === "software_project" ||
    hasBoardItems ||
    options.explicitFlow === "Software" ||
    options.explicitFlow === "Competition" ||
    isLegacySoftwareOrComp
  ) {
    caps.push("work_board", "verification", "personal_progress");
  } else {
    caps.push("personal_progress");
  }

  return {
    version: 3,
    source,
    owner,
    actionRequirement,
    continuity: continuity === "recurring_monitoring" ? "recurring_monitoring" : "ongoing_initiative",
    activityIdentity: "new_activity",
    followUp,
    layout: "project",
    practiceSubtype: null,
    capabilities: caps,
    homeEligible: !activity.hiddenFromHome && activity.lifecycle !== "paused" && activity.lifecycle !== "archived" && activity.lifecycle !== "concluded",
    workspaceEligible: true,
    isMemoryOnly: false,
    isRevokedOrCancelled,
    isCompleted,
    isHealthNeutral: false,
    diagnostics,
  };
}
