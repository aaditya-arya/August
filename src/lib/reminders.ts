import {
  detectDailyCountUpdate,
  formatFrequencyLabel,
  isExplicitReminderCancellation,
  parseExplicitClockTimes,
  parseTimesPerDay,
} from "./recurrence";
import {
  clockSlotOverlapsDayPart,
  formatDayPart,
  formatDayPartsList,
  parseDayPartTiming,
  resolveDateKeyFromOffset,
  sanitizeDayParts,
  type DayPart,
} from "./day-parts";
import { zonedDateTimeToUtc } from "./time";

export type ReminderStatus = "unconfigured" | "active" | "paused" | "paused_today" | "stopped";
export type ReminderChannel = "web_push" | "in_app_only";
export type LockScreenDetail = "minimal" | "detailed";

export type QuietHours = {
  start: string; // "HH:mm" e.g. "22:00"
  end: string;   // "HH:mm" e.g. "07:00"
};

export type ReminderSchedule = {
  id: string;
  activityId: string;
  activityName: string;
  status: ReminderStatus;
  timesPerDay: number | null;
  frequencyLabel: string | null;
  slots: string[]; // sorted unique "HH:mm"
  dayParts?: DayPart[]; // broad recurring parts: Morning / Afternoon / Night (no invented clock times!)
  dayPartDate?: string | null; // optional YYYY-MM-DD for one-off broad timing (e.g. "kal subah")
  skippedDayParts?: Record<string, DayPart[]>; // date-keyed single-day skips ("aaj raat nahi")
  timezone: string;
  channel: ReminderChannel;
  lockScreenDetail: LockScreenDetail;
  quietHours: QuietHours | null;
  pausedOnDay?: string | null;
  supersededSlots?: string[];
  needsTimeReconfirmation?: boolean;
  updatedAt: string;
  changeId?: string;
};

export type ReminderOccurrenceStatus =
  | "upcoming"
  | "due"
  | "snoozed"
  | "completed"
  | "skipped"
  | "expired"
  | "superseded"
  | "cancelled";

export type DeliveryReceiptStatus =
  | "none"
  | "queued"
  | "accepted_by_push_service"
  | "displayed"
  | "opened"
  | "acted"
  | "failed"
  | "in_app_only";

export type ReminderOccurrenceOverride = {
  occurrenceKey: string;
  activityId: string;
  dateKey: string;
  slot: string;
  action: "complete" | "skip" | "snooze" | "cancel" | "delivery";
  snoozeUntilIso?: string | null;
  noteId?: string | null;
  deliveryStatus?: DeliveryReceiptStatus;
  at: string;
  changeId?: string;
};

export type EvaluatedOccurrence = {
  occurrenceKey: string;
  scheduleId: string;
  activityId: string;
  activityName: string;
  dateKey: string;
  slot: string; // "HH:mm"
  slotLabel: string; // "9 am", "2 pm", "7 pm"
  scheduledAtIso: string;
  effectiveAtIso: string;
  status: ReminderOccurrenceStatus;
  snoozeUntilIso: string | null;
  snoozeLabel: string | null;
  deliveryStatus: DeliveryReceiptStatus;
  inQuietHours: boolean;
  noteId?: string | null;
  changeId?: string | null;
};

export type DayPartState = {
  part: DayPart;
  label: string;
  status: "completed" | "remaining" | "skipped" | "covered_by_exact";
  exactSlotLabel?: string;
};

export type DailyReminderSummary = {
  activityId: string;
  activityName: string;
  dateKey: string;
  timezone: string;
  schedule: ReminderSchedule | null;
  timesPerDay: number | null;
  frequencyLabel: string | null;
  loggedCount: number;
  targetCount: number | null;
  skippedCount: number;
  allResolvedToday: boolean;
  dueOccurrence: EvaluatedOccurrence | null;
  nextOccurrence: EvaluatedOccurrence | null;
  nextTomorrowLabel: string | null;
  occurrences: EvaluatedOccurrence[];
  dayParts: DayPart[];
  remainingDayParts: DayPart[];
  dayPartStates: DayPartState[];
  hasTimedAlerts: boolean;
  statusLine: string;
  bellLabel: string | null;
  needsTimeSelection: boolean;
  needsReminderOffer: boolean;
};

