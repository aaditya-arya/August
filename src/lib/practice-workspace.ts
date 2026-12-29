import type { WorkspaceCoverTheme } from "./workspace-identity";
import { isValidRecurringFrequency } from "./recurrence";

export type DailyPracticeStatus =
  | "practised"
  | "partial"
  | "rest"
  | "not_done"
  | "later"
  | "pending";

export type DailyPracticeState = {
  dateKey: string;
  status: DailyPracticeStatus;
  sessionCount: number;
  totalMinutes: number;
  reason: string | null;
  note: string | null;
  observationId: string | null;
  noteId: string | null;
  isHealthRoutine: boolean;
  metaphor: PracticeMetaphor;
};

export type PracticeHistoryInput = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  role: string;
  summary?: string;
  quickActionId?: string;
  quickActionLabel?: string;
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
  } | null;
  source: {
    quote: string;
    owner: string;
  };
};

export type PracticeActivityInput = {
  id: string;
  name: string;
  description?: string;
  kind: string;
  nature: string;
  paths: string[][];
  readableSummary: string;
  firstMentionedAt: string;
  recurrencePreference?: {
    frequency: string;
    interval: number | null;
    flexible: boolean;
    flexibilityNote: string;
    updatedAt: string;
  } | null;
  priority?: "high" | "normal" | "low" | null;
  dueAt?: string | null;
  objectiveHint?: string | null;
  history: PracticeHistoryInput[];
};

export type PracticeStage =
  | "commitment_only"
  | "first_session"
  | "repeated"
  | "established";

export type PracticeSubtype =
  | "personal_habit"
  | "health_exercise"
  | "training"
  | "learning_practice";

export type PracticeDayStatus =
  | "practised"
  | "partial"
  | "rest"
  | "not_done"
  | "later"
  | "empty"
  | "future";

export type PracticeMetaphor = {
  key: "lotus" | "spiral" | "flame" | "spark" | "sprout";
  subtype: PracticeSubtype;
  bloomSymbol: string;
  partialSymbol: string;
  restSymbol: string;
  notDoneSymbol: string;
  laterSymbol: string;
  promptTitle: string;
  practisedLabel: string;
  completedHeading: string;
  restLabel: string;
  notTodayLabel: string;
  laterLabel: string;
  unitVerb: string;
  defaultCover: WorkspaceCoverTheme;
  isHealthRoutine: boolean;
};

export type PracticeSessionItem = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  dayKey: string;
  durationMinutes: number | null;
  note: string;
  quote: string;
  isPartial: boolean;
  isJournalDerived: boolean;
};

export type PracticeNonCompletionItem = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  kind: "rest" | "not_done" | "later";
  reason: string;
  note: string;
  quote: string;
};

export type PracticeDayCell = {
  dateKey: string;
  weekdayShort: string;
  weekdayFull: string;
  dayNumber: number;
  isToday: boolean;
  isFuture: boolean;
  status: PracticeDayStatus;
  sessionCount: number;
  totalMinutes: number;
  sessions: PracticeSessionItem[];
  restEntries: PracticeNonCompletionItem[];
  notDoneEntries: PracticeNonCompletionItem[];
  laterEntries: PracticeNonCompletionItem[];
  reflections: Array<{
    observationId: string;
    occurredAt: string;
    summary: string;
    quote: string;
  }>;
};

export type PracticeMilestone = {
  id: string;
  symbol: string;
  title: string;
  meaning: string;
  earnedAt: string;
};

export type PracticeEvolution = {
  opening: string;
  summary: string;
  durationComparison: string | null;
  originalQuote: string | null;
  originalDate: string | null;
};

export type PracticePatternNotice = {
  kind: "forgot_pattern";
  count: number;
  headline: string;
  suggestion: string;
};

export type PracticeHistoryItem = {
  id: string;
  noteId: string;
  occurredAt: string;
  dayKey: string;
  kind: "commitment" | "session" | "partial" | "rest" | "not_done" | "later" | "decision" | "reflection" | "return";
  title: string;
  detail: string | null;
  durationMinutes: number | null;
  quote: string | null;
  showQuoteToggle: boolean;
};

export type PracticeGardenModel = {
  stage: PracticeStage;
  subtype: PracticeSubtype;
  metaphor: PracticeMetaphor;
  intention: {
    subtitle: string;
    frequencyLabel: string | null;
    originalQuote: string | null;
    originalDate: string | null;
  };
  todayKey: string;
  todayStatus: PracticeDayStatus;
  practisedToday: boolean;
  partialToday: boolean;
  restedToday: boolean;
  notDoneToday: boolean;
  laterToday: boolean;
  todaySessionCount: number;
  todayReason: string | null;
  todayObservationId: string | null;
  todayNoteId: string | null;
  weekCells: PracticeDayCell[];
  monthLabel: string;
  monthYear: number;
  monthIndex: number; // 0-11
  monthLeadingEmpty: number;
  monthCells: PracticeDayCell[];
  totalSessions: number;
  distinctPracticeDays: number;
  totalKnownMinutes: number;
  sessionsWithKnownDuration: number;
  weekPracticeDays: number;
  monthPracticeDays: number;
  reasonCounts: Record<string, number>;
  firstSessionAt: string | null;
  latestSessionAt: string | null;
  gapDaysSinceLastPractice: number | null;
  returnCount: number;
  isReturningAfterAbsence: boolean;
  welcomeBackMessage: string | null;
  weeklyRhythmLine: string | null;
  patternNotice: PracticePatternNotice | null;
  milestones: PracticeMilestone[];
  evolution: PracticeEvolution | null;
  history: PracticeHistoryItem[];
};

