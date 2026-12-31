import { isValidRecurringFrequency, parseExplicitClockTimes, parseTimesPerDay } from "./recurrence";

export type DayPart = "morning" | "afternoon" | "night";

export const DAY_PART_ORDER: readonly DayPart[] = ["morning", "afternoon", "night"] as const;

export function isDayPart(value: unknown): value is DayPart {
  return value === "morning" || value === "afternoon" || value === "night";
}

export function sanitizeDayParts(raw: unknown): DayPart[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<DayPart>();
  for (const item of raw) {
    if (isDayPart(item)) seen.add(item);
  }
  return DAY_PART_ORDER.filter((p) => seen.has(p));
}

export function formatDayPart(part: DayPart): string {
  if (part === "morning") return "Morning";
  if (part === "afternoon") return "Afternoon";
  return "Night";
}

export function formatDayPartsList(parts: DayPart[]): string {
  return sanitizeDayParts(parts).map(formatDayPart).join(" · ");
}

/**
 * Classifies an exact clock time ("HH:mm") strictly for overlap deduplication
 * against broad day parts — NEVER to invent clock times for a broad period!
 */
export function clockSlotOverlapsDayPart(hhmm: string): DayPart | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "night";
}

export type ParsedDayPartIntent = {
  action: "set_recurring" | "set_single_date" | "skip_today" | "remove_recurring" | "offer_only" | "none";
  parts: DayPart[];
  suggestedParts: DayPart[];
  exactSlots: string[];
  targetDateOffsetDays: 0 | 1 | null; // 0 = today, 1 = tomorrow ("kal" / "tomorrow")
  timesPerDay: number | null;
  preservesExistingDeadline: boolean;
  sourcePhrase: string;
};

function extractMentionedDayParts(text: string): DayPart[] {
  const found = new Set<DayPart>();
  if (/\b(morning|mornings|subah|savere|svere)\b/i.test(text)) found.add("morning");
  if (/\b(afternoon|afternoons|dopahar|dopehar|dupeher|noon)\b/i.test(text)) found.add("afternoon");
  if (/\b(night|nights|tonight|raat|evening|evenings|shaam)\b/i.test(text)) found.add("night");
  return DAY_PART_ORDER.filter((p) => found.has(p));
}