export type ReminderHistoryEntryLike = {
  observationId: string;
  noteId: string;
  occurredAt: string;
  summary?: string;
  quickActionId?: string;
  quickActionLabel?: string;
  semantics?: {
    kind: string;
    performed: boolean;
    quantity?: number | null;
    unit?: string;
    recurrence?: {
      frequency: string;
      interval: number | null;
      flexible: boolean;
      flexibilityNote: string;
      timesPerDay?: number | null;
    } | null;
    reminderRequested?: boolean;
    requestedTimes?: string[];
    reminderAction?: "request" | "cancel" | "pause" | "resume" | null;
    countMode?: "incremental" | "daily_total" | null;
  } | null;
  source: {
    quote: string;
    owner: string;
  };
};

const CLOCK_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidClockSlot(raw: unknown): raw is string {
  return typeof raw === "string" && CLOCK_RE.test(raw.trim());
}

export function sanitizeClockSlots(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (CLOCK_RE.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return [...unique].sort().slice(0, 12);
}

export function sanitizeQuietHours(raw: unknown): QuietHours | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!isValidClockSlot(o.start) || !isValidClockSlot(o.end)) return null;
  if (o.start === o.end) return null;
  return { start: o.start.trim(), end: o.end.trim() };
}

export function formatSlotTime(hhmm: string): string {
  if (!CLOCK_RE.test(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function getCachedDtf(
  key: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  let fmt = dtfCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    dtfCache.set(key, fmt);
  }
  return fmt;
}

export function formatTimeInTimezone(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  try {
    const tz = timezone || "UTC";
    const parts = getCachedDtf(`t:${tz}`, "en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).formatToParts(dt);
    const hour = parts.find((p) => p.type === "hour")?.value || "";
    const minute = parts.find((p) => p.type === "minute")?.value || "00";
    const dayPeriod = (parts.find((p) => p.type === "dayPeriod")?.value || "").toLowerCase();
    return minute === "00" ? `${hour} ${dayPeriod}` : `${hour}:${minute} ${dayPeriod}`;
  } catch {
    return "";
  }
}

export function localDateKeyInTz(isoOrDate: string | Date, timezone: string): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(dt.getTime())) return String(isoOrDate).slice(0, 10);
  try {
    const tz = timezone || "UTC";
    return getCachedDtf(`d:${tz}`, "en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

export function localClockInTz(isoOrDate: string | Date, timezone: string): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(dt.getTime())) return "00:00";
  try {
    const tz = timezone || "UTC";
    const parts = getCachedDtf(`c:${tz}`, "en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(dt);
    const hh = parts.find((p) => p.type === "hour")?.value || "00";
    const mm = parts.find((p) => p.type === "minute")?.value || "00";
    return `${hh === "24" ? "00" : hh}:${mm}`;
  } catch {
    return "00:00";
  }
}

export function addDaysToDateKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${String(dt.getUTCFullYear()).padStart(4, "0")}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function clockToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function isWithinQuietHours(localHHmm: string, quietHours: QuietHours | null): boolean {
  if (!quietHours) return false;
  const cur = clockToMinutes(localHHmm);
  const start = clockToMinutes(quietHours.start);
  const end = clockToMinutes(quietHours.end);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Overnight quiet hours e.g. 22:00 -> 07:00
  return cur >= start || cur < end;
}

export function buildOccurrenceKey(activityId: string, dateKey: string, slot: string): string {
  return `rem:${activityId}:${dateKey}:${slot}`;
}

export function slotToUtcIso(dateKey: string, slot: string, timezone: string): string {
  const converted = zonedDateTimeToUtc(`${dateKey}T${slot}`, timezone || "UTC");
  if (converted) return converted;
  // Fallback for nonexistent DST spring-forward minute: advance 1 hour
  const [h, m] = slot.split(":").map(Number);
  const nextH = String(((h || 0) + 1) % 24).padStart(2, "0");
  return (
    zonedDateTimeToUtc(`${dateKey}T${nextH}:${String(m || 0).padStart(2, "0")}`, timezone || "UTC") ||
    `${dateKey}T${slot}:00.000Z`
  );
}

/**
 * Reconciles a day's logged sessions deterministically without ever double-counting
 * daily-total updates ("Aaj 2 baar kar liya") or ambiguous duplicates.
 */
export function reconcileDailySessionCount(
  entries: ReadonlyArray<ReminderHistoryEntryLike>,
  dateKey: string,
  timezone: string,
): {
  loggedCount: number;
  sessionNoteIds: string[];
  explicitSlotCompletions: Set<string>;
} {
  const dayEntries = entries
    .filter(
      (e) =>
        (!e.source.owner || e.source.owner.toLowerCase() === "self") &&
        localDateKeyInTz(e.occurredAt, timezone) === dateKey,
    )
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  let loggedCount = 0;
  const sessionNoteIds: string[] = [];
  const explicitSlotCompletions = new Set<string>();
  const seenNoteIds = new Set<string>();

  for (const entry of dayEntries) {
    // Never count non-completion entries (rest, skip, deferred, not_performed)
    const semKind = entry.semantics?.kind || "";
    if (
      semKind === "skipped" ||
      semKind === "not_performed" ||
      semKind === "deferred_today"
    ) {
      continue;
    }

    const isPerformedQuick =
      Boolean(entry.quickActionLabel) &&
      /\b(session recorded|practised|practiced|completed session|log session|logged session|partial session)\b/i.test(
        entry.quickActionLabel || "",
      );
    const isPerformedSem =
      (semKind === "practice_session" ||
        semKind === "partial_session" ||
        semKind === "action_performed") &&
      entry.semantics?.performed === true;

    const quote = entry.source.quote || entry.summary || "";
    const detectedCount = !entry.quickActionLabel ? detectDailyCountUpdate(quote) : null;

    if (!isPerformedSem && !isPerformedQuick && !detectedCount) {
      continue;
    }

    if (entry.noteId && seenNoteIds.has(entry.noteId)) {
      continue;
    }
    if (entry.noteId) seenNoteIds.add(entry.noteId);

    // Check if quick action logged a specific occurrence slot
    const occMatch = /occ:(rem:[^\s|]+)/.exec(entry.summary || "");
    if (occMatch) {
      explicitSlotCompletions.add(occMatch[1]);
    }

    const mode = entry.semantics?.countMode || detectedCount?.mode || "incremental";
    const qty =
      typeof entry.semantics?.quantity === "number" &&
      Number.isFinite(entry.semantics.quantity) &&
      entry.semantics.quantity > 0
        ? Math.round(entry.semantics.quantity)
        : detectedCount?.count || 1;

    if (mode === "daily_total") {
      // "Aaj 2 baar kar liya" describes a daily total -> reconcile without adding 2 more!
      loggedCount = Math.max(loggedCount, qty);
    } else {
      // "Ek aur kiya" or 1-tap Log session -> add incremental occurrence
      loggedCount += qty;
    }
    if (entry.noteId) sessionNoteIds.push(entry.noteId);
  }

  return { loggedCount, sessionNoteIds, explicitSlotCompletions };
}

/**
 * Computes the authoritative reminder schedule + today's slots + due occurrence
 * for one activity at a given clock instant and timezone.
 */
export function evaluateDailyReminderState(input: {
  activityId: string;
  activityName: string;
  recurrencePreference?: {
    frequency: string;
    interval: number | null;
    flexible: boolean;
    flexibilityNote: string;
    updatedAt: string;
    timesPerDay?: number | null;
  } | null;
  history: ReadonlyArray<ReminderHistoryEntryLike>;
  storedSchedule?: ReminderSchedule | null;
  occurrenceOverrides?: ReadonlyArray<ReminderOccurrenceOverride>;
  now?: Date;
  timezone?: string;
  expiryMinutes?: number;
  hasPushChannel?: boolean;
}): DailyReminderSummary {
  const now = input.now || new Date();
  const timezone = input.timezone || input.storedSchedule?.timezone || "UTC";
  const dateKey = localDateKeyInTz(now, timezone);
  const expiryMs = (input.expiryMinutes ?? 90) * 60_000;

  // Determine stated frequency from recurrencePreference or history (NEVER inferred from exercise name!)
  const latestRecFreq = input.recurrencePreference?.frequency || null;
  let timesPerDay: number | null =
    input.recurrencePreference?.timesPerDay ??
    (latestRecFreq ? parseTimesPerDay(latestRecFreq) : null);

  // Also check journal history chronologically for newer frequency or reminder cancellation
  const journalEntries = input.history
    .filter((h) => !h.quickActionId && !h.quickActionLabel)
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  let latestJournalFreqAt = input.recurrencePreference?.updatedAt || "";
  let latestJournalCancelAt = "";
  let latestJournalRequestedTimes: { at: string; times: string[] } | null = null;
  let journalDayParts: DayPart[] = sanitizeDayParts(input.storedSchedule?.dayParts);
  let journalDayPartDate: string | null = input.storedSchedule?.dayPartDate || null;
  const skippedDayPartsByDate: Record<string, Set<DayPart>> = {};
  if (input.storedSchedule?.skippedDayParts) {
    for (const [dk, parts] of Object.entries(input.storedSchedule.skippedDayParts)) {
      skippedDayPartsByDate[dk] = new Set(sanitizeDayParts(parts));
    }
  }
  const storedUpdatedAt = input.storedSchedule?.updatedAt || "";
  const isEstablishedRoutine = Boolean(
    latestRecFreq || timesPerDay || input.storedSchedule?.slots?.length || input.storedSchedule?.dayParts?.length,
  );

  for (const h of journalEntries) {
    if (h.source.owner && h.source.owner.toLowerCase() !== "self") continue;
    const quote = h.source.quote || "";
    const parsedFromQuote = parseTimesPerDay(h.semantics?.recurrence?.frequency || "", quote);
    if (parsedFromQuote !== null) {
      timesPerDay = parsedFromQuote;
      latestJournalFreqAt = h.occurredAt;
    }
    if (h.semantics?.reminderAction === "cancel" || isExplicitReminderCancellation(quote)) {
      latestJournalCancelAt = h.occurredAt;
    }
    const explicitTimes =
      h.semantics?.requestedTimes && h.semantics.requestedTimes.length > 0
        ? sanitizeClockSlots(h.semantics.requestedTimes)
        : h.semantics?.reminderRequested || /\b(yaad\s+dila|remind)\b/i.test(quote)
          ? parseExplicitClockTimes(quote)
          : [];
    if (explicitTimes.length > 0) {
      latestJournalRequestedTimes = { at: h.occurredAt, times: explicitTimes };
    }

    // Reconcile broad day-part preferences (Morning, Afternoon, Night) relative to entry capture date.
    // A performed session log ("Watered plants in the afternoon") describes past execution — never overwrite schedule!
    if (!h.semantics?.performed && (!storedUpdatedAt || h.occurredAt > storedUpdatedAt)) {
      const parsedDp = parseDayPartTiming(quote, { isEstablishedRoutine });
      const entryDateKey = localDateKeyInTz(h.occurredAt, timezone);
      if (parsedDp.action === "set_recurring" && parsedDp.parts.length > 0) {
        journalDayParts = sanitizeDayParts(parsedDp.parts);
        journalDayPartDate = null;
      } else if (parsedDp.action === "set_single_date" && parsedDp.parts.length > 0) {
        const targetDk = resolveDateKeyFromOffset(entryDateKey, parsedDp.targetDateOffsetDays);
        if (targetDk >= dateKey) {
          journalDayParts = sanitizeDayParts(parsedDp.parts);
          journalDayPartDate = targetDk;
        }
      } else if (parsedDp.action === "skip_today" && parsedDp.parts.length > 0) {
        const targetDk = resolveDateKeyFromOffset(entryDateKey, parsedDp.targetDateOffsetDays);
        if (!skippedDayPartsByDate[targetDk]) skippedDayPartsByDate[targetDk] = new Set();
        for (const p of parsedDp.parts) skippedDayPartsByDate[targetDk].add(p);
      } else if (parsedDp.action === "remove_recurring" && parsedDp.parts.length > 0) {
        const removeSet = new Set(parsedDp.parts);
        journalDayParts = journalDayParts.filter((p) => !removeSet.has(p));
      }
    }
  }

  // Reconcile stored schedule against newer natural-language cancellation or frequency changes
  let schedule: ReminderSchedule | null = input.storedSchedule ? { ...input.storedSchedule } : null;

  // If user explicitly cancelled via natural language AFTER the stored schedule was updated -> stop alerts safely
  if (schedule && latestJournalCancelAt && latestJournalCancelAt > schedule.updatedAt) {
    schedule = {
      ...schedule,
      status: "stopped",
      updatedAt: latestJournalCancelAt,
    };
  }

  // If user explicitly requested times via natural language and no newer manual schedule overrides it
  if (
    latestJournalRequestedTimes &&
    (!latestJournalCancelAt || latestJournalRequestedTimes.at > latestJournalCancelAt) &&
    (!schedule || latestJournalRequestedTimes.at > schedule.updatedAt)
  ) {
    const reqTimes = latestJournalRequestedTimes.times;
    schedule = {
      id: schedule?.id || `sched:${input.activityId}`,
      activityId: input.activityId,
      activityName: input.activityName,
      status: "active",
      timesPerDay: timesPerDay ?? reqTimes.length,
      frequencyLabel: latestRecFreq
        ? formatFrequencyLabel(latestRecFreq, timesPerDay ?? reqTimes.length)
        : reqTimes.length >= 2
          ? `${reqTimes.length} times a day`
          : "Daily",
      slots: reqTimes,
      timezone,
      channel: input.hasPushChannel ? "web_push" : "in_app_only",
      lockScreenDetail: schedule?.lockScreenDetail || "minimal",
      quietHours: schedule?.quietHours || null,
      updatedAt: latestJournalRequestedTimes.at,
    };
  }

  // Frequency change supersedes stale times safely!
  if (
    schedule &&
    schedule.status === "active" &&
    timesPerDay !== null &&
    schedule.slots.length > 0 &&
    schedule.slots.length !== timesPerDay &&
    latestJournalFreqAt > schedule.updatedAt
  ) {
    schedule = {
      ...schedule,
      timesPerDay,
      supersededSlots: schedule.slots,
      slots: [],
      needsTimeReconfirmation: true,
      status: "unconfigured",
    };
  }

  // Auto-clear paused_today when local date rolls over to next day
  if (schedule && schedule.status === "paused_today" && schedule.pausedOnDay && schedule.pausedOnDay !== dateKey) {
    schedule = {
      ...schedule,
      status: "active",
      pausedOnDay: null,
    };
  }

  const effectiveTimesPerDay = timesPerDay ?? schedule?.timesPerDay ?? (schedule?.slots.length ? schedule.slots.length : null);
  const frequencyLabel =
    latestRecFreq
      ? formatFrequencyLabel(latestRecFreq, effectiveTimesPerDay)
      : schedule?.frequencyLabel || (effectiveTimesPerDay && effectiveTimesPerDay >= 2 ? `${effectiveTimesPerDay} times a day` : null);

  // Reconcile today's logged sessions
  const { loggedCount, explicitSlotCompletions } = reconcileDailySessionCount(
    input.history,
    dateKey,
    timezone,
  );

  // Build override map for today's occurrences
  const overridesByKey = new Map<string, ReminderOccurrenceOverride[]>();
  for (const ov of input.occurrenceOverrides || []) {
    if (ov.activityId !== input.activityId || ov.dateKey !== dateKey) continue;
    const list = overridesByKey.get(ov.occurrenceKey) || [];
    list.push(ov);
    overridesByKey.set(ov.occurrenceKey, list);
  }
  for (const list of overridesByKey.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at));
  }

  const slots = schedule ? sanitizeClockSlots(schedule.slots) : [];
  const activeDayParts: DayPart[] =
    schedule?.status === "stopped"
      ? []
      : journalDayPartDate && journalDayPartDate !== dateKey
        ? []
        : sanitizeDayParts(journalDayParts);
  const todaySkippedParts = skippedDayPartsByDate[dateKey] || new Set<DayPart>();
  const targetCount =
    slots.length > 0
      ? slots.length
      : activeDayParts.length > 0
        ? activeDayParts.length
        : effectiveTimesPerDay;

  const occurrences: EvaluatedOccurrence[] = [];
  let explicitCompletedCount = 0;

  // Pass 1: build raw occurrence statuses from explicit overrides
  type RawSlotAction = "open" | "completed" | "skipped" | "snoozed" | "cancelled";
  const rawSlots = slots.map((slot) => {
    const occurrenceKey = buildOccurrenceKey(input.activityId, dateKey, slot);
    const ovs = overridesByKey.get(occurrenceKey) || [];
    const scheduledAtIso = slotToUtcIso(dateKey, slot, schedule?.timezone || timezone);
    let actionStatus: RawSlotAction = "open";
    let snoozeUntilIso: string | null = null;
    let deliveryStatus: DeliveryReceiptStatus = "none";
    let noteId: string | null = null;
    let changeId: string | null = null;

    if (explicitSlotCompletions.has(occurrenceKey)) {
      actionStatus = "completed";
    }

    for (const ov of ovs) {
      if (ov.action === "delivery" && ov.deliveryStatus) {
        deliveryStatus = ov.deliveryStatus;
      } else if (ov.action === "complete") {
        actionStatus = "completed";
        snoozeUntilIso = null;
        noteId = ov.noteId || null;
        changeId = ov.changeId || null;
      } else if (ov.action === "skip") {
        actionStatus = "skipped";
        snoozeUntilIso = null;
        changeId = ov.changeId || null;
      } else if (ov.action === "snooze" && ov.snoozeUntilIso) {
        actionStatus = "snoozed";
        snoozeUntilIso = ov.snoozeUntilIso;
        changeId = ov.changeId || null;
      } else if (ov.action === "cancel") {
        actionStatus = "cancelled";
        snoozeUntilIso = null;
        changeId = ov.changeId || null;
      }
    }

    if (actionStatus === "completed") explicitCompletedCount += 1;
    return {
      occurrenceKey,
      slot,
      scheduledAtIso,
      actionStatus: actionStatus as RawSlotAction,
      snoozeUntilIso,
      deliveryStatus,
      noteId,
      changeId,
    };
  });

  // Pass 2: assign unassigned logged sessions (including early sessions & daily-total updates)
  // onto open/snoozed slots in chronological order so satisfied reminders NEVER fire again!
  let remainingUnassignedLogs = Math.max(0, loggedCount - explicitCompletedCount);
  const nowMs = now.getTime();
  const isScheduleActive = schedule?.status === "active";

  for (const raw of rawSlots) {
    let status: ReminderOccurrenceStatus = "upcoming";
    const effectiveAtIso = raw.snoozeUntilIso || raw.scheduledAtIso;
    const effectiveMs = Date.parse(effectiveAtIso);
    const effectiveLocalHHmm = localClockInTz(effectiveAtIso, schedule?.timezone || timezone);
    const inQuietHours = isWithinQuietHours(effectiveLocalHHmm, schedule?.quietHours || null);

    if (raw.actionStatus === "completed") {
      status = "completed";
    } else if (raw.actionStatus === "skipped") {
      status = "skipped";
    } else if (raw.actionStatus === "cancelled" || schedule?.status === "stopped") {
      status = "cancelled";
    } else if (remainingUnassignedLogs > 0) {
      status = "completed";
      remainingUnassignedLogs -= 1;
    } else if (!isScheduleActive) {
      status = "upcoming";
    } else if (raw.actionStatus === "snoozed" && raw.snoozeUntilIso) {
      const snoozeMs = Date.parse(raw.snoozeUntilIso);
      if (Number.isFinite(snoozeMs) && nowMs < snoozeMs) {
        status = "snoozed";
      } else if (Number.isFinite(snoozeMs) && nowMs - snoozeMs <= expiryMs) {
        status = "due";
      } else {
        status = "expired";
      }
    } else {
      if (nowMs < effectiveMs) {
        status = "upcoming";
      } else if (nowMs - effectiveMs <= expiryMs) {
        status = "due";
      } else {
        status = "expired";
      }
    }

    occurrences.push({
      occurrenceKey: raw.occurrenceKey,
      scheduleId: schedule?.id || `sched:${input.activityId}`,
      activityId: input.activityId,
      activityName: input.activityName,
      dateKey,
      slot: raw.slot,
      slotLabel: formatSlotTime(raw.slot),
      scheduledAtIso: raw.scheduledAtIso,
      effectiveAtIso,
      status,
      snoozeUntilIso: raw.snoozeUntilIso,
      snoozeLabel: raw.snoozeUntilIso ? formatTimeInTimezone(raw.snoozeUntilIso, schedule?.timezone || timezone) : null,
      deliveryStatus: raw.deliveryStatus,
      inQuietHours,
      noteId: raw.noteId,
      changeId: raw.changeId,
    });
  }

  // Evaluate broad day-part states (deduplicating against overlapping exact clock slots!)
  const exactCoveredParts = new Map<DayPart, string>();
  for (const s of slots) {
    const overlap = clockSlotOverlapsDayPart(s);
    if (overlap && !exactCoveredParts.has(overlap)) {
      exactCoveredParts.set(overlap, formatSlotTime(s));
    }
  }

  let broadLogsRemaining = slots.length === 0 ? loggedCount : 0;
  const dayPartStates: DayPartState[] = activeDayParts.map((part) => {
    const label = formatDayPart(part);
    const exactLabel = exactCoveredParts.get(part);
    if (exactLabel) {
      return { part, label, status: "covered_by_exact", exactSlotLabel: exactLabel };
    }
    if (todaySkippedParts.has(part) || schedule?.status === "paused_today") {
      return { part, label, status: "skipped" };
    }
    if (broadLogsRemaining > 0) {
      broadLogsRemaining -= 1;
      return { part, label, status: "completed" };
    }
    return { part, label, status: "remaining" };
  });

  const remainingDayParts = dayPartStates
    .filter((s) => s.status === "remaining")
    .map((s) => s.part);
  const hasTimedAlerts = Boolean(isScheduleActive && slots.length > 0);
  const broadSkippedCount = dayPartStates.filter((s) => s.status === "skipped").length;

  const skippedCount = occurrences.filter((o) => o.status === "skipped").length + (slots.length === 0 ? broadSkippedCount : 0);
  const openOccurrences = occurrences.filter(
    (o) => o.status === "due" || o.status === "snoozed" || o.status === "upcoming",
  );
  const allResolvedToday =
    (targetCount !== null && targetCount > 0 && loggedCount >= targetCount) ||
    (occurrences.length > 0 && openOccurrences.length === 0 && occurrences.some((o) => o.status === "completed" || o.status === "skipped")) ||
    (slots.length === 0 && activeDayParts.length > 0 && remainingDayParts.length === 0 && dayPartStates.some((s) => s.status === "completed" || s.status === "skipped"));

  // Reserve "Due now" strictly for actually scheduled exact occurrences — never broad day parts!
  const dueOccurrence =
    !allResolvedToday && isScheduleActive && slots.length > 0
      ? occurrences.find((o) => o.status === "due") || null
      : null;

  const nextOccurrence =
    !allResolvedToday && isScheduleActive && slots.length > 0
      ? occurrences.find((o) => o.status === "snoozed" || o.status === "upcoming") || null
      : null;

  const nextTomorrowLabel =
    isScheduleActive && slots.length > 0 && (allResolvedToday || (!dueOccurrence && !nextOccurrence))
      ? `Tomorrow at ${formatSlotTime(slots[0])}`
      : null;

  // Build concise grounded status line
  let statusLine = "";
  if (schedule?.status === "stopped") {
    statusLine =
      loggedCount > 0 && targetCount
        ? `${loggedCount} of ${targetCount} logged · Reminders off`
        : "Reminders stopped · Memory kept";
  } else if (schedule?.status === "paused") {
    statusLine =
      loggedCount > 0 && targetCount
        ? `${loggedCount} of ${targetCount} logged · Reminders paused`
        : "Reminders paused";
  } else if (schedule?.status === "paused_today") {
    statusLine =
      loggedCount > 0 && targetCount
        ? `${loggedCount} of ${targetCount} logged · Paused for today`
        : "Reminders paused for today";
  } else if (allResolvedToday && targetCount) {
    statusLine = nextTomorrowLabel
      ? `${loggedCount} of ${targetCount} logged today · Next ${nextTomorrowLabel.toLowerCase()}`
      : `${loggedCount} of ${targetCount} logged today`;
  } else if (dueOccurrence) {
    statusLine = targetCount
      ? `${loggedCount} of ${targetCount} logged · Due at ${dueOccurrence.slotLabel}`
      : `Due at ${dueOccurrence.slotLabel}`;
  } else if (nextOccurrence) {
    const nextStr =
      nextOccurrence.status === "snoozed" && nextOccurrence.snoozeLabel
        ? `Snoozed until ${nextOccurrence.snoozeLabel}`
        : `Next reminder at ${nextOccurrence.slotLabel}`;
    statusLine = targetCount
      ? `${loggedCount} of ${targetCount} logged · ${nextStr}`
      : nextStr;
  } else if (activeDayParts.length > 0 && slots.length === 0) {
    if (loggedCount > 0 && targetCount && remainingDayParts.length > 0) {
      statusLine = `${loggedCount} of ${targetCount} logged · ${formatDayPartsList(remainingDayParts)} remaining`;
    } else if (remainingDayParts.length > 0) {
      statusLine = `${formatDayPartsList(remainingDayParts)} · No timed alert set`;
    } else {
      statusLine = `${formatDayPartsList(activeDayParts)} · No timed alert set`;
    }
  } else if (journalDayPartDate && journalDayPartDate > dateKey && journalDayParts.length > 0 && slots.length === 0) {
    statusLine = `Tomorrow ${formatDayPartsList(journalDayParts).toLowerCase()} · No timed alert set`;
  } else if (effectiveTimesPerDay && effectiveTimesPerDay >= 2 && slots.length === 0) {
    statusLine = `${effectiveTimesPerDay} times a day · Choose reminder times`;
  } else if (frequencyLabel && slots.length === 0) {
    statusLine = `${frequencyLabel} · Choose reminder times`;
  } else if (loggedCount > 0) {
    statusLine = `${loggedCount} ${loggedCount === 1 ? "session" : "sessions"} logged today`;
  } else {
    statusLine = "No reminder set";
  }

  let bellLabel: string | null = null;
  if (schedule) {
    if (schedule.status === "active") {
      if (dueOccurrence) bellLabel = `Due ${dueOccurrence.slotLabel}`;
      else if (nextOccurrence) {
        bellLabel =
          nextOccurrence.status === "snoozed" && nextOccurrence.snoozeLabel
            ? `Snoozed · ${nextOccurrence.snoozeLabel}`
            : `Next · ${nextOccurrence.slotLabel}`;
      } else if (nextTomorrowLabel) {
        bellLabel = nextTomorrowLabel;
      } else if (remainingDayParts.length > 0) {
        bellLabel = formatDayPartsList(remainingDayParts);
      }
    } else if (schedule.status === "paused" || schedule.status === "paused_today") {
      bellLabel = schedule.status === "paused_today" ? "Paused today" : "Paused";
    } else if (schedule.status === "stopped") {
      bellLabel = "Alerts off";
    }
  } else if (activeDayParts.length > 0) {
    bellLabel = formatDayPartsList(activeDayParts);
  }

  const needsTimeSelection =
    Boolean(effectiveTimesPerDay || frequencyLabel) &&
    slots.length === 0 &&
    activeDayParts.length === 0 &&
    schedule?.status !== "stopped" &&
    schedule?.status !== "paused";

  const needsReminderOffer =
    !effectiveTimesPerDay &&
    !frequencyLabel &&
    slots.length === 0 &&
    activeDayParts.length === 0 &&
    !schedule;

  return {
    activityId: input.activityId,
    activityName: input.activityName,
    dateKey,
    timezone,
    schedule,
    timesPerDay: effectiveTimesPerDay,
    frequencyLabel,
    loggedCount,
    targetCount,
    skippedCount,
    allResolvedToday,
    dueOccurrence,
    nextOccurrence,
    nextTomorrowLabel,
    occurrences,
    dayParts: activeDayParts,
    remainingDayParts,
    dayPartStates,
    hasTimedAlerts,
    statusLine,
    bellLabel,
    needsTimeSelection,
    needsReminderOffer,
  };
}

/**
 * Builds the privacy-preserving Web Push notification payload.
 * Minimizes lock-screen content by default ("August · You have a reminder");
 * includes activity details ONLY when user explicitly opted in!
 */
export function buildPushNotificationPayload(input: {
  occurrenceKey: string;
  activityId: string;
  activityName: string;
  slotLabel: string;
  lockScreenDetail: LockScreenDetail;
  loggedCount?: number;
  targetCount?: number | null;
}) {
  const minimal = input.lockScreenDetail !== "detailed";
  const url = `/activities/${encodeURIComponent(input.activityId)}?fromNotification=1&occurrence=${encodeURIComponent(input.occurrenceKey)}`;
  return {
    title: minimal ? "August" : input.activityName,
    body: minimal
      ? "You have a reminder"
      : input.targetCount && input.targetCount > 1
        ? `${input.slotLabel} reminder · ${input.loggedCount ?? 0} of ${input.targetCount} logged`
        : `${input.slotLabel} reminder`,
    tag: input.occurrenceKey,
    occurrenceKey: input.occurrenceKey,
    activityId: input.activityId,
    url,
    timestamp: Date.now(),
  };
}