export const SKIP_REASON_OPTIONS = [
  "Forgot",
  "Busy",
  "Didn't feel like it",
  "Rest day",
  "Other",
] as const;

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_FULL = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatLocalDateKey(isoOrDate: string | Date, timezone: string): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(date.getTime())) {
    return typeof isoOrDate === "string" ? isoOrDate.slice(0, 10) : "1970-01-01";
  }
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split("-").map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

function toDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysToKey(dateKey: string, delta: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return toDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function diffDateKeys(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/** Monday = 0, Tuesday = 1, ..., Sunday = 6 */
function mondayIndex(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 ? 6 : dow - 1;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function isPerformedPracticeEntry(entry: PracticeHistoryInput): boolean {
  if (entry.source.owner && entry.source.owner.toLowerCase() !== "self") return false;
  if (entry.semantics) {
    return (
      (entry.semantics.kind === "practice_session" || entry.semantics.kind === "partial_session") &&
      entry.semantics.performed === true
    );
  }
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(i practised|i practiced|completed session|practiced|practised|i trained|log session|logged session|partial session)\b/.test(qa);
}

function isPartialPracticeEntry(entry: PracticeHistoryInput): boolean {
  if (entry.semantics?.kind === "partial_session") return true;
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(partial|partly)\b/.test(qa);
}

function isDeferredLaterEntry(entry: PracticeHistoryInput): boolean {
  if (entry.semantics?.kind === "deferred_today") return true;
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(check in later|deferred today|later today|^later$)\b/.test(qa);
}

function isNotDoneEntry(entry: PracticeHistoryInput): boolean {
  if (entry.semantics?.kind === "not_performed") return true;
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(not today|did not practise|didn'?t do it|not performed)\b/.test(qa);
}

function isIntentionalRestEntry(entry: PracticeHistoryInput): boolean {
  if (entry.semantics?.kind === "skipped") return true;
  if (isNotDoneEntry(entry) || isDeferredLaterEntry(entry)) return false;
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(rest day|rest|intentional rest|skipped)\b/.test(qa);
}

function isQuickActionEntry(entry: PracticeHistoryInput): boolean {
  return Boolean(entry.quickActionId || entry.quickActionLabel);
}

function extractNoteDetailFromEntry(entry: PracticeHistoryInput): string {
  const raw = (entry.summary || "").trim();
  const dashIdx = raw.indexOf("—");
  if (dashIdx >= 0) {
    return raw.slice(dashIdx + 1).trim();
  }
  if (!isQuickActionEntry(entry) && entry.summary && entry.summary.trim()) {
    return entry.summary.trim();
  }
  return "";
}

function extractReasonFromNonCompletion(entry: PracticeHistoryInput): string {
  const detail = extractNoteDetailFromEntry(entry);
  if (detail) {
    const firstPart = detail.split("·")[0].trim();
    if (/^(forgot|busy|didn'?t feel like it|rest day|other)$/i.test(firstPart)) {
      return firstPart;
    }
    if (firstPart.length > 0 && firstPart.length <= 40) {
      return firstPart;
    }
  }
  const combined = `${entry.summary || ""} ${entry.source.quote || ""}`;
  const match = /\b(forgot|busy|didn'?t feel like it|rest day)\b/i.exec(combined);
  if (match) {
    const raw = match[1].toLowerCase();
    if (raw === "forgot") return "Forgot";
    if (raw === "busy") return "Busy";
    if (raw.startsWith("didn")) return "Didn't feel like it";
    if (raw === "rest day") return "Rest day";
  }
  return "";
}

function isHealthExerciseText(text: string): boolean {
  return /\b(vestibular|physio\w*|rehab\w*|physical therapy|balance exercise|eye exercise|neck exercise|posture exercise|prescribed|doctor|clinic\w*|recovery exercise|vertigo|dizziness|bppv|mobility therapy|therapeutic)\b/i.test(
    text,
  );
}

/**
 * Single source of truth for an activity's daily practice state on a given local date.
 * Used identically by Home, My World, and PracticeWorkspace so today's check-in state
 * NEVER contradicts itself across views or reloads.
 */
export function resolveDailyPracticeState(
  activity: Pick<
    PracticeActivityInput,
    "name" | "kind" | "paths" | "description" | "history"
  >,
  options: { now?: Date; timezone?: string; dateKey?: string } = {},
): DailyPracticeState {
  const now = options.now || new Date();
  const timezone = options.timezone || "UTC";
  const targetKey = options.dateKey || formatLocalDateKey(now, timezone);
  const metaphor = selectPracticeMetaphor(activity);

  const dayEntries = activity.history
    .filter((entry) => formatLocalDateKey(entry.occurredAt, timezone) === targetKey)
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  let sessionCount = 0;
  let totalMinutes = 0;
  let hasFullSession = false;
  let hasPartialSession = false;
  let latestSessionEntry: PracticeHistoryInput | null = null;
  let latestNonCompletion: {
    status: "rest" | "not_done" | "later";
    entry: PracticeHistoryInput;
    reason: string | null;
    note: string | null;
  } | null = null;

  for (const entry of dayEntries) {
    if (isPerformedPracticeEntry(entry)) {
      const qty =
        entry.semantics?.unit === "sessions" &&
        entry.semantics.quantity &&
        entry.semantics.quantity > 0
          ? Math.round(entry.semantics.quantity)
          : 1;
      sessionCount += qty;
      if (typeof entry.semantics?.durationMinutes === "number" && entry.semantics.durationMinutes > 0) {
        totalMinutes += Math.round(entry.semantics.durationMinutes);
      }
      if (isPartialPracticeEntry(entry)) {
        hasPartialSession = true;
      } else {
        hasFullSession = true;
      }
      latestSessionEntry = entry;
    } else if (isDeferredLaterEntry(entry)) {
      latestNonCompletion = {
        status: "later",
        entry,
        reason: null,
        note: extractNoteDetailFromEntry(entry) || null,
      };
    } else if (isNotDoneEntry(entry)) {
      const reason = extractReasonFromNonCompletion(entry) || null;
      latestNonCompletion = {
        status: "not_done",
        entry,
        reason,
        note: extractNoteDetailFromEntry(entry) || null,
      };
    } else if (isIntentionalRestEntry(entry)) {
      latestNonCompletion = {
        status: "rest",
        entry,
        reason: "Rest day",
        note: extractNoteDetailFromEntry(entry) || null,
      };
    }
  }

  if (hasFullSession || hasPartialSession) {
    return {
      dateKey: targetKey,
      status: hasFullSession ? "practised" : "partial",
      sessionCount,
      totalMinutes,
      reason: null,
      note: latestSessionEntry ? extractNoteDetailFromEntry(latestSessionEntry) || null : null,
      observationId: latestSessionEntry?.observationId || null,
      noteId: latestSessionEntry?.noteId || null,
      isHealthRoutine: metaphor.isHealthRoutine,
      metaphor,
    };
  }

  if (latestNonCompletion) {
    return {
      dateKey: targetKey,
      status: latestNonCompletion.status,
      sessionCount: 0,
      totalMinutes: 0,
      reason: latestNonCompletion.reason,
      note: latestNonCompletion.note,
      observationId: latestNonCompletion.entry.observationId,
      noteId: latestNonCompletion.entry.noteId,
      isHealthRoutine: metaphor.isHealthRoutine,
      metaphor,
    };
  }

  return {
    dateKey: targetKey,
    status: "pending",
    sessionCount: 0,
    totalMinutes: 0,
    reason: null,
    note: null,
    observationId: null,
    noteId: null,
    isHealthRoutine: metaphor.isHealthRoutine,
    metaphor,
  };
}

/**
 * Dynamically determines whether an activity should render as a recurring-practice
 * workspace based on explicit recurring evidence — NEVER for finite tasks, one-time
 * forms/deadlines, purchases, or bare nouns without practice evidence.
 */
export function isRecurringPracticeActivity(
  activity: Pick<
    PracticeActivityInput,
    | "id"
    | "name"
    | "kind"
    | "nature"
    | "paths"
    | "description"
    | "recurrencePreference"
    | "objectiveHint"
    | "history"
  >,
  boardItems: ReadonlyArray<{ project: string; kind?: string }> = [],
  explicitFlow?: string,
): boolean {
  if (
    explicitFlow &&
    ["Software", "Career", "Markets", "Competition", "Movies"].includes(explicitFlow)
  ) {
    return false;
  }

  // Incompatible conditions: finite responsibilities, one-off events, entities, purchases,
  // or creative/software/setup projects NEVER become daily practice trackers.
  if (
    activity.nature === "finite_task" ||
    activity.nature === "event" ||
    activity.nature === "entity" ||
    activity.objectiveHint === "finite_responsibility" ||
    activity.objectiveHint === "experience_or_purchase" ||
    activity.objectiveHint === "setup_onboarding" ||
    activity.objectiveHint === "job_search" ||
    activity.objectiveHint === "software_project" ||
    activity.objectiveHint === "creative_project" ||
    activity.objectiveHint === "monitoring"
  ) {
    return false;
  }

  const hasProjectBoardItems = boardItems.some((item) => item.project === activity.id);
  if (hasProjectBoardItems) return false;

  const text = [
    activity.name,
    activity.kind,
    activity.description || "",
    ...activity.paths.flat(),
  ]
    .join(" ")
    .toLowerCase();

  const isIncompatibleDomain =
    /\b(profile\s+setup|account\s+setup|onboarding|software|operating\s+system|linux|desktop|webapp|app\b|api\b|backend|frontend|github|repo\b|job\s*hunt|job\s*search|career|application\s+form|project\s+form|passport|driving\s+licen[cs]e|university\s+fees?|scholarship|interview|intern\w*|trading|portfolio|invest\w*|stock|equity|commodit\w*|competition|hackathon|clinical\s+trial|b\.?tech|youtube\s+channel|podcast\s+channel)\b/.test(
      text,
    );
  if (isIncompatibleDomain) return false;

  // Explicit runtime AI objective hint for recurring practice or health routine
  if (
    activity.objectiveHint === "recurring_practice" ||
    activity.objectiveHint === "health_routine"
  ) {
    return true;
  }

  // Validated repeated cadence (strictly excludes "once", "one-time", "ongoing")
  if (
    activity.recurrencePreference &&
    isValidRecurringFrequency(activity.recurrencePreference.frequency)
  ) {
    return true;
  }

  // Actual recorded practice / check-in events (only when not a finite task!)
  if (
    activity.history.some(
      (h) =>
        isPerformedPracticeEntry(h) ||
        isIntentionalRestEntry(h) ||
        isNotDoneEntry(h) ||
        isDeferredLaterEntry(h),
    )
  ) {
    return true;
  }

  if (explicitFlow === "Fitness") return true;

  // Explicit therapeutic/health routine or personal habit/exercise commitment (NOT bare nouns like "guitar")
  const isExplicitHabitOrHealth =
    isHealthExerciseText(text) ||
    /\b(yoga|meditat\w*|mindful\w*|pranayama|breathwork|stretch\w*|workout|calisthenics|gym\s+routine|daily\s+habit|morning\s+routine|evening\s+routine|practis(?:e|ing)\s+\w+|practic(?:e|ing)\s+\w+)\b/.test(
      text,
    );
  if (isExplicitHabitOrHealth && activity.nature !== "observation") {
    return true;
  }

  return false;
}

/**
 * Selects a calm, activity-specific visual growth metaphor and phrasing.
 * Health/rehab exercises (e.g. vestibular exercises) NEVER receive a fire emoji
 * or gym-style "You trained today" phrasing.
 */
export function selectPracticeMetaphor(
  activity: Pick<PracticeActivityInput, "name" | "kind" | "paths" | "description">,
): PracticeMetaphor {
  const text = [
    activity.name,
    activity.kind,
    activity.description || "",
    ...activity.paths.flat(),
  ]
    .join(" ")
    .toLowerCase();

  // Health / rehab / vestibular / physio routines -> calm supportive tracking
  if (isHealthExerciseText(text)) {
    return {
      key: "spiral",
      subtype: "health_exercise",
      bloomSymbol: "🌀",
      partialSymbol: "🌱",
      restSymbol: "🌙",
      notDoneSymbol: "○",
      laterSymbol: "◷",
      promptTitle: "Did you do a session today?",
      practisedLabel: "Log session",
      completedHeading: "Recorded today",
      restLabel: "Rest day",
      notTodayLabel: "Not today",
      laterLabel: "Later",
      unitVerb: "completed sessions",
      defaultCover: "linen",
      isHealthRoutine: true,
    };
  }

  if (/\b(yoga|meditat\w*|mindful\w*|pranayama|breathwork|stretch\w*|surya namaskar)\b/.test(text)) {
    return {
      key: "lotus",
      subtype: "personal_habit",
      bloomSymbol: "🪷",
      partialSymbol: "🌱",
      restSymbol: "🌙",
      notDoneSymbol: "○",
      laterSymbol: "◷",
      promptTitle: "Did you practise today?",
      practisedLabel: "Yes",
      completedHeading: "Practised today",
      restLabel: "Rest day",
      notTodayLabel: "Not today",
      laterLabel: "Later",
      unitVerb: "practised",
      defaultCover: "sunrise",
      isHealthRoutine: false,
    };
  }

  if (/\b(run\b|running|jog\w*|marathon|cycling|swim\w*|workout|gym|strength|lifting|calisthenics|fitness|cardio)\b/.test(text)) {
    return {
      key: "flame",
      subtype: "training",
      bloomSymbol: "🔥",
      partialSymbol: "🌱",
      restSymbol: "🌙",
      notDoneSymbol: "○",
      laterSymbol: "◷",
      promptTitle: "Did you train today?",
      practisedLabel: "Yes",
      completedHeading: "Trained today",
      restLabel: "Rest day",
      notTodayLabel: "Not today",
      laterLabel: "Later",
      unitVerb: "trained",
      defaultCover: "forest",
      isHealthRoutine: false,
    };
  }

  if (/\b(read\w*|book|music|guitar|piano|violin|sing\w*|instrument|german|japanese|spanish|french|language|draw\w*|sketch\w*|paint\w*|writ\w*)\b/.test(text)) {
    return {
      key: "spark",
      subtype: "learning_practice",
      bloomSymbol: "✦",
      partialSymbol: "🌱",
      restSymbol: "🌙",
      notDoneSymbol: "○",
      laterSymbol: "◷",
      promptTitle: "Did you practise today?",
      practisedLabel: "Yes",
      completedHeading: "Practised today",
      restLabel: "Rest day",
      notTodayLabel: "Not today",
      laterLabel: "Later",
      unitVerb: "practised",
      defaultCover: "dusk",
      isHealthRoutine: false,
    };
  }

  return {
    key: "sprout",
    subtype: "personal_habit",
    bloomSymbol: "🌿",
    partialSymbol: "🌱",
    restSymbol: "🌙",
    notDoneSymbol: "○",
    laterSymbol: "◷",
    promptTitle: "Did you practise today?",
    practisedLabel: "Yes",
    completedHeading: "Practised today",
    restLabel: "Rest day",
    notTodayLabel: "Not today",
    laterLabel: "Later",
    unitVerb: "practised",
    defaultCover: "linen",
    isHealthRoutine: false,
  };
}

/**
 * Derives an activity-specific intention line strictly from recorded evidence.
 * NEVER copies a generic first-person flexible habit sentence onto activities
 * that have different purposes (e.g. Vestibular exercise vs Yoga).
 */
export function buildNaturalIntention(
  activity: Pick<
    PracticeActivityInput,
    "name" | "kind" | "paths" | "description" | "recurrencePreference" | "readableSummary" | "history"
  >,
): {
  subtitle: string;
  frequencyLabel: string | null;
  originalQuote: string | null;
  originalDate: string | null;
} {
  const earliestJournalEntry =
    activity.history.find((h) => !isQuickActionEntry(h) && Boolean(h.source.quote?.trim())) || null;
  const originalQuote = earliestJournalEntry?.source.quote?.trim() || null;
  const originalDate = earliestJournalEntry?.occurredAt || activity.history[0]?.occurredAt || null;

  const pref = activity.recurrencePreference;
  const frequencyLabel = pref
    ? pref.flexible
      ? `${pref.frequency.charAt(0).toUpperCase() + pref.frequency.slice(1)} (flexible)`
      : pref.frequency.charAt(0).toUpperCase() + pref.frequency.slice(1)
    : null;

  if (activity.description?.trim()) {
    return {
      subtitle: activity.description.trim(),
      frequencyLabel,
      originalQuote,
      originalDate,
    };
  }

  const text = `${activity.name} ${activity.kind} ${activity.paths.flat().join(" ")}`.toLowerCase();
  const isHealth = isHealthExerciseText(text);

  if (isHealth) {
    // Never invent a medical schedule or copy a generic habit mantra!
    const cleanSubtitle = pref
      ? `Tracking your exercise routine (${pref.frequency}${pref.flexible ? ", flexible" : ""}).`
      : "Supportive log for your recorded sessions and observations.";
    return {
      subtitle: cleanSubtitle,
      frequencyLabel,
      originalQuote,
      originalDate,
    };
  }

  if (pref) {
    const freq = pref.frequency.trim().toLowerCase();
    const hasExplicitFlexibility = pref.flexible === true;
    if (freq === "daily" || freq === "every day") {
      return {
        subtitle: hasExplicitFlexibility
          ? "I'd like to practise daily, with room for days off."
          : "Building a daily practice.",
        frequencyLabel,
        originalQuote,
        originalDate,
      };
    }
    if (freq === "weekly" || freq === "every week") {
      return {
        subtitle: hasExplicitFlexibility
          ? "Keeping a weekly rhythm, without pressure."
          : "Building a weekly practice.",
        frequencyLabel,
        originalQuote,
        originalDate,
      };
    }
    return {
      subtitle: hasExplicitFlexibility
        ? `Practising ${freq}, with room for days off.`
        : `Practising ${freq}.`,
      frequencyLabel,
      originalQuote,
      originalDate,
    };
  }

  // No recorded frequency -> leave target unspecified instead of inventing one
  const cleanSummary =
    earliestJournalEntry?.summary &&
    !/^(completed|practised|logged|first session)/i.test(earliestJournalEntry.summary.trim())
      ? earliestJournalEntry.summary.trim()
      : null;

  return {
    subtitle: cleanSummary || "A personal practice you can record whenever you do it.",
    frequencyLabel: null,
    originalQuote,
    originalDate,
  };
}

function formatDurationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function describeElapsedSpan(days: number): string {
  if (days >= 45) {
    const months = Math.round(days / 30);
    return months === 1 ? "A month ago" : `${months} months ago`;
  }
  if (days >= 25) return "A month ago";
  if (days >= 14) {
    const weeks = Math.round(days / 7);
    return `${weeks} weeks ago`;
  }
  return `${days} days ago`;
}

/**
 * Builds the complete progressive Practice Garden state with distinct noncompletion semantics.
 */
export function buildPracticeGardenModel(
  activity: PracticeActivityInput,
  options: { now?: Date; timezone?: string; monthOffset?: number } = {},
): PracticeGardenModel {
  const now = options.now || new Date();
  const timezone = options.timezone || "UTC";
  const monthOffset = options.monthOffset || 0;
  const todayKey = formatLocalDateKey(now, timezone);

  const metaphor = selectPracticeMetaphor(activity);
  const intention = buildNaturalIntention(activity);

  const sessionsByDay = new Map<string, PracticeSessionItem[]>();
  const restByDay = new Map<string, PracticeNonCompletionItem[]>();
  const notDoneByDay = new Map<string, PracticeNonCompletionItem[]>();
  const laterByDay = new Map<string, PracticeNonCompletionItem[]>();
  const reflectionsByDay = new Map<string, PracticeDayCell["reflections"]>();

  const chronologicalSessions: PracticeSessionItem[] = [];
  const reasonCounts: Record<string, number> = {};
  let totalSessions = 0;
  let totalKnownMinutes = 0;
  let sessionsWithKnownDuration = 0;
  const thirtyDaysAgoKey = addDaysToKey(todayKey, -29);
  let forgotLast30Days = 0;

  for (const entry of activity.history) {
    const dayKey = formatLocalDateKey(entry.occurredAt, timezone);
    if (isPerformedPracticeEntry(entry)) {
      const qty =
        entry.semantics?.unit === "sessions" && entry.semantics.quantity && entry.semantics.quantity > 0
          ? Math.round(entry.semantics.quantity)
          : 1;
      const dur =
        typeof entry.semantics?.durationMinutes === "number" && entry.semantics.durationMinutes > 0
          ? Math.round(entry.semantics.durationMinutes)
          : null;
      const isPartial = isPartialPracticeEntry(entry);
      const session: PracticeSessionItem = {
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        dayKey,
        durationMinutes: dur,
        note: extractNoteDetailFromEntry(entry),
        quote: entry.source.quote || "",
        isPartial,
        isJournalDerived: !isQuickActionEntry(entry),
      };
      chronologicalSessions.push(session);
      totalSessions += qty;
      if (dur !== null) {
        totalKnownMinutes += dur;
        sessionsWithKnownDuration += 1;
      }
      const list = sessionsByDay.get(dayKey) || [];
      list.push(session);
      sessionsByDay.set(dayKey, list);
    } else if (isDeferredLaterEntry(entry)) {
      const list = laterByDay.get(dayKey) || [];
      list.push({
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        kind: "later",
        reason: "",
        note: extractNoteDetailFromEntry(entry),
        quote: entry.source.quote || "",
      });
      laterByDay.set(dayKey, list);
    } else if (isNotDoneEntry(entry)) {
      const reason = extractReasonFromNonCompletion(entry);
      if (reason) {
        reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
        if (reason.toLowerCase() === "forgot" && dayKey >= thirtyDaysAgoKey) {
          forgotLast30Days += 1;
        }
      }
      const list = notDoneByDay.get(dayKey) || [];
      list.push({
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        kind: "not_done",
        reason,
        note: extractNoteDetailFromEntry(entry),
        quote: entry.source.quote || "",
      });
      notDoneByDay.set(dayKey, list);
    } else if (isIntentionalRestEntry(entry)) {
      reasonCounts["Rest day"] = (reasonCounts["Rest day"] || 0) + 1;
      const list = restByDay.get(dayKey) || [];
      list.push({
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        kind: "rest",
        reason: "Rest day",
        note: extractNoteDetailFromEntry(entry),
        quote: entry.source.quote || "",
      });
      restByDay.set(dayKey, list);
    } else if (entry.summary?.trim() || entry.source.quote?.trim()) {
      const list = reflectionsByDay.get(dayKey) || [];
      list.push({
        observationId: entry.observationId,
        occurredAt: entry.occurredAt,
        summary: entry.summary || entry.source.quote,
        quote: entry.source.quote || "",
      });
      reflectionsByDay.set(dayKey, list);
    }
  }

  const distinctPracticeDayKeys = [...sessionsByDay.keys()].sort();
  const distinctPracticeDays = distinctPracticeDayKeys.length;

  const returnDates = new Set<string>();
  let returnCount = 0;
  for (let i = 1; i < distinctPracticeDayKeys.length; i++) {
    const gap = diffDateKeys(distinctPracticeDayKeys[i - 1], distinctPracticeDayKeys[i]);
    if (gap >= 4) {
      returnCount += 1;
      returnDates.add(distinctPracticeDayKeys[i]);
    }
  }

  const firstSession = chronologicalSessions[0] || null;
  const latestSession = chronologicalSessions.at(-1) || null;
  const gapDaysSinceLastPractice = latestSession
    ? Math.max(0, diffDateKeys(latestSession.dayKey, todayKey))
    : null;

  const firstKnownSession = chronologicalSessions.find((s) => s.durationMinutes !== null) || null;
  const latestKnownSession =
    [...chronologicalSessions].reverse().find((s) => s.durationMinutes !== null) || null;

  const makeDayCell = (dateKey: string): PracticeDayCell => {
    const { day } = parseDateKey(dateKey);
    const mIdx = mondayIndex(dateKey);
    const sessions = sessionsByDay.get(dateKey) || [];
    const restEntries = restByDay.get(dateKey) || [];
    const notDoneEntries = notDoneByDay.get(dateKey) || [];
    const laterEntries = laterByDay.get(dateKey) || [];
    const reflections = reflectionsByDay.get(dateKey) || [];
    const isToday = dateKey === todayKey;
    const isFuture = dateKey > todayKey;

    // Effective day state: use chronological resolution (performed > latest explicit non-completion)
    const daily = resolveDailyPracticeState(activity, { now, timezone, dateKey });
    let status: PracticeDayStatus = "empty";
    if (daily.status === "practised") status = "practised";
    else if (daily.status === "partial") status = "partial";
    else if (daily.status === "rest") status = "rest";
    else if (daily.status === "not_done") status = "not_done";
    else if (daily.status === "later") status = "later";
    else if (isFuture) status = "future";

    const totalMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
    return {
      dateKey,
      weekdayShort: WEEKDAY_SHORT[mIdx],
      weekdayFull: WEEKDAY_FULL[mIdx],
      dayNumber: day,
      isToday,
      isFuture,
      status,
      sessionCount: sessions.length,
      totalMinutes,
      sessions,
      restEntries,
      notDoneEntries,
      laterEntries,
      reflections,
    };
  };

  const todayMondayOffset = mondayIndex(todayKey);
  const weekStartKey = addDaysToKey(todayKey, -todayMondayOffset);
  const weekCells: PracticeDayCell[] = Array.from({ length: 7 }, (_, i) =>
    makeDayCell(addDaysToKey(weekStartKey, i)),
  );
  const weekPracticeDays = weekCells.filter(
    (c) => c.status === "practised" || c.status === "partial",
  ).length;

  const todayParsed = parseDateKey(todayKey);
  const targetMonthDate = new Date(
    Date.UTC(todayParsed.year, todayParsed.month - 1 + monthOffset, 1),
  );
  const monthYear = targetMonthDate.getUTCFullYear();
  const monthIndex = targetMonthDate.getUTCMonth();
  const totalDaysInMonth = daysInMonth(monthYear, monthIndex + 1);
  const firstOfMonthKey = toDateKey(monthYear, monthIndex + 1, 1);
  const monthLeadingEmpty = mondayIndex(firstOfMonthKey);
  const monthCells: PracticeDayCell[] = Array.from({ length: totalDaysInMonth }, (_, i) =>
    makeDayCell(toDateKey(monthYear, monthIndex + 1, i + 1)),
  );
  const monthLabel = `${MONTH_NAMES[monthIndex]} ${monthYear}`;

  const monthPracticeDays = distinctPracticeDayKeys.filter(
    (k) => k >= thirtyDaysAgoKey && k <= todayKey,
  ).length;

  const firstMentionDayKey = formatLocalDateKey(activity.firstMentionedAt, timezone);
  const daysSinceStart = Math.max(0, diffDateKeys(firstMentionDayKey, todayKey));

  let stage: PracticeStage = "commitment_only";
  if (totalSessions === 0) {
    stage = "commitment_only";
  } else if (totalSessions === 1 && distinctPracticeDays === 1) {
    stage = "first_session";
  } else if (
    distinctPracticeDays >= 12 ||
    (daysSinceStart >= 21 && distinctPracticeDays >= 5)
  ) {
    stage = "established";
  } else {
    stage = "repeated";
  }

  const isReturningAfterAbsence =
    totalSessions > 0 && gapDaysSinceLastPractice !== null && gapDaysSinceLastPractice >= 5;
  const welcomeBackMessage = isReturningAfterAbsence
    ? `Your last recorded session was ${gapDaysSinceLastPractice} days ago. Your previous ${totalSessions} ${totalSessions === 1 ? "session is" : "sessions are"} still here.`
    : null;

  const weeklyRhythmLine =
    distinctPracticeDays >= 2
      ? weekPracticeDays > 0
        ? metaphor.isHealthRoutine
          ? `${weekPracticeDays} ${weekPracticeDays === 1 ? "day" : "days"} with recorded sessions this week.`
          : `You ${metaphor.unitVerb} on ${weekPracticeDays} ${weekPracticeDays === 1 ? "day" : "days"} this week.`
        : `${distinctPracticeDays} recorded ${distinctPracticeDays === 1 ? "day" : "days"} so far.`
      : null;

  // Voluntary pattern insight — strictly grounded in explicit user-reported reasons
  const patternNotice: PracticePatternNotice | null =
    !metaphor.isHealthRoutine && forgotLast30Days >= 3
      ? {
          kind: "forgot_pattern",
          count: forgotLast30Days,
          headline: `You mentioned forgetting ${activity.name.toLowerCase()} ${forgotLast30Days} times this month.`,
          suggestion: "Would a reminder at a time you choose help?",
        }
      : null;

  // Earned milestones ONLY — zero pressure/gamification escalation on health routines
  const milestones: PracticeMilestone[] = [];
  if (!metaphor.isHealthRoutine) {
    milestones.push({
      id: "beginning",
      symbol: "🌱",
      title: "The beginning",
      meaning: "You decided to start",
      earnedAt: activity.firstMentionedAt,
    });
    if (firstSession) {
      milestones.push({
        id: "first_practice",
        symbol: metaphor.bloomSymbol,
        title: "First practice",
        meaning: "You actually started",
        earnedAt: firstSession.occurredAt,
      });
    }
    if (distinctPracticeDays >= 5) {
      const fifthDay = distinctPracticeDayKeys[4];
      const fifthAt = sessionsByDay.get(fifthDay)?.[0]?.occurredAt || latestSession?.occurredAt || now.toISOString();
      milestones.push({
        id: "rhythm_5",
        symbol: "🌿",
        title: "Finding your rhythm",
        meaning: "Five recorded practice days",
        earnedAt: fifthAt,
      });
    }
    if (distinctPracticeDays >= 20) {
      const twentiethDay = distinctPracticeDayKeys[19];
      const twentiethAt =
        sessionsByDay.get(twentiethDay)?.[0]?.occurredAt || latestSession?.occurredAt || now.toISOString();
      milestones.push({
        id: "consistency_20",
        symbol: "🌳",
        title: "Growing consistency",
        meaning: "Twenty recorded practice days",
        earnedAt: twentiethAt,
      });
    }
    if (daysSinceStart >= 28 && distinctPracticeDays >= 3) {
      milestones.push({
        id: "one_month",
        symbol: "🌅",
        title: "One month later",
        meaning: "Still returning to your practice",
        earnedAt: latestSession?.occurredAt || now.toISOString(),
      });
    }
  }

  let evolution: PracticeEvolution | null = null;
  if (!metaphor.isHealthRoutine && stage === "established" && distinctPracticeDays >= 5 && daysSinceStart >= 14) {
    const parts: string[] = [
      `you've ${metaphor.unitVerb} on ${distinctPracticeDays} days`,
    ];
    if (totalKnownMinutes > 0) {
      parts.push(`recorded ${totalKnownMinutes} minutes`);
    }
    if (returnCount > 0) {
      parts.push(
        `returned ${returnCount === 1 ? "once" : `${returnCount} times`} after taking a break`,
      );
    }
    const joined =
      parts.length === 1
        ? parts[0]
        : parts.length === 2
          ? `${parts[0]} and ${parts[1]}`
          : `${parts[0]}, ${parts[1]} and ${parts[2]}`;

    const durationComparison =
      firstKnownSession &&
      latestKnownSession &&
      sessionsWithKnownDuration >= 2 &&
      firstKnownSession.observationId !== latestKnownSession.observationId &&
      firstKnownSession.durationMinutes &&
      latestKnownSession.durationMinutes &&
      firstKnownSession.durationMinutes !== latestKnownSession.durationMinutes
        ? `Your first recorded session lasted ${firstKnownSession.durationMinutes} minutes. Your most recent one lasted ${latestKnownSession.durationMinutes}.`
        : null;

    evolution = {
      opening: `${describeElapsedSpan(daysSinceStart)}, you simply wanted to start.`,
      summary: `Since then, ${joined}.`,
      durationComparison,
      originalQuote: intention.originalQuote,
      originalDate: intention.originalDate,
    };
  }

  // Unified Chronological History (single entry per real event, zero duplicated rest/not-done phrasing)
  const history: PracticeHistoryItem[] = activity.history
    .map((entry, idx): PracticeHistoryItem => {
      const dayKey = formatLocalDateKey(entry.occurredAt, timezone);
      const quote = entry.source.quote?.trim() || null;

      if (isPerformedPracticeEntry(entry)) {
        const dur =
          typeof entry.semantics?.durationMinutes === "number" && entry.semantics.durationMinutes > 0
            ? Math.round(entry.semantics.durationMinutes)
            : null;
        const isPartial = isPartialPracticeEntry(entry);
        const isFirst = firstSession?.observationId === entry.observationId;
        const isReturn =
          !metaphor.isHealthRoutine &&
          returnDates.has(dayKey) &&
          sessionsByDay.get(dayKey)?.[0]?.observationId === entry.observationId;
        const noteDetail = extractNoteDetailFromEntry(entry);
        const baseTitle = isPartial
          ? "Partial session"
          : isFirst
            ? metaphor.isHealthRoutine
              ? "First recorded session"
              : "First practice"
            : isReturn
              ? "Returned to practice"
              : metaphor.isHealthRoutine
                ? "Session recorded"
                : "Practised";
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: isPartial ? "partial" : isReturn ? "return" : "session",
          title: `${baseTitle}${dur ? ` · ${formatDurationLabel(dur)}` : ""}`,
          detail: noteDetail || null,
          durationMinutes: dur,
          quote: !isQuickActionEntry(entry) ? quote : null,
          showQuoteToggle: Boolean(!isQuickActionEntry(entry) && quote),
        };
      }

      if (isDeferredLaterEntry(entry)) {
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: "later",
          title: "Deferred until later",
          detail: null,
          durationMinutes: null,
          quote: null,
          showQuoteToggle: false,
        };
      }

      if (isNotDoneEntry(entry)) {
        const reason = extractReasonFromNonCompletion(entry);
        const detail = extractNoteDetailFromEntry(entry);
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: "not_done",
          title: "Not practised",
          detail: reason ? reason : detail || null,
          durationMinutes: null,
          quote: !isQuickActionEntry(entry) ? quote : null,
          showQuoteToggle: Boolean(!isQuickActionEntry(entry) && quote),
        };
      }

      if (isIntentionalRestEntry(entry)) {
        const rawDetail = extractNoteDetailFromEntry(entry);
        const noteDetail =
          rawDetail && rawDetail.toLowerCase() !== "rest day" && rawDetail.toLowerCase() !== "rest"
            ? rawDetail
            : "Intentional rest";
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: "rest",
          title: "Rest day",
          detail: noteDetail,
          durationMinutes: null,
          quote: !isQuickActionEntry(entry) ? quote : null,
          showQuoteToggle: Boolean(!isQuickActionEntry(entry) && quote),
        };
      }

      const isInitialCommitment =
        idx === 0 &&
        (entry.role === "decision" ||
          entry.semantics?.kind === "commitment" ||
          entry.semantics?.kind === "decision" ||
          Boolean(entry.semantics?.recurrence));
      if (isInitialCommitment) {
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: "commitment",
          title: "Decided to start",
          detail: entry.summary || intention.subtitle,
          durationMinutes: null,
          quote,
          showQuoteToggle: Boolean(quote && quote !== entry.summary),
        };
      }

      return {
        id: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        dayKey,
        kind: entry.role === "decision" ? "decision" : "reflection",
        title: entry.summary || quote || "Note",
        detail: null,
        durationMinutes: null,
        quote,
        showQuoteToggle: Boolean(quote && quote !== entry.summary),
      };
    })
    .reverse();

  const todayCell = makeDayCell(todayKey);
  const todayDaily = resolveDailyPracticeState(activity, { now, timezone, dateKey: todayKey });

  return {
    stage,
    subtype: metaphor.subtype,
    metaphor,
    intention,
    todayKey,
    todayStatus: todayCell.status,
    practisedToday: todayDaily.status === "practised",
    partialToday: todayDaily.status === "partial",
    restedToday: todayDaily.status === "rest",
    notDoneToday: todayDaily.status === "not_done",
    laterToday: todayDaily.status === "later",
    todaySessionCount: todayDaily.sessionCount,
    todayReason: todayDaily.reason,
    todayObservationId: todayDaily.observationId,
    todayNoteId: todayDaily.noteId,
    weekCells,
    monthLabel,
    monthYear,
    monthIndex,
    monthLeadingEmpty,
    monthCells,
    totalSessions,
    distinctPracticeDays,
    totalKnownMinutes,
    sessionsWithKnownDuration,
    weekPracticeDays,
    monthPracticeDays,
    reasonCounts,
    firstSessionAt: firstSession?.occurredAt || null,
    latestSessionAt: latestSession?.occurredAt || null,
    gapDaysSinceLastPractice,
    returnCount,
    isReturningAfterAbsence,
    welcomeBackMessage,
    weeklyRhythmLine,
    patternNotice,
    milestones,
    evolution,
    history,
  };
}