function addDaysDateKey(baseDateKey: string, offsetDays: number): string {
  const [y, m, d] = baseDateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function resolveDateKeyFromOffset(todayDateKey: string, offsetDays: 0 | 1 | null): string {
  if (offsetDays === 1) return addDaysDateKey(todayDateKey, 1);
  return todayDateKey;
}

/**
 * Generalized English & Hinglish day-part parser.
 * Keeps frequency, selected broad periods, exact clock slots, and single-day skips strictly separate.
 * Never invents arbitrary clock times for Morning, Afternoon, or Night.
 */
export function parseDayPartTiming(
  text: string,
  options?: {
    isEstablishedRoutine?: boolean;
  },
): ParsedDayPartIntent {
  const raw = (text || "").trim();
  const empty: ParsedDayPartIntent = {
    action: "none",
    parts: [],
    suggestedParts: [],
    exactSlots: [],
    targetDateOffsetDays: null,
    timesPerDay: null,
    preservesExistingDeadline: true,
    sourcePhrase: raw,
  };
  if (!raw) return empty;

  const exactSlots = parseExplicitClockTimes(raw);
  const timesPerDay = parseTimesPerDay(raw, raw);
  const mentionedParts = extractMentionedDayParts(raw);

  // 1. Future-recurrence removal of a specific day part: "Ab se raat ko nahi", "no longer at night", "stop night"
  const isFuturePeriodRemoval =
    mentionedParts.length > 0 &&
    /\b(ab\s+se\b.*\b(nahi|nhi|mat|band|skip)|from\s+now\s+on\b.*\b(no|not|skip|stop)|no\s+longer\b|stop\s+(?:the\s+)?(?:morning|afternoon|night|evening)|remove\s+(?:the\s+)?(?:morning|afternoon|night|evening)|don'?t\s+do\s+(?:morning|afternoon|night|evening)\s+anymore)\b/i.test(
      raw,
    );
  if (isFuturePeriodRemoval) {
    return {
      ...empty,
      action: "remove_recurring",
      parts: mentionedParts,
      exactSlots,
      timesPerDay,
    };
  }

  // 2. Tonight / today-only skip: "Aaj raat nahi", "not tonight", "skip tonight", "aaj subah nahi"
  const isTodayOnlySkip =
    mentionedParts.length > 0 &&
    (/\b(aaj|today|tonight|this\s+(?:morning|afternoon|evening|night))\b/i.test(raw) ||
      /\b(skip\s+(?:tonight|this\s+(?:morning|afternoon|evening|night)))\b/i.test(raw)) &&
    /\b(nahi|nhi|na|mat|not|skip|skipping|off|chhod)\b/i.test(raw);
  if (isTodayOnlySkip) {
    return {
      ...empty,
      action: "skip_today",
      parts: mentionedParts,
      exactSlots,
      targetDateOffsetDays: 0,
      timesPerDay,
    };
  }

  // Ignore vague uncertainty ("maybe", "shayad", "sometimes", "kabhi kabhi") so we never silently wipe confirmed alerts
  const isVagueEdit = /\b(maybe|shayad|sometimes|kabhi\s+kabhi|not\s+sure|pata\s+nahi)\b/i.test(raw);
  if (isVagueEdit && exactSlots.length === 0) {
    return { ...empty, timesPerDay };
  }

  // 3. Explicit tomorrow / today broad timing: "Kal subah college form dekhna hai", "tomorrow morning"
  const mentionsTomorrow = /\b(kal|tomorrow)\b/i.test(raw) && !/\b(kal\s+kiya|yesterday|kal\s+tha)\b/i.test(raw);
  const mentionsToday = /\b(aaj|today|tonight)\b/i.test(raw);
  const hasExplicitRecurrence =
    isValidRecurringFrequency(raw) ||
    /\b(roz|rozana|daily|har\s+(?:roz|din|subah|dopahar|raat|shaam)|every\s+(?:day|morning|afternoon|evening|night))\b/i.test(
      raw,
    );

  if (mentionedParts.length > 0) {
    if (mentionsTomorrow && !hasExplicitRecurrence) {
      return {
        ...empty,
        action: "set_single_date",
        parts: mentionedParts,
        exactSlots,
        targetDateOffsetDays: 1,
        timesPerDay,
        preservesExistingDeadline: true,
      };
    }

    if (hasExplicitRecurrence || (options?.isEstablishedRoutine && !mentionsToday && !mentionsTomorrow)) {
      return {
        ...empty,
        action: "set_recurring",
        parts: mentionedParts,
        exactSlots,
        targetDateOffsetDays: null,
        timesPerDay: timesPerDay ?? (mentionedParts.length >= 2 ? mentionedParts.length : null),
      };
    }

    // Without recurring context, avoid inventing a permanent daily schedule!
    return {
      ...empty,
      action: "set_single_date",
      parts: mentionedParts,
      exactSlots,
      targetDateOffsetDays: mentionsTomorrow ? 1 : 0,
      timesPerDay,
      preservesExistingDeadline: true,
    };
  }

  // 4. Frequency alone ("Din mein 3 baar"): offer 1-tap [Morning, Afternoon, Night] without asserting selection!
  if (timesPerDay === 3 && exactSlots.length === 0) {
    return {
      ...empty,
      action: "offer_only",
      parts: [],
      suggestedParts: ["morning", "afternoon", "night"],
      timesPerDay: 3,
    };
  }
  if (timesPerDay === 2 && exactSlots.length === 0) {
    return {
      ...empty,
      action: "offer_only",
      parts: [],
      suggestedParts: ["morning", "night"],
      timesPerDay: 2,
    };
  }

  return {
    ...empty,
    exactSlots,
    timesPerDay,
  };
}
