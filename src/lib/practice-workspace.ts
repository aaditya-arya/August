import type { WorkspaceCoverTheme } from "./workspace-identity";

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
  history: PracticeHistoryInput[];
};

export type PracticeStage =
  | "commitment_only"
  | "first_session"
  | "repeated"
  | "established";

export type PracticeMetaphor = {
  key: "lotus" | "flame" | "spark" | "sprout";
  bloomSymbol: string;
  restSymbol: string;
  promptTitle: string;
  practisedLabel: string;
  restLabel: string;
  unitVerb: string;
  defaultCover: WorkspaceCoverTheme;
};

export type PracticeSessionItem = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  dayKey: string;
  durationMinutes: number | null;
  note: string;
  quote: string;
  isJournalDerived: boolean;
};

export type PracticeDayCell = {
  dateKey: string;
  weekdayShort: string;
  weekdayFull: string;
  dayNumber: number;
  isToday: boolean;
  isFuture: boolean;
  status: "practised" | "rest" | "empty" | "future";
  sessionCount: number;
  totalMinutes: number;
  sessions: PracticeSessionItem[];
  restEntries: Array<{
    observationId: string;
    noteId: string;
    occurredAt: string;
    note: string;
    quote: string;
  }>;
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

export type PracticeHistoryItem = {
  id: string;
  noteId: string;
  occurredAt: string;
  dayKey: string;
  kind: "commitment" | "session" | "rest" | "decision" | "reflection" | "return";
  title: string;
  detail: string | null;
  durationMinutes: number | null;
  quote: string | null;
  showQuoteToggle: boolean;
};

export type PracticeGardenModel = {
  stage: PracticeStage;
  metaphor: PracticeMetaphor;
  intention: {
    subtitle: string;
    originalQuote: string | null;
    originalDate: string | null;
  };
  todayKey: string;
  practisedToday: boolean;
  restedToday: boolean;
  todaySessionCount: number;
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
  firstSessionAt: string | null;
  latestSessionAt: string | null;
  gapDaysSinceLastPractice: number | null;
  returnCount: number;
  isReturningAfterAbsence: boolean;
  welcomeBackMessage: string | null;
  weeklyRhythmLine: string | null;
  milestones: PracticeMilestone[];
  evolution: PracticeEvolution | null;
  history: PracticeHistoryItem[];
};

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
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  return dow === 0 ? 6 : dow - 1;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function isPerformedPracticeEntry(entry: PracticeHistoryInput): boolean {
  if (entry.source.owner && entry.source.owner.toLowerCase() !== "self") return false;
  if (entry.semantics) {
    return entry.semantics.kind === "practice_session" && entry.semantics.performed === true;
  }
  const qa = (entry.quickActionLabel || "").toLowerCase();
  return /\b(i practised|i practiced|completed session|practiced|practised|i trained)\b/.test(qa);
}

function isIntentionalRestEntry(entry: PracticeHistoryInput): boolean {
  if (entry.semantics?.kind === "skipped") return true;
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

/**
 * Dynamically determines whether an activity should render as a recurring-practice
 * workspace based on its semantic signals and capabilities — NEVER hardcoded by name.
 */
export function isRecurringPracticeActivity(
  activity: Pick<
    PracticeActivityInput,
    "id" | "name" | "kind" | "nature" | "paths" | "description" | "recurrencePreference" | "history"
  >,
  boardItems: ReadonlyArray<{ project: string; kind?: string }> = [],
  explicitFlow?: string,
): boolean {
  // Respect an explicit user override to a non-practice workflow template
  if (
    explicitFlow &&
    ["Software", "Career", "Markets", "Competition", "Movies"].includes(explicitFlow)
  ) {
    return false;
  }

  // If the user already has software/career/markets work-board items attached, keep the work board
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

  // Never misclassify software engineering, job hunting, trading, or competitions as a practice garden
  const isTechnicalOrCareerOrFinancial =
    /\b(software|operating system|linux|desktop|webapp|app\b|api|backend|frontend|github|repo|job\s*hunt|job\s*search|career|application|interview|intern\w*|trading|portfolio|invest\w*|stock|equity|commodit\w*|signaldesk|competition|hackathon|clinical trial|b\.?tech)\b/.test(
      text,
    );
  if (isTechnicalOrCareerOrFinancial) return false;

  // Signal 1: Explicit recurrence preference (e.g. flexible daily habit, 3x/week routine)
  if (activity.recurrencePreference) return true;

  // Signal 2: Recorded practice sessions or intentional rest days
  if (activity.history.some((h) => isPerformedPracticeEntry(h) || isIntentionalRestEntry(h))) {
    return true;
  }

  // Signal 3: Explicit Fitness workflow override or personal recurring-practice semantics
  if (explicitFlow === "Fitness") return true;

  const isPersonalPracticeDomain =
    /\b(yoga|meditat\w*|mindful\w*|pranayama|breathwork|stretch\w*|workout|exercise|fitness|running|jogging|cycling|swimming|walking|calisthenics|gym|habit|routine|reading|journaling|guitar|piano|violin|music practice|language practice|german|japanese|spanish|french|sketching|drawing|painting)\b/.test(
      text,
    );
  if (isPersonalPracticeDomain && activity.nature !== "entity" && activity.nature !== "event") {
    return true;
  }

  return false;
}

/**
 * Selects a calm, appropriate visual growth metaphor for a recurring practice.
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

  if (/\b(yoga|meditat\w*|mindful\w*|pranayama|breathwork|stretch\w*|surya namaskar)\b/.test(text)) {
    return {
      key: "lotus",
      bloomSymbol: "🪷",
      restSymbol: "🌙",
      promptTitle: "Did you practise today?",
      practisedLabel: "I practised",
      restLabel: "Rest day",
      unitVerb: "practised",
      defaultCover: "sunrise",
    };
  }

  if (/\b(run\b|running|jog\w*|marathon|cycling|swim\w*|workout|gym|strength|lifting|calisthenics|fitness|exercise|cardio)\b/.test(text)) {
    return {
      key: "flame",
      bloomSymbol: "🔥",
      restSymbol: "🌙",
      promptTitle: "Did you train today?",
      practisedLabel: "I trained",
      restLabel: "Rest day",
      unitVerb: "trained",
      defaultCover: "forest",
    };
  }

  if (/\b(read\w*|book|music|guitar|piano|violin|sing\w*|instrument|german|japanese|spanish|french|language|draw\w*|sketch\w*|paint\w*|writ\w*)\b/.test(text)) {
    return {
      key: "spark",
      bloomSymbol: "✦",
      restSymbol: "🌙",
      promptTitle: "Did you practise today?",
      practisedLabel: "I practised",
      restLabel: "Rest day",
      unitVerb: "practised",
      defaultCover: "dusk",
    };
  }

  return {
    key: "sprout",
    bloomSymbol: "🌿",
    restSymbol: "🌙",
    promptTitle: "Did you practise today?",
    practisedLabel: "I practised",
    restLabel: "Rest day",
    unitVerb: "practised",
    defaultCover: "linen",
  };
}

/**
 * Synthesizes a single natural, warm intention subtitle without robotic metadata
 * or duplicate NEXT / Preference banners.
 */
export function buildNaturalIntention(
  activity: Pick<
    PracticeActivityInput,
    "name" | "description" | "recurrencePreference" | "readableSummary" | "history"
  >,
): {
  subtitle: string;
  originalQuote: string | null;
  originalDate: string | null;
} {
  const earliestJournalEntry =
    activity.history.find((h) => !isQuickActionEntry(h) && Boolean(h.source.quote?.trim())) || null;
  const originalQuote = earliestJournalEntry?.source.quote?.trim() || null;
  const originalDate = earliestJournalEntry?.occurredAt || activity.history[0]?.occurredAt || null;

  if (activity.description?.trim()) {
    return {
      subtitle: activity.description.trim(),
      originalQuote,
      originalDate,
    };
  }

  const pref = activity.recurrencePreference;
  if (pref) {
    const freq = pref.frequency.trim().toLowerCase();
    if (freq === "daily" || freq === "every day") {
      return {
        subtitle: pref.flexible
          ? "I'd like to practise daily, with room for days off."
          : "I'd like to practise daily.",
        originalQuote,
        originalDate,
      };
    }
    if (freq === "weekly" || freq === "every week") {
      return {
        subtitle: pref.flexible
          ? "I'd like to keep a weekly rhythm, without pressure."
          : "I'd like to practise every week.",
        originalQuote,
        originalDate,
      };
    }
    return {
      subtitle: pref.flexible
        ? `I'd like to practise ${freq}, with room for days off.`
        : `I'd like to practise ${freq}.`,
      originalQuote,
      originalDate,
    };
  }

  const fallback =
    activity.readableSummary?.trim() ||
    `A personal practice you can return to at your own pace.`;
  return {
    subtitle: fallback,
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
 * Builds the complete progressive Practice Garden state for a recurring-practice activity.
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
  const restByDay = new Map<string, PracticeDayCell["restEntries"]>();
  const reflectionsByDay = new Map<string, PracticeDayCell["reflections"]>();

  const chronologicalSessions: PracticeSessionItem[] = [];
  let totalSessions = 0;
  let totalKnownMinutes = 0;
  let sessionsWithKnownDuration = 0;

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
      const session: PracticeSessionItem = {
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
        dayKey,
        durationMinutes: dur,
        note: extractNoteDetailFromEntry(entry),
        quote: entry.source.quote || "",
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
    } else if (isIntentionalRestEntry(entry)) {
      const list = restByDay.get(dayKey) || [];
      list.push({
        observationId: entry.observationId,
        noteId: entry.noteId,
        occurredAt: entry.occurredAt,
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

  // Count authentic returns after a break of >= 4 calendar days between practice days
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
    const reflections = reflectionsByDay.get(dateKey) || [];
    const isToday = dateKey === todayKey;
    const isFuture = dateKey > todayKey;
    // If user logged rest earlier AND then practised on the same date, the day blooms as practised!
    const status: PracticeDayCell["status"] =
      sessions.length > 0
        ? "practised"
        : restEntries.length > 0
          ? "rest"
          : isFuture
            ? "future"
            : "empty";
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
      reflections,
    };
  };

  // Current week Mon..Sun containing today
  const todayMondayOffset = mondayIndex(todayKey);
  const weekStartKey = addDaysToKey(todayKey, -todayMondayOffset);
  const weekCells: PracticeDayCell[] = Array.from({ length: 7 }, (_, i) =>
    makeDayCell(addDaysToKey(weekStartKey, i)),
  );
  const weekPracticeDays = weekCells.filter((c) => c.status === "practised").length;

  // Month grid (current local month + optional monthOffset)
  const todayParsed = parseDateKey(todayKey);
  const targetMonthDate = new Date(
    Date.UTC(todayParsed.year, todayParsed.month - 1 + monthOffset, 1),
  );
  const monthYear = targetMonthDate.getUTCFullYear();
  const monthIndex = targetMonthDate.getUTCMonth(); // 0..11
  const totalDaysInMonth = daysInMonth(monthYear, monthIndex + 1);
  const firstOfMonthKey = toDateKey(monthYear, monthIndex + 1, 1);
  const monthLeadingEmpty = mondayIndex(firstOfMonthKey);
  const monthCells: PracticeDayCell[] = Array.from({ length: totalDaysInMonth }, (_, i) =>
    makeDayCell(toDateKey(monthYear, monthIndex + 1, i + 1)),
  );
  const monthLabel = `${MONTH_NAMES[monthIndex]} ${monthYear}`;

  // Practice days in rolling last 30 days
  const thirtyDaysAgoKey = addDaysToKey(todayKey, -29);
  const monthPracticeDays = distinctPracticeDayKeys.filter(
    (k) => k >= thirtyDaysAgoKey && k <= todayKey,
  ).length;

  // Progressive stage calculation (A -> B -> C -> D)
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

  // State E: Returning after an absence (>= 5 days since last session, with existing history)
  const isReturningAfterAbsence =
    totalSessions > 0 && gapDaysSinceLastPractice !== null && gapDaysSinceLastPractice >= 5;
  const welcomeBackMessage = isReturningAfterAbsence
    ? `Your last recorded practice was ${gapDaysSinceLastPractice} days ago. Your previous ${totalSessions} ${totalSessions === 1 ? "session is" : "sessions are"} still here.`
    : null;

  const weeklyRhythmLine =
    distinctPracticeDays >= 2
      ? weekPracticeDays > 0
        ? `You ${metaphor.unitVerb} on ${weekPracticeDays} ${weekPracticeDays === 1 ? "day" : "days"} this week.`
        : `No sessions logged this week yet — ${distinctPracticeDays} recorded ${distinctPracticeDays === 1 ? "day" : "days"} so far.`
      : null;

  // Earned milestones ONLY — zero wall of locked badges!
  const milestones: PracticeMilestone[] = [];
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

  // Personal Evolution reflection (Stage D, strictly grounded in real records)
  let evolution: PracticeEvolution | null = null;
  if (stage === "established" && distinctPracticeDays >= 5 && daysSinceStart >= 14) {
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

  // Unified Chronological History (no overlapping "Recorded journey" vs "History"!)
  const history: PracticeHistoryItem[] = activity.history
    .map((entry, idx): PracticeHistoryItem => {
      const dayKey = formatLocalDateKey(entry.occurredAt, timezone);
      const quote = entry.source.quote?.trim() || null;

      if (isPerformedPracticeEntry(entry)) {
        const dur =
          typeof entry.semantics?.durationMinutes === "number" && entry.semantics.durationMinutes > 0
            ? Math.round(entry.semantics.durationMinutes)
            : null;
        const isFirst = firstSession?.observationId === entry.observationId;
        const isReturn = returnDates.has(dayKey) && sessionsByDay.get(dayKey)?.[0]?.observationId === entry.observationId;
        const noteDetail = extractNoteDetailFromEntry(entry);
        const title = isFirst
          ? `First practice${dur ? ` · ${formatDurationLabel(dur)}` : ""}`
          : isReturn
            ? `Returned to practice${dur ? ` · ${formatDurationLabel(dur)}` : ""}`
            : `Practised${dur ? ` · ${formatDurationLabel(dur)}` : ""}`;
        return {
          id: entry.observationId,
          noteId: entry.noteId,
          occurredAt: entry.occurredAt,
          dayKey,
          kind: isReturn ? "return" : "session",
          title,
          detail: noteDetail || null,
          durationMinutes: dur,
          quote: !isQuickActionEntry(entry) ? quote : null,
          showQuoteToggle: Boolean(!isQuickActionEntry(entry) && quote),
        };
      }

      if (isIntentionalRestEntry(entry)) {
        const rawDetail = extractNoteDetailFromEntry(entry);
        const noteDetail =
          rawDetail && rawDetail.toLowerCase() !== "rest day" && rawDetail.toLowerCase() !== "rest"
            ? rawDetail
            : "Intentional pause";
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

  const todaySessions = sessionsByDay.get(todayKey) || [];
  const todayRest = restByDay.get(todayKey) || [];

  return {
    stage,
    metaphor,
    intention,
    todayKey,
    practisedToday: todaySessions.length > 0,
    restedToday: todaySessions.length === 0 && todayRest.length > 0,
    todaySessionCount: todaySessions.length,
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
    firstSessionAt: firstSession?.occurredAt || null,
    latestSessionAt: latestSession?.occurredAt || null,
    gapDaysSinceLastPractice,
    returnCount,
    isReturningAfterAbsence,
    welcomeBackMessage,
    weeklyRhythmLine,
    milestones,
    evolution,
    history,
  };
}
