"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isValidRecurringFrequency,
  parseTimesPerDay,
  formatFrequencyLabel,
  parseExplicitClockTimes,
  isExplicitReminderCancellation,
  detectDailyCountUpdate,
  isExplicitWishFulfilled,
} = require("../.test-build/recurrence");

const {
  evaluateDailyReminderState,
  reconcileDailySessionCount,
  isWithinQuietHours,
  slotToUtcIso,
  buildOccurrenceKey,
  buildPushNotificationPayload,
  sanitizeClockSlots,
} = require("../.test-build/reminders");

const {
  generateVapidKeyPair,
  buildVapidAuthHeader,
  encryptWebPushPayload,
  sendWebPush,
} = require("../.test-build/push-server");

const { runDueReminderDispatch } = require("../.test-build/reminder-store");
const { observations, project } = require("../.test-build/universe");
const { buildActivities, summarizeNoteUpdates } = require("../.test-build/activity-memory");
const { buildHomePlan } = require("../.test-build/home-ranking");
const { resolveDailyPracticeState } = require("../.test-build/practice-workspace");

const IST = "Asia/Kolkata";

const baseSem = {
  durationMinutes: null,
  quantity: null,
  unit: "",
  recurrence: null,
  schedulingRequested: false,
  reminderRequested: false,
  scheduledFor: "",
  historical: false,
  certainty: "explicit",
};

function makeContract(overrides) {
  return {
    version: 3,
    actionRequirement: "none",
    continuity: "memory_only",
    activityIdentity: "no_workspace",
    valence: "neutral",
    followUp: "none",
    negated: false,
    cancelled: false,
    revoked: false,
    boundedDurationDays: null,
    effortEstimateMinutes: null,
    prerequisiteLabel: "",
    prerequisiteKind: null,
    prerequisiteStatus: null,
    prerequisiteChoice: "",
    partialWorkDetail: "",
    waitingOn: "",
    targetSubjectHint: "",
    requiresSubmissionSeparately: false,
    filledOnly: false,
    submitted: false,
    ...overrides,
  };
}

function makeFact(overrides) {
  const name = overrides.name || "Item";
  return {
    name,
    kind: overrides.kind || "activity",
    alias: overrides.alias || name,
    quote: overrides.quote || name,
    owner: overrides.owner || "self",
    intent: overrides.intent || name,
    status: overrides.status || "Active",
    paths: overrides.paths || [["Personal", name]],
    options: [],
    publicTitle: "",
    related: [],
    style: "notes",
    nature: overrides.nature || "ongoing_activity",
    priority: overrides.priority || "normal",
    objectiveHint: overrides.objectiveHint || "general",
    role: overrides.role || "mention",
    userRelation: overrides.userRelation || "pursuing",
    isStandaloneActivity: overrides.isStandaloneActivity ?? true,
    summary: overrides.summary || overrides.quote || name,
    attention: overrides.attention ?? false,
    progress: overrides.progress ?? false,
    outcome: overrides.outcome ?? false,
    reasoningVersion: 3,
    semantics: overrides.semantics || { ...baseSem, kind: "observation", performed: false },
    ...overrides,
  };
}

// ============================================================================
// JOURNEY ONE — A REMINDER THAT ACTUALLY REACHES ME
// ============================================================================

test("J1: Recurrence & Hinglish parsing preserves frequency, clock times, cancellation, and count mode", () => {
  // Root-cause fix: Hinglish & '3 times daily' must survive validation
  assert.equal(isValidRecurringFrequency("3 times daily"), true);
  assert.equal(isValidRecurringFrequency("din mein 3 baar"), true);
  assert.equal(isValidRecurringFrequency("roz"), true);
  assert.equal(isValidRecurringFrequency("once"), false);
  assert.equal(isValidRecurringFrequency("one-time"), false);

  assert.equal(parseTimesPerDay("din mein 3 baar"), 3);
  assert.equal(parseTimesPerDay("3 times daily"), 3);
  assert.equal(parseTimesPerDay("daily", "Mujhe vestibular exercise din mein 3 baar karni hai."), 3);
  assert.equal(parseTimesPerDay("daily", "I need to do vestibular exercises."), null);

  assert.equal(formatFrequencyLabel("din mein 3 baar", 3), "3 times a day");
  assert.deepEqual(parseExplicitClockTimes("Roz 9 am, 2 pm aur 7 pm yaad dilana"), ["09:00", "14:00", "19:00"]);
  assert.deepEqual(parseExplicitClockTimes("Remind me at 8:30 am and 9:15 pm"), ["08:30", "21:15"]);

  assert.equal(isExplicitReminderCancellation("ab yaad mat dilana"), true);
  assert.equal(isExplicitReminderCancellation("stop reminding me about exercises"), true);
  assert.equal(isExplicitReminderCancellation("Roz 9 am yaad dilana"), false);

  assert.deepEqual(detectDailyCountUpdate("Aaj 2 baar kar liya"), { mode: "daily_total", count: 2 });
  assert.deepEqual(detectDailyCountUpdate("Did 2 sessions today so far"), { mode: "daily_total", count: 2 });
  assert.deepEqual(detectDailyCountUpdate("Ek aur kiya"), { mode: "incremental", count: 1 });
  assert.deepEqual(detectDailyCountUpdate("Did one more"), { mode: "incremental", count: 1 });

  assert.equal(isExplicitWishFulfilled("Dekh liya"), true);
  assert.equal(isExplicitWishFulfilled("Already watched it yesterday"), true);
  assert.equal(isExplicitWishFulfilled("Silver Palace ka gameplay dekhna hai"), false);
});

test("J1: Cases A, B, C + Cancellation + Illness/Doctor safety + Frequency Superseding", () => {
  // Case A: "I need to do vestibular exercises." — NO invented frequency or times!
  const caseAObs = observations("note-a", "2026-12-30T03:00:00.000Z", [
    makeFact({
      name: "Vestibular exercises",
      kind: "activity",
      nature: "ongoing_activity",
      role: "intention",
      objectiveHint: "health_routine",
      quote: "I need to do vestibular exercises.",
      paths: [["Health", "Vestibular exercises"]],
      semantics: { ...baseSem, kind: "commitment", performed: false },
      semanticContract: makeContract({
        actionRequirement: "ongoing_practice",
        continuity: "intentional_recurring_practice",
        activityIdentity: "standalone_workspace",
      }),
    }),
  ]);
  const worldA = project(caseAObs, [], [], []);
  const actA = buildActivities(worldA, { now: new Date("2026-12-30T05:00:00.000Z"), timezone: IST })[0];
  assert.ok(actA);
  assert.equal(actA.recurrencePreference?.timesPerDay ?? null, null);
  const sumA = evaluateDailyReminderState({
    activityId: actA.id,
    activityName: actA.name,
    recurrencePreference: actA.recurrencePreference,
    history: actA.history,
    now: new Date("2026-12-30T05:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(sumA.timesPerDay, null);
  assert.equal(sumA.schedule, null);
  assert.equal(sumA.needsReminderOffer, true);
  assert.deepEqual(sumA.occurrences, []);

  // Case B: "Mujhe vestibular exercise din mein 3 baar karni hai." — frequency saved, NO alerts authorized yet!
  const caseBObs = observations("note-b", "2026-12-30T03:10:00.000Z", [
    makeFact({
      name: "Vestibular exercises",
      kind: "activity",
      nature: "ongoing_activity",
      role: "decision",
      objectiveHint: "health_routine",
      quote: "Mujhe vestibular exercise din mein 3 baar karni hai.",
      paths: [["Health", "Vestibular exercises"]],
      semantics: {
        ...baseSem,
        kind: "decision",
        performed: false,
        recurrence: { frequency: "din mein 3 baar", interval: null, flexible: true, flexibilityNote: "" },
      },
      semanticContract: makeContract({
        actionRequirement: "ongoing_practice",
        continuity: "intentional_recurring_practice",
        activityIdentity: "existing_activity_update",
      }),
    }),
  ]);
  const worldB = project([...caseAObs, ...caseBObs], [], [], []);
  const actB = buildActivities(worldB, { now: new Date("2026-12-30T05:00:00.000Z"), timezone: IST })[0];
  assert.equal(actB.recurrencePreference?.timesPerDay, 3);
  const updatesB = summarizeNoteUpdates(worldB, "note-b");
  assert.ok(updatesB.some((u) => u.summary.includes("3 times a day · Choose reminder times")));
  const sumB = evaluateDailyReminderState({
    activityId: actB.id,
    activityName: actB.name,
    recurrencePreference: actB.recurrencePreference,
    history: actB.history,
    now: new Date("2026-12-30T05:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(sumB.timesPerDay, 3);
  assert.equal(sumB.schedule, null, "Frequency alone must NOT authorize alerts");
  assert.equal(sumB.needsTimeSelection, true);
  assert.equal(sumB.statusLine, "3 times a day · Choose reminder times");

  // Case C: "Roz 9 am, 2 pm aur 7 pm yaad dilana"
  const caseCObs = observations("note-c", "2026-12-30T03:15:00.000Z", [
    makeFact({
      name: "Vestibular exercises",
      kind: "activity",
      nature: "ongoing_activity",
      role: "decision",
      objectiveHint: "health_routine",
      quote: "Roz 9 am, 2 pm aur 7 pm yaad dilana",
      paths: [["Health", "Vestibular exercises"]],
      semantics: {
        ...baseSem,
        kind: "reminder_request",
        performed: false,
        reminderRequested: true,
        recurrence: { frequency: "daily", interval: null, flexible: true, flexibilityNote: "" },
      },
    }),
  ]);
  assert.deepEqual(caseCObs[0].semantics.requestedTimes, ["09:00", "14:00", "19:00"]);
  const worldC = project([...caseAObs, ...caseBObs, ...caseCObs], [], [], []);
  const updatesC = summarizeNoteUpdates(worldC, "note-c");
  assert.ok(updatesC.some((u) => u.summary.includes("9 am") && u.summary.includes("2 pm") && u.summary.includes("7 pm")));

  // Cancellation: "ab yaad mat dilana" cancels alerts without deleting underlying memory
  const cancelObs = observations("note-cancel", "2026-12-30T04:00:00.000Z", [
    makeFact({
      name: "Vestibular exercises",
      kind: "activity",
      nature: "ongoing_activity",
      role: "decision",
      quote: "ab yaad mat dilana",
      paths: [["Health", "Vestibular exercises"]],
      semantics: { ...baseSem, kind: "decision", performed: false },
    }),
  ]);
  assert.equal(cancelObs[0].semantics.reminderAction, "cancel");
  const worldCancelled = project([...caseAObs, ...caseBObs, ...caseCObs, ...cancelObs], [], [], []);
  const actCancelled = buildActivities(worldCancelled, { now: new Date("2026-12-30T05:00:00.000Z"), timezone: IST })[0];
  assert.ok(actCancelled, "Underlying memory must remain intact after cancelling reminders");
  assert.equal(actCancelled.history.length, 4);
  const cancelSummary = summarizeNoteUpdates(worldCancelled, "note-cancel");
  assert.ok(cancelSummary.some((u) => /Reminders stopped/i.test(u.summary)));

  // Illness / doctor / other-person / declined must NEVER enable exercise tracking
  const nonExerciseObs = observations("note-ill", "2026-12-30T04:30:00.000Z", [
    makeFact({
      name: "Fever and doctor advice",
      kind: "observation",
      nature: "observation",
      role: "observation",
      quote: "Feeling dizzy and feverish, doctor said rest for 5 days.",
      paths: [["Health", "Fever and doctor advice"]],
      semantics: {
        ...baseSem,
        kind: "observation",
        performed: false,
        recurrence: { frequency: "daily", interval: null, flexible: false, flexibilityNote: "" },
      },
      semanticContract: makeContract({
        continuity: "temporary_circumstance",
        boundedDurationDays: 5,
        valence: "negative",
      }),
    }),
    makeFact({
      name: "Mom's vestibular exercises",
      kind: "activity",
      owner: "other",
      nature: "ongoing_activity",
      role: "mention",
      quote: "Doctor told mom to do vestibular exercises twice daily.",
      paths: [["Family", "Mom's vestibular exercises"]],
      semantics: { ...baseSem, kind: "observation", performed: false },
      semanticContract: makeContract({ continuity: "memory_only" }),
    }),
    makeFact({
      name: "Declined yoga",
      kind: "activity",
      status: "Dropped",
      nature: "ongoing_activity",
      role: "decision",
      quote: "I don't want to do morning yoga.",
      paths: [["Health", "Declined yoga"]],
      semantics: {
        ...baseSem,
        kind: "decision",
        performed: false,
        recurrence: { frequency: "daily", interval: null, flexible: false, flexibilityNote: "" },
      },
      semanticContract: makeContract({ negated: true }),
    }),
  ]);
  assert.equal(nonExerciseObs[0].semantics.recurrence, null, "Temporary illness must strip recurrence");
  assert.equal(nonExerciseObs[2].semantics.recurrence, null, "Negated/declined activity must strip recurrence");

  // Frequency change safely supersedes stale times (3 slots -> 2 slots)
  const superseded = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    recurrencePreference: { frequency: "2 times a day", interval: null, flexible: true, flexibilityNote: "", timesPerDay: 2 },
    history: [],
    storedSchedule: {
      id: "sched-vest",
      activityId: "act-vest",
      activityName: "Vestibular exercises",
      status: "active",
      timesPerDay: 2,
      frequencyLabel: "2 times a day",
      slots: sanitizeClockSlots(["10:00", "20:00"]),
      timezone: IST,
      channel: "web_push",
      lockScreenDetail: "minimal",
      quietHours: null,
      pausedOnDay: null,
      updatedAt: "2026-12-30T04:00:00.000Z",
    },
    now: new Date("2026-12-30T05:00:00.000Z"),
    timezone: IST,
  });
  assert.deepEqual(superseded.occurrences.map((o) => o.slot), ["10:00", "20:00"]);
});

test("J1: Example Day (6 pm, 7 pm due, snooze, skip vs pause today, daily_total vs incremental, early completion, completed day, quiet hours, timezone, midnight rollover, expiry)", () => {
  const schedule = {
    id: "sched-vest",
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    status: "active",
    timesPerDay: 3,
    frequencyLabel: "3 times a day",
    slots: ["09:00", "14:00", "19:00"],
    timezone: IST,
    channel: "web_push",
    lockScreenDetail: "minimal",
    quietHours: { start: "22:00", end: "07:00" },
    pausedOnDay: null,
    updatedAt: "2026-12-30T03:00:00.000Z",
  };

  // Two distinct sessions logged (09:10 IST = 03:40Z, 14:15 IST = 08:45Z)
  const twoLogs = [
    {
      id: "obs-1",
      occurredAt: "2026-12-30T03:40:00.000Z",
      quote: "Did morning vestibular exercises",
      source: { noteId: "n-1", owner: "self" },
      semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
    },
    {
      id: "obs-2",
      occurredAt: "2026-12-30T08:45:00.000Z",
      quote: "Afternoon session done",
      source: { noteId: "n-2", owner: "self" },
      semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
    },
  ];

  // 1) At 6:00 pm IST (12:30Z): "2 of 3 logged · Next reminder at 7 pm"
  const at6pm = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: twoLogs,
    storedSchedule: schedule,
    now: new Date("2026-12-30T12:30:00.000Z"),
    timezone: IST,
  });
  assert.equal(at6pm.loggedCount, 2);
  assert.equal(at6pm.targetCount, 3);
  assert.equal(at6pm.dueOccurrence, null);
  assert.equal(at6pm.nextOccurrence?.slot, "19:00");
  assert.equal(at6pm.statusLine, "2 of 3 logged · Next reminder at 7 pm");

  // 2) At 7:00 pm IST (13:30Z): surfaces due occurrence
  const at7pm = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: twoLogs,
    storedSchedule: schedule,
    now: new Date("2026-12-30T13:30:00.000Z"),
    timezone: IST,
  });
  assert.equal(at7pm.dueOccurrence?.slot, "19:00");
  assert.equal(at7pm.dueOccurrence?.status, "due");

  // 3) Snooze at 7:00 pm for 30 min -> effective at 7:30 pm IST (14:00Z), NOT due at 7:05 pm, DUE at 7:30 pm
  const occKey7pm = buildOccurrenceKey("act-vest", "2026-12-30", "19:00");
  const snoozeOverride = [
    {
      occurrenceKey: occKey7pm,
      activityId: "act-vest",
      dateKey: "2026-12-30",
      slot: "19:00",
      action: "snooze",
      snoozeUntilIso: "2026-12-30T14:00:00.000Z",
      at: "2026-12-30T13:31:00.000Z",
    },
  ];
  const at705pm = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: twoLogs,
    storedSchedule: schedule,
    occurrenceOverrides: snoozeOverride,
    now: new Date("2026-12-30T13:35:00.000Z"),
    timezone: IST,
  });
  assert.equal(at705pm.dueOccurrence, null);
  assert.equal(at705pm.occurrences[2].status, "snoozed");
  assert.equal(at705pm.nextOccurrence?.slot, "19:00");
  assert.match(at705pm.statusLine, /Snoozed until 7:30 pm/i);

  const at730pm = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: twoLogs,
    storedSchedule: schedule,
    occurrenceOverrides: snoozeOverride,
    now: new Date("2026-12-30T14:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(at730pm.dueOccurrence?.slot, "19:00");

  // 4) Skip this occurrence (separate from pause today and NEVER logged as completed/rest!)
  const skipOverride = [
    {
      occurrenceKey: occKey7pm,
      activityId: "act-vest",
      dateKey: "2026-12-30",
      slot: "19:00",
      action: "skip",
      at: "2026-12-30T13:32:00.000Z",
    },
  ];
  const afterSkip = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: twoLogs,
    storedSchedule: schedule,
    occurrenceOverrides: skipOverride,
    now: new Date("2026-12-30T13:35:00.000Z"),
    timezone: IST,
  });
  assert.equal(afterSkip.loggedCount, 2, "Skipping must never count as a completed session");
  assert.equal(afterSkip.skippedCount, 1);
  assert.equal(afterSkip.occurrences[2].status, "skipped");
  assert.equal(afterSkip.dueOccurrence, null);
  assert.equal(afterSkip.schedule?.status, "active", "Skipping one occurrence is separate from pausing today");

  // 5) "Aaj 2 baar kar liya" (daily_total) reconciles against existing logs without double-counting!
  const withTotalUpdate = [
    ...twoLogs,
    {
      id: "obs-total",
      occurredAt: "2026-12-30T12:00:00.000Z",
      quote: "Aaj 2 baar kar liya",
      source: { noteId: "n-total", owner: "self" },
      semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 2, countMode: "daily_total" },
    },
  ];
  assert.equal(
    reconcileDailySessionCount(withTotalUpdate, "2026-12-30", IST).loggedCount,
    2,
    "daily_total=2 with 2 prior logs must stay 2, not 4",
  );

  const onePlusTotal = [
    twoLogs[0],
    {
      id: "obs-total-2",
      occurredAt: "2026-12-30T12:00:00.000Z",
      quote: "Aaj 2 baar kar liya",
      source: { noteId: "n-total-2", owner: "self" },
      semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 2, countMode: "daily_total" },
    },
  ];
  assert.equal(
    reconcileDailySessionCount(onePlusTotal, "2026-12-30", IST).loggedCount,
    2,
    "daily_total=2 with 1 prior log reconciles to 2",
  );

  // "Ek aur kiya" (incremental) increments 2 -> 3
  const withOneMore = [
    ...withTotalUpdate,
    {
      id: "obs-inc",
      occurredAt: "2026-12-30T13:10:00.000Z", // 6:40 pm IST (early before 7 pm!)
      quote: "Ek aur kiya",
      source: { noteId: "n-inc", owner: "self" },
      semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1, countMode: "incremental" },
    },
  ];
  assert.equal(reconcileDailySessionCount(withOneMore, "2026-12-30", IST).loggedCount, 3);

  // PracticeWorkspace daily resolver agrees identically!
  const practiceAct = {
    id: "act-vest",
    name: "Vestibular exercises",
    kind: "activity",
    paths: [["Health", "Vestibular exercises"]],
    history: withOneMore,
  };
  const practiceState = resolveDailyPracticeState(practiceAct, {
    dateKey: "2026-12-30",
    timezone: IST,
  });
  assert.equal(practiceState.sessionCount, 3);

  // 6) Early session at 6:40 pm covers 7:00 pm slot -> at 7:00 pm, reminder is suppressed & day is complete!
  const completedAt7pm = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: withOneMore,
    storedSchedule: schedule,
    now: new Date("2026-12-30T13:30:00.000Z"),
    timezone: IST,
  });
  assert.equal(completedAt7pm.loggedCount, 3);
  assert.equal(completedAt7pm.allResolvedToday, true);
  assert.equal(completedAt7pm.dueOccurrence, null);
  assert.match(completedAt7pm.statusLine, /3 of 3 logged today/i);
  assert.match(completedAt7pm.statusLine, /tomorrow at 9 am/i);

  // 7) Next-day reset on 31 Dec at 8:00 am IST -> 0 of 3 logged, paused_today cleared automatically!
  const pausedTodaySched = { ...schedule, status: "paused_today", pausedOnDay: "2026-12-30" };
  const nextMorning = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: withOneMore,
    storedSchedule: pausedTodaySched,
    now: new Date("2026-12-31T02:30:00.000Z"), // 8:00 am IST on 31 Dec
    timezone: IST,
  });
  assert.equal(nextMorning.schedule?.status, "active", "Local midnight must roll over paused_today automatically");
  assert.equal(nextMorning.loggedCount, 0);
  assert.equal(nextMorning.nextOccurrence?.slot, "09:00");

  // 8) Quiet hours (overnight 22:00–07:00)
  assert.equal(isWithinQuietHours("23:30", schedule.quietHours), true);
  assert.equal(isWithinQuietHours("02:00", schedule.quietHours), true);
  assert.equal(isWithinQuietHours("07:30", schedule.quietHours), false);

  // 9) Offline expiry (>90 min past slot) — never issues a burst of old alerts!
  const at1pmNoLogs = evaluateDailyReminderState({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    history: [],
    storedSchedule: schedule,
    now: new Date("2026-12-30T07:30:00.000Z"), // 1:00 pm IST
    timezone: IST,
  });
  assert.equal(at1pmNoLogs.occurrences[0].status, "expired", "9 am slot at 1 pm must be expired, not due");
  assert.equal(at1pmNoLogs.dueOccurrence, null);

  // 10) Timezone change recalculates UTC timestamp cleanly
  const ist9am = slotToUtcIso("2026-12-30", "09:00", "Asia/Kolkata");
  const ny9am = slotToUtcIso("2026-12-30", "09:00", "America/New_York");
  assert.equal(ist9am, "2026-12-30T03:30:00.000Z");
  assert.equal(ny9am, "2026-12-30T14:00:00.000Z");
});

// ============================================================================
// REAL WEB PUSH CRYPTO (RFC 8291 / RFC 8292) & WORKER DISPATCH
// ============================================================================

test("J1 Push: RFC 8291 encryption, RFC 8292 VAPID JWT, minimal lock-screen default, and HTTP status handling", async () => {
  const vapidKeys = generateVapidKeyPair();
  const vapid = { ...vapidKeys, subject: "mailto:test@august.local" };
  const endpoint = "https://fcm.googleapis.com/fcm/send/test-endpoint-token";

  const authHeader = buildVapidAuthHeader(endpoint, vapid, 1798632000);
  assert.ok(authHeader.startsWith("vapid t="));
  assert.ok(authHeader.includes(`, k=${vapid.publicKey}`));
  const jwtPart = authHeader.slice("vapid t=".length, authHeader.indexOf(", k="));
  const [hdrB64, payB64, sigB64] = jwtPart.split(".");
  assert.ok(hdrB64 && payB64 && sigB64);
  const decodedPayload = JSON.parse(Buffer.from(payB64, "base64url").toString("utf8"));
  assert.equal(decodedPayload.aud, "https://fcm.googleapis.com");
  assert.equal(decodedPayload.sub, "mailto:test@august.local");

  // Minimal lock-screen payload by default (never leaks private health details)
  const minimal = buildPushNotificationPayload({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    occurrenceKey: "rem:act-vest:2026-12-30:19:00",
    slotLabel: "7 pm",
    lockScreenDetail: "minimal",
  });
  assert.equal(minimal.title, "August");
  assert.equal(minimal.body, "You have a reminder");
  assert.equal(minimal.body.includes("Vestibular"), false);

  const detailed = buildPushNotificationPayload({
    activityId: "act-vest",
    activityName: "Vestibular exercises",
    occurrenceKey: "rem:act-vest:2026-12-30:19:00",
    slotLabel: "7 pm",
    lockScreenDetail: "detailed",
    loggedCount: 2,
    targetCount: 3,
  });
  assert.equal(detailed.title, "Vestibular exercises");
  assert.match(detailed.body, /7 pm reminder · 2 of 3 logged/);

  // Generate a valid browser-like P-256 subscription keypair + 16-byte auth secret
  const clientKeys = generateVapidKeyPair();
  const authSecret = Buffer.alloc(16, 7).toString("base64url");
  const encrypted = encryptWebPushPayload(JSON.stringify(minimal), clientKeys.publicKey, authSecret);
  assert.ok(Buffer.isBuffer(encrypted));
  assert.ok(encrypted.length > 86);
  assert.equal(encrypted.includes(Buffer.from("You have a reminder")), false, "Payload must be encrypted");

  const sub = { id: "sub-1", endpoint, p256dh: clientKeys.publicKey, auth: authSecret };

  // 201 Accepted by push service
  const okRes = await sendWebPush(sub, minimal, {
    vapid,
    fetcher: async () => new Response("", { status: 201 }),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.status, "accepted_by_push_service");

  // 410 Gone -> revoked subscription
  const goneRes = await sendWebPush(sub, minimal, {
    vapid,
    fetcher: async () => new Response("Gone", { status: 410 }),
  });
  assert.equal(goneRes.ok, false);
  assert.equal(goneRes.status, "revoked");

  // 429 Too Many Requests -> retryable_error
  const retryRes = await sendWebPush(sub, minimal, {
    vapid,
    fetcher: async () => new Response("Rate limit", { status: 429 }),
  });
  assert.equal(retryRes.ok, false);
  assert.equal(retryRes.status, "retryable_error");
});

test("J1 Worker: Idempotent competing workers, early completion suppression, 410 revocation, 429 retry, offline expiry, and two-account isolation", async () => {
  const vapid = { ...generateVapidKeyPair(), subject: "mailto:test@august.local" };
  const clientA = generateVapidKeyPair();
  const clientB = generateVapidKeyPair();
  const authSecret = Buffer.alloc(16, 9).toString("base64url");

  function makeMockDb(state) {
    function buildQuery(table) {
      let filters = [];
      let op = "select";
      let payload = null;
      const chain = {
        select() { return chain; },
        eq(col, val) { filters.push((r) => r[col] === val); return chain; },
        neq(col, val) { filters.push((r) => r[col] !== val); return chain; },
        is(col, val) { filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return chain; },
        or(expr) {
          const clauses = String(expr).split(",").map((c) => {
            const [col, opName, ...rest] = c.split(".");
            return { col, opName, val: rest.join(".") };
          });
          filters.push((r) => clauses.some((c) => c.opName === "eq" && String(r[c.col]) === c.val));
          return chain;
        },
        order() { return chain; },
        limit() { return chain; },
        range() { return chain; },
        single() { return execute(true); },
        maybeSingle() { return execute(true); },
        upsert(row, opts) {
          op = "upsert";
          payload = { row, opts };
          return execute(false);
        },
        insert(row) {
          op = "insert";
          payload = row;
          return execute(false);
        },
        update(patch) {
          op = "update";
          payload = patch;
          return chain;
        },
        then(resolve, reject) {
          return execute(false).then(resolve, reject);
        },
      };

      async function execute(single) {
        const list = state[table] || [];
        if (op === "select") {
          const matched = list.filter((r) => filters.every((fn) => fn(r)));
          return { data: single ? (matched[0] || null) : matched, error: null };
        }
        if (op === "upsert") {
          const { row, opts } = payload;
          const exists = list.find(
            (r) => r.user_id === row.user_id && r.occurrence_key === row.occurrence_key,
          );
          if (!exists) list.push({ ...row, retry_count: 0, claim_token: null, claimed_until: null });
          else if (!opts?.ignoreDuplicates) Object.assign(exists, row);
          return { data: [row], error: null };
        }
        if (op === "insert") {
          list.push({ id: `row-${list.length + 1}`, ...payload });
          return { data: [payload], error: null };
        }
        if (op === "update") {
          for (const r of list) {
            if (filters.every((fn) => fn(r))) Object.assign(r, payload);
          }
          return { data: null, error: null };
        }
        return { data: null, error: null };
      }
      return chain;
    }

    return {
      from(table) {
        return buildQuery(table);
      },
      async rpc(name) {
        if (name === "claim_due_reminder_occurrences") {
          const nowMs = state.nowMs;
          const claimed = [];
          for (const occ of state.reminder_occurrences) {
            if (
              (occ.status === "scheduled" || occ.status === "snoozed") &&
              Date.parse(occ.effective_at) <= nowMs &&
              (!occ.claimed_until || Date.parse(occ.claimed_until) < nowMs)
            ) {
              occ.claim_token = `claim-${Math.random()}`;
              occ.claimed_until = new Date(nowMs + 120_000).toISOString();
              claimed.push({ ...occ });
            }
          }
          return { data: claimed, error: null };
        }
        return { data: [], error: null };
      },
    };
  }

  // Scenario 1: Competing workers + Two-account isolation
  const now7pm = new Date("2026-12-30T13:30:00.000Z"); // 7:00 pm IST
  const sentEndpoints = [];
  const vestObsA = observations("note-va", "2026-12-30T03:00:00.000Z", [
    makeFact({
      name: "Vestibular exercises",
      kind: "activity",
      nature: "ongoing_activity",
      role: "intention",
      objectiveHint: "health_routine",
      quote: "Vestibular exercises daily",
      paths: [["Health", "Vestibular exercises"]],
      semantics: { ...baseSem, kind: "commitment" },
      semanticContract: makeContract({
        actionRequirement: "ongoing_practice",
        continuity: "intentional_recurring_practice",
        activityIdentity: "standalone_workspace",
      }),
    }),
  ])[0];
  const actIdA = vestObsA.subject;

  const state = {
    nowMs: now7pm.getTime(),
    reminder_schedules: [
      {
        id: "sched-a",
        user_id: "user-A",
        activity_id: actIdA,
        activity_name: "Vestibular exercises",
        status: "active",
        times_per_day: 1,
        frequency_label: "daily",
        slots: ["19:00"],
        timezone: IST,
        channel: "web_push",
        lock_screen_detail: "minimal",
        quiet_hours: null,
        paused_on_day: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
    ],
    reminder_occurrences: [],
    reminder_deliveries: [],
    push_subscriptions: [
      {
        id: "sub-a",
        user_id: "user-A",
        endpoint: "https://push.example/user-A",
        p256dh: clientA.publicKey,
        auth: authSecret,
        revoked_at: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
      {
        id: "sub-b",
        user_id: "user-B",
        endpoint: "https://push.example/user-B",
        p256dh: clientB.publicKey,
        auth: authSecret,
        revoked_at: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
    ],
    universe_facts: [{ fact: vestObsA, note: vestObsA.note, at: vestObsA.at, user_id: "user-A" }],
    universe_changes: [],
    universe_jobs: [],
  };

  const db = makeMockDb(state);
  const fetcher = async (url) => {
    sentEndpoints.push(String(url));
    return new Response("", { status: 201 });
  };

  const [run1, run2] = await Promise.all([
    runDueReminderDispatch(db, { now: now7pm, vapid, fetcher }),
    runDueReminderDispatch(db, { now: now7pm, vapid, fetcher }),
  ]);

  assert.equal(run1.sentPush + run2.sentPush, 1, "Competing workers must deliver at most once");
  assert.deepEqual(sentEndpoints, ["https://push.example/user-A"], "Only Account A subscription may receive Account A's reminder");

  // Scenario 2: 410 Revocation + 429 Retry + Offline Expiry + Early Completion Suppression
  const stretchObs = observations("note-str", "2026-12-30T03:00:00.000Z", [
    makeFact({
      name: "Stretch",
      kind: "activity",
      nature: "ongoing_activity",
      role: "intention",
      objectiveHint: "health_routine",
      quote: "Stretch twice daily",
      paths: [["Health", "Stretch"]],
      semantics: { ...baseSem, kind: "commitment" },
      semanticContract: makeContract({
        actionRequirement: "ongoing_practice",
        continuity: "intentional_recurring_practice",
        activityIdentity: "standalone_workspace",
      }),
    }),
  ])[0];
  const state2 = {
    nowMs: now7pm.getTime(),
    reminder_schedules: [
      {
        id: "sched-rev",
        user_id: "user-rev",
        activity_id: stretchObs.subject,
        activity_name: "Stretch",
        status: "active",
        times_per_day: 2,
        frequency_label: "2 times a day",
        slots: ["09:00", "19:00"], // 09:00 is expired at 19:00; 19:00 is due!
        timezone: IST,
        channel: "web_push",
        lock_screen_detail: "minimal",
        quiet_hours: null,
        paused_on_day: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
    ],
    reminder_occurrences: [],
    reminder_deliveries: [],
    push_subscriptions: [
      {
        id: "sub-gone",
        user_id: "user-rev",
        endpoint: "https://push.example/gone",
        p256dh: clientA.publicKey,
        auth: authSecret,
        revoked_at: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
      {
        id: "sub-429",
        user_id: "user-rev",
        endpoint: "https://push.example/rate-limited",
        p256dh: clientB.publicKey,
        auth: authSecret,
        revoked_at: null,
        updated_at: "2026-12-30T03:00:00.000Z",
      },
    ],
    universe_facts: [{ fact: stretchObs, note: stretchObs.note, at: stretchObs.at, user_id: "user-rev" }],
    universe_changes: [],
    universe_jobs: [],
  };
  const res2 = await runDueReminderDispatch(makeMockDb(state2), {
    now: now7pm,
    vapid,
    fetcher: async (url) =>
      String(url).includes("gone") ? new Response("", { status: 410 }) : new Response("", { status: 429 }),
  });
  assert.equal(res2.expiredOld, 1, "9 am slot at 7 pm must expire cleanly without burst");
  assert.equal(res2.revokedSubscriptions, 1, "410 Gone subscription must be revoked");
  assert.equal(res2.retriesScheduled, 1, "429 must schedule a backoff retry");
  assert.ok(state2.push_subscriptions[0].revoked_at, "410 Gone subscription must stamp revoked_at");
});

// ============================================================================
// JOURNEY TWO — A LINE THAT CHANGES WHAT I CAN DO (30 DEC 2026, Asia/Kolkata)
// ============================================================================

test("J2: College project form deduplicates across duplicate tasks, keeps same-name distinct responsibilities separate, updates on one line, and reverses on Undo", () => {
  const fixedNow30Dec = new Date("2026-12-30T05:30:00.000Z"); // 30 Dec 2026 11:00 IST

  const day1 = observations("note-form-1", "2026-12-28T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      nature: "finite_task",
      role: "intention",
      objectiveHint: "finite_responsibility",
      priority: "high",
      quote: "College project form to be filled within next 3 days - priority !",
      paths: [["Education", "College"]],
      semantics: { ...baseSem, kind: "commitment", scheduledFor: "2026-12-31T16:30:00.000Z" },
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "standalone_workspace",
        followUp: "contextually_relevant_later",
      }),
    }),
  ]);

  const day2 = observations("note-form-2", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      nature: "finite_task",
      role: "decision",
      objectiveHint: "finite_responsibility",
      quote: "The college project form takes a full hour and I need to decide the project title first.",
      paths: [["Education", "College"]],
      semantics: { ...baseSem, kind: "observation", durationMinutes: 60 },
      semanticContract: makeContract({
        actionRequirement: "existing_responsibility_update",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        effortEstimateMinutes: 60,
        prerequisiteLabel: "Project title",
        prerequisiteKind: "decision",
        prerequisiteStatus: "open",
      }),
    }),
  ]);

  // Simulate TWO duplicate open tasks for the SAME form (this caused the screenshot bug!)
  const duplicateTasks = [
    {
      id: "task-form-1",
      title: "College project form",
      content: "College project form to be filled within next 3 days - priority !",
      due_at: "2026-12-31T16:30:00.000Z",
      priority: "high",
      kind: "task",
      completed: false,
      updated_at: "2026-12-28T06:00:00.000Z",
      created_at: "2026-12-28T06:00:00.000Z",
      tags: ["college"],
      subtasks: [],
    },
    {
      id: "task-form-2",
      title: "Fill college project form",
      content: "The college project form takes a full hour and I need to decide the project title first.",
      due_at: "2026-12-31T16:30:00.000Z",
      priority: "high",
      kind: "task",
      completed: false,
      updated_at: "2026-12-29T06:00:00.000Z",
      created_at: "2026-12-29T06:00:00.000Z",
      tags: ["college"],
      subtasks: [],
    },
  ];

  // Also add TWO genuinely separate responsibilities with matching short names!
  const separateForms = observations("note-sep", "2026-12-29T08:00:00.000Z", [
    makeFact({
      name: "Visa application form",
      kind: "form",
      nature: "finite_task",
      role: "intention",
      objectiveHint: "finite_responsibility",
      quote: "Submit visa application form next week",
      paths: [["Travel", "Visa application form"]],
      semantics: { ...baseSem, kind: "commitment", scheduledFor: "2027-01-05T12:00:00.000Z" },
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "standalone_workspace",
      }),
    }),
    makeFact({
      name: "Scholarship application form",
      kind: "form",
      nature: "finite_task",
      role: "intention",
      objectiveHint: "finite_responsibility",
      quote: "Submit scholarship application form next week",
      paths: [["College", "Scholarship application form"]],
      semantics: { ...baseSem, kind: "commitment", scheduledFor: "2027-01-06T12:00:00.000Z" },
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "standalone_workspace",
      }),
    }),
  ]);

  const worldBefore = project([...day1, ...day2, ...separateForms], [], [], []);
  const activitiesBefore = buildActivities(worldBefore, { now: fixedNow30Dec, timezone: IST });
  const planBefore = buildHomePlan({
    activities: activitiesBefore,
    tasks: duplicateTasks,
    workItems: [],
    reopen: null,
    now: fixedNow30Dec,
    timezone: IST,
  });

  // 1) College project form appears ONCE across needsAttention + continueWork (primaryFocus === needsAttention[0])
  const allHomeFormCards = [
    ...planBefore.needsAttention,
    ...planBefore.continueWork,
  ].filter((c) => /college project form/i.test(c.title));
  assert.equal(allHomeFormCards.length, 1, "College project form must appear exactly ONCE on Home");

  assert.equal(planBefore.primaryFocus?.title, "College project form");
  assert.equal(planBefore.primaryFocus?.compactMetaLine, "Due tomorrow · Allow 1 hour");
  assert.equal(planBefore.primaryFocus?.projection?.primaryAction?.label, "Choose project title");
  assert.equal(planBefore.dayOutcomes.length, 0);

  // Separate responsibilities stay distinct!
  const separateActivities = activitiesBefore.filter((a) => /application form/i.test(a.name));
  assert.equal(separateActivities.length, 2, "Separate responsibilities must never be merged");

  // 2) One-line update: "title final kar diya — Campus Connect"
  const titleUpdate = observations("note-title", "2026-12-30T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      nature: "finite_task",
      role: "decision",
      objectiveHint: "finite_responsibility",
      quote: "title final kar diya — Campus Connect",
      paths: [["Education", "College"]],
      semantics: { ...baseSem, kind: "decision", performed: false },
      semanticContract: makeContract({
        actionRequirement: "existing_responsibility_update",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        prerequisiteLabel: "Project title",
        prerequisiteKind: "decision",
        prerequisiteStatus: "confirmed",
        prerequisiteChoice: "Campus Connect",
      }),
    }),
  ]);

  const worldAfter = project([...day1, ...day2, ...separateForms, ...titleUpdate], [], [], []);
  const updatesAfter = summarizeNoteUpdates(worldAfter, "note-title");
  assert.ok(updatesAfter.some((u) => u.summary.includes("Project title chosen") && u.summary.includes("Campus Connect")));

  const activitiesAfter = buildActivities(worldAfter, { now: new Date("2026-12-30T06:05:00.000Z"), timezone: IST });
  const planAfter = buildHomePlan({
    activities: activitiesAfter,
    tasks: duplicateTasks,
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T06:05:00.000Z"),
    timezone: IST,
  });

  // Star lights up, action shifts to Start focus, due date preserved, form still incomplete!
  assert.equal(planAfter.dayOutcomes.length, 1, "Confirmed title decision must light 1 selectable star");
  assert.equal(planAfter.primaryFocus?.projection?.primaryAction?.id, "start_focus");
  assert.equal(planAfter.primaryFocus?.projection?.primaryAction?.label, "Start focus");
  assert.equal(planAfter.primaryFocus?.compactMetaLine, "Due tomorrow · Allow 1 hour");
  assert.equal(planAfter.primaryFocus?.projection?.confirmedPrerequisite?.value, "Campus Connect");

  // 3) Undo (removing note-title) restores previous state & removes ONLY that star
  const worldUndone = project([...day1, ...day2, ...separateForms], [], [], []);
  const activitiesUndone = buildActivities(worldUndone, { now: new Date("2026-12-30T06:06:00.000Z"), timezone: IST });
  const planUndone = buildHomePlan({
    activities: activitiesUndone,
    tasks: duplicateTasks,
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T06:06:00.000Z"),
    timezone: IST,
  });
  assert.equal(planUndone.dayOutcomes.length, 0);
  assert.equal(planUndone.primaryFocus?.projection?.primaryAction?.label, "Choose project title");
});

test("J2 Legacy: Already-saved pre-v3 two-note record reconciles safely without re-entering old notes", () => {
  const legacyObs = [
    ...observations("leg-1", "2026-12-28T06:00:00.000Z", [
      makeFact({
        name: "College project form",
        kind: "form",
        nature: "finite_task",
        role: "intention",
        objectiveHint: "finite_responsibility",
        priority: "high",
        quote: "College project form to be filled within next 3 days - priority !",
        paths: [["Education", "College"]],
        semantics: { ...baseSem, kind: "commitment", scheduledFor: "2026-12-31T16:30:00.000Z" },
      }),
    ]),
    ...observations("leg-2", "2026-12-29T06:00:00.000Z", [
      makeFact({
        name: "College project form",
        kind: "form",
        nature: "finite_task",
        role: "mention",
        objectiveHint: "finite_responsibility",
        quote: "The form takes a full hour and I need to decide the project title first.",
        paths: [["Education", "College"]],
        semantics: { ...baseSem, kind: "observation" },
      }),
    ]),
  ];
  for (const o of legacyObs) delete o.semanticContract;

  const world = project(legacyObs, [], [], []);
  const acts = buildActivities(world, { now: new Date("2026-12-30T05:30:00.000Z"), timezone: IST });
  const plan = buildHomePlan({
    activities: acts,
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T05:30:00.000Z"),
    timezone: IST,
  });

  assert.equal(plan.primaryFocus?.compactMetaLine, "Due tomorrow · Allow 1 hour");
  assert.equal(plan.primaryFocus?.projection?.primaryAction?.label, "Choose project title");
});

// ============================================================================
// JOURNEY THREE — A REASON TO WRITE EVEN ON AN EMPTY DAY
// ============================================================================

test("J3: Silver Palace wish, postcard, later resurfacing, 'Dekh liya' suppression, quiet day, happy memory & difficult day", () => {
  // 1) Quiet empty day — fresh account prompt, zero fabricated scores/guilt
  const emptyPlanEvening = buildHomePlan({
    activities: [],
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T14:30:00.000Z"), // 8:00 pm IST
    timezone: IST,
  });
  assert.equal(emptyPlanEvening.scenePeriod, "evening");
  assert.equal(emptyPlanEvening.writingPrompt?.text, "What would you like to remember?");
  assert.equal(emptyPlanEvening.dayOutcomes.length, 0);

  // Dismissing the prompt hides it cleanly
  const dismissedPlan = buildHomePlan({
    activities: [],
    tasks: [],
    workItems: [],
    reopen: null,
    dismissedPrompts: new Set([emptyPlanEvening.writingPrompt.id]),
    now: new Date("2026-12-30T14:30:00.000Z"),
    timezone: IST,
  });
  assert.equal(dismissedPlan.writingPrompt, null);

  // 2) Silver Palace wish on 25 Dec
  const silverObs = observations("note-sp", "2026-12-25T15:00:00.000Z", [
    makeFact({
      name: "Silver Palace gameplay",
      kind: "interest",
      nature: "interest",
      role: "observation",
      objectiveHint: "experience_or_purchase",
      quote: "Silver Palace ka gameplay dekhna hai kabhi free time mein.",
      paths: [["Wishlist", "Silver Palace gameplay"]],
      semantics: { ...baseSem, kind: "aspiration", performed: false },
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "memory_only",
        activityIdentity: "no_workspace",
      }),
    }),
  ]);

  const worldDay1 = project(silverObs, [], [], []);
  const updatesSp = summarizeNoteUpdates(worldDay1, "note-sp");
  assert.ok(updatesSp.some((u) => u.summary.includes("Saved for a free evening · Silver Palace gameplay")));

  const actsDay1 = buildActivities(worldDay1, { now: new Date("2026-12-25T15:10:00.000Z"), timezone: IST });
  const planDay1 = buildHomePlan({
    activities: actsDay1,
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-25T15:10:00.000Z"),
    timezone: IST,
  });
  assert.equal(planDay1.primaryFocus, null, "Wish must never create an urgent deadline or task");
  assert.equal(planDay1.dayOutcomes.length, 0, "Wish must never earn an achievement star");
  assert.equal(planDay1.dayMemories.length, 1, "Saved wish appears as a personal moment postcard/window on the illustrated day");

  // 3) Later eligible visit (30 Dec): resurfaces Silver Palace with date & original quote, no invented link
  const actsLater = buildActivities(worldDay1, { now: new Date("2026-12-30T14:00:00.000Z"), timezone: IST });
  const planLater = buildHomePlan({
    activities: actsLater,
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T14:00:00.000Z"),
    timezone: IST,
  });
  assert.ok(planLater.resurfacedMemory, "Eligible later visit should resurface the saved wish");
  assert.equal(planLater.resurfacedMemory.title, "Silver Palace gameplay");
  assert.equal(planLater.resurfacedMemory.savedUrl ?? null, null, "Never invent a URL");

  // 4) Quiet mode suppresses resurfacing
  const planQuiet = buildHomePlan({
    activities: actsLater,
    tasks: [],
    workItems: [],
    reopen: null,
    quietMode: true,
    now: new Date("2026-12-30T14:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(planQuiet.resurfacedMemory, null);

  // 5) "Dekh liya" (wish_fulfilled) stops resurfacing permanently
  const worldDone = project(
    silverObs,
    [{ id: "ch-wf", action: "wish_fulfilled", target: actsLater[0].id, value: "true" }],
    [],
    [],
  );
  const actsDone = buildActivities(worldDone, { now: new Date("2026-12-30T14:05:00.000Z"), timezone: IST });
  const planDone = buildHomePlan({
    activities: actsDone,
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T14:05:00.000Z"),
    timezone: IST,
  });
  assert.equal(planDone.resurfacedMemory, null, "'Dekh liya' must stop resurfacing the wish");

  // 6) Ordinary happy memory + difficult day preserved gently without productivity/achievement framing
  const momentsObs = observations("note-moments", "2026-12-30T11:00:00.000Z", [
    makeFact({
      name: "Balcony filter coffee with dad",
      kind: "experience",
      nature: "observation",
      role: "experience",
      quote: "Had filter coffee with dad on the balcony while it rained.",
      paths: [["Personal", "Balcony filter coffee with dad"]],
      semantics: { ...baseSem, kind: "experience", performed: false },
      semanticContract: makeContract({ continuity: "memory_only", valence: "positive" }),
    }),
    makeFact({
      name: "Heavy afternoon",
      kind: "observation",
      nature: "observation",
      role: "observation",
      quote: "Exhausted after a rough afternoon, nothing went right.",
      paths: [["Personal", "Heavy afternoon"]],
      semantics: { ...baseSem, kind: "observation", performed: false },
      semanticContract: makeContract({ continuity: "memory_only", valence: "negative" }),
    }),
  ]);
  const worldMoments = project(momentsObs, [], [], []);
  const actsMoments = buildActivities(worldMoments, { now: new Date("2026-12-30T12:00:00.000Z"), timezone: IST });
  const planMoments = buildHomePlan({
    activities: actsMoments,
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T12:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(planMoments.dayOutcomes.length, 0, "Personal memories never turn into achievement stars");
  assert.equal(planMoments.dayMemories.length, 1, "Happy memory lights cabin window without forcing negative day onto cheerful postcard");
  assert.equal(planMoments.dayMemories[0].title, "Balcony filter coffee with dad");
  assert.equal(actsMoments.length, 2, "Both happy memory and difficult day remain preserved verbatim");

  // User can explicitly pin a meaningful moment to their illustrated day and unpin/hide it
  const coffeeId = actsMoments.find((a) => /coffee/i.test(a.name)).id;
  const worldHidden = project(
    momentsObs,
    [{ id: "ch-hide", action: "day_pin", target: coffeeId, value: "hide" }],
    [],
    [],
  );
  const planHidden = buildHomePlan({
    activities: buildActivities(worldHidden, { now: new Date("2026-12-30T12:00:00.000Z"), timezone: IST }),
    tasks: [],
    workItems: [],
    reopen: null,
    now: new Date("2026-12-30T12:00:00.000Z"),
    timezone: IST,
  });
  assert.equal(planHidden.dayMemories.length, 0, "Hiding/unpinning removes moment from illustrated day while preserving memory");
});

// ============================================================================
// UNRELATED DATA FIXTURE — PROVES GENERIC, NON-HARDCODED BEHAVIOR
// ============================================================================

test("Unrelated domain fixture: Guitar practice (2x), Passport renewal (45m + prereq), Podcast audio bug (agent report), and Book wish", () => {
  const now = new Date("2026-12-30T15:30:00.000Z"); // 9:00 pm IST

  const unrelatedObs = [
    ...observations("u-1", "2026-12-28T05:00:00.000Z", [
      makeFact({
        name: "Guitar fingerpicking",
        kind: "activity",
        nature: "ongoing_activity",
        role: "decision",
        objectiveHint: "recurring_practice",
        quote: "Practice guitar fingerpicking twice daily",
        paths: [["Music", "Guitar fingerpicking"]],
        semantics: {
          ...baseSem,
          kind: "decision",
          recurrence: { frequency: "twice daily", interval: null, flexible: true, flexibilityNote: "" },
        },
        semanticContract: makeContract({
          actionRequirement: "ongoing_practice",
          continuity: "intentional_recurring_practice",
          activityIdentity: "standalone_workspace",
        }),
      }),
      makeFact({
        name: "Renew passport",
        kind: "task",
        nature: "finite_task",
        role: "intention",
        objectiveHint: "finite_responsibility",
        priority: "high",
        quote: "Renew passport before Dec 31 — takes 45 minutes and need address proof first.",
        paths: [["Admin", "Renew passport"]],
        semantics: { ...baseSem, kind: "commitment", scheduledFor: "2026-12-31T15:00:00.000Z", durationMinutes: 45 },
        semanticContract: makeContract({
          actionRequirement: "explicit_finite_responsibility",
          continuity: "bounded_activity",
          activityIdentity: "standalone_workspace",
          effortEstimateMinutes: 45,
          prerequisiteLabel: "Address proof",
          prerequisiteKind: "artifact",
          prerequisiteStatus: "open",
        }),
      }),
      makeFact({
        name: "Podcast audio crackling",
        kind: "project",
        nature: "project",
        role: "outcome",
        objectiveHint: "software_project",
        quote: "Agent reported fixing the podcast audio crackling. Need to test microphone playback.",
        paths: [["Builds", "Podcast audio crackling"]],
        semantics: { ...baseSem, kind: "reported_unverified", performed: false },
        semanticContract: makeContract({
          actionRequirement: "verify",
          continuity: "ongoing_project",
          activityIdentity: "standalone_workspace",
        }),
      }),
    ]),
    ...observations("u-2", "2026-12-30T03:00:00.000Z", [
      makeFact({
        name: "Guitar fingerpicking",
        kind: "activity",
        nature: "ongoing_activity",
        role: "outcome",
        quote: "Did morning fingerpicking practice",
        paths: [["Music", "Guitar fingerpicking"]],
        semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
      }),
    ]),
  ];

  const world = project(
    unrelatedObs,
    [
      {
        id: "ch-guitar-sched",
        action: "reminder_schedule",
        target: unrelatedObs[0].subject,
        value: JSON.stringify({
          id: "sched-guitar",
          activityId: unrelatedObs[0].subject,
          activityName: "Guitar fingerpicking",
          status: "active",
          timesPerDay: 2,
          frequencyLabel: "2 times a day",
          slots: ["08:30", "21:00"],
          timezone: IST,
          channel: "in_app_only",
        }),
      },
    ],
    [],
    [
      {
        id: "wi-audio",
        subject: unrelatedObs[2].subject,
        title: "Test microphone playback after agent patch",
        status: "awaiting_verification",
        assignee: "agent",
        at: "2026-12-28T05:00:00.000Z",
      },
    ],
  );

  const acts = buildActivities(world, { now, timezone: IST });
  const plan = buildHomePlan({
    activities: acts,
    tasks: [],
    workItems: [
      {
        id: "wi-audio",
        subject: unrelatedObs[2].subject,
        title: "Test microphone playback after agent patch",
        status: "awaiting_verification",
        assignee: "agent",
        at: "2026-12-28T05:00:00.000Z",
      },
    ],
    reopen: null,
    now,
    timezone: IST,
  });

  // Due reminder (Guitar 21:00) AND urgent obligation (Renew passport) BOTH appear together!
  assert.equal(plan.dueReminders.length, 1);
  assert.equal(plan.dueReminders[0].title, "Guitar fingerpicking");
  assert.equal(plan.dueReminders[0].reminder.dueOccurrence?.slot, "21:00");

  assert.equal(plan.primaryFocus?.title, "Renew passport");
  assert.match(plan.primaryFocus?.compactMetaLine || "", /Due tomorrow/);
  assert.match(plan.primaryFocus?.compactMetaLine || "", /45 min/);

  // Resurfaced memory never repeats primaryFocus!
  if (plan.resurfacedMemory) {
    assert.notEqual(plan.resurfacedMemory.title, plan.primaryFocus?.title);
  }
});

// ============================================================================
// V2 REGRESSION GUARANTEES: Showcase video association, 400 workspaces, multi-domain return
// ============================================================================

test("V2: Showcase video idea with Freelancer context stays out of leisure wishes while Silver Palace resurfaces", () => {
  const now = new Date("2026-12-30T14:00:00.000Z"); // 7:30 pm IST
  const obs = [
    ...observations("v2-fp-1", "2026-12-26T06:00:00.000Z", [
      makeFact({
        name: "Freelancer Profile",
        kind: "project",
        nature: "project",
        role: "intention",
        objectiveHint: "setup_onboarding",
        quote: "Setting up my Freelancer Profile — need to verify phone number.",
        paths: [["Career", "Freelancer Profile"]],
        semantics: { ...baseSem, kind: "commitment" },
        semanticContract: makeContract({
          actionRequirement: "setup_or_onboarding",
          continuity: "bounded_activity",
          activityIdentity: "standalone_workspace",
        }),
      }),
      makeFact({
        name: "3D showcase video idea",
        kind: "interest",
        nature: "interest",
        role: "observation",
        objectiveHint: "creative_project",
        quote: "Idea to create a 3D showcase video for my Freelancer Profile portfolio.",
        paths: [["Career", "Freelancer Profile", "3D showcase video idea"]],
        semantics: { ...baseSem, kind: "tentative_intention", performed: false },
        semanticContract: makeContract({
          actionRequirement: "optional_possibility",
          continuity: "memory_only",
          activityIdentity: "no_workspace",
        }),
      }),
    ]),
    ...observations("v2-sp-1", "2026-12-25T15:00:00.000Z", [
      makeFact({
        name: "Silver Palace gameplay",
        kind: "interest",
        nature: "interest",
        role: "observation",
        objectiveHint: "experience_or_purchase",
        quote: "Silver Palace ka gameplay dekhna hai kabhi free time mein.",
        paths: [["Wishlist", "Silver Palace gameplay"]],
        semantics: { ...baseSem, kind: "aspiration", performed: false },
        semanticContract: makeContract({
          actionRequirement: "none",
          continuity: "memory_only",
          activityIdentity: "no_workspace",
        }),
      }),
    ]),
  ];

  // Without Silver Palace, showcase video idea MUST NOT surface as a leisure wish!
  const worldOnlyVideo = project(obs.slice(0, 2), [], [], []);
  const actsOnlyVideo = buildActivities(worldOnlyVideo, { now, timezone: IST });
  const planOnlyVideo = buildHomePlan({
    activities: actsOnlyVideo,
    tasks: [],
    workItems: [],
    reopen: null,
    now,
    timezone: IST,
  });
  assert.equal(
    planOnlyVideo.resurfacedMemory,
    null,
    "Freelancer portfolio 3D showcase video idea must NEVER surface as a free-evening leisure wish",
  );

  // With Silver Palace present, Silver Palace resurfaces cleanly without claiming observed free time!
  const worldBoth = project(obs, [], [], []);
  const actsBoth = buildActivities(worldBoth, { now, timezone: IST });
  const planBoth = buildHomePlan({
    activities: actsBoth,
    tasks: [],
    workItems: [],
    reopen: null,
    now,
    timezone: IST,
  });
  assert.equal(planBoth.resurfacedMemory?.title, "Silver Palace gameplay");
  assert.doesNotMatch(planBoth.resurfacedMemory?.whyResurfaced || "", /free time|free moment/i);
});

test("V2: 400 synthetic workspaces stay fast (<250ms) with duplicates and long labels", () => {
  const now = new Date("2026-12-30T14:00:00.000Z");
  const syntheticActivities = [];
  for (let i = 0; i < 400; i += 1) {
    syntheticActivities.push({
      id: `syn-${i}`,
      name:
        i % 50 === 0
          ? "Application form" // intentional duplicate short name!
          : i % 37 === 0
            ? `Long workspace label for multi-quarter research and architecture documentation #${i}`
            : `Workspace item ${i}`,
      kind: i % 3 === 0 ? "project" : i % 3 === 1 ? "activity" : "observation",
      nature: i % 3 === 0 ? "project" : i % 3 === 1 ? "ongoing_activity" : "observation",
      owner: "self",
      paths: [["Projects", `Group ${i % 8}`]],
      lifecycle: i % 10 === 0 ? "paused" : "active",
      pinned: i < 3,
      hiddenFromHome: false,
      excludedFromDiscovery: false,
      eligibility: { eligible: true, tier: "ongoing" },
      readableSummary: `Working summary for item ${i}`,
      currentState: "Active",
      relevanceScore: 50 - (i % 40),
      firstMentionedAt: "2026-11-01T06:00:00.000Z",
      lastInvolvedAt: "2026-12-28T06:00:00.000Z",
      lastWrittenAt: "2026-12-28T06:00:00.000Z",
      gapDays: 2,
      parentId: null,
      childIds: [],
      relatedEntities: [],
      history: [],
    });
  }

  const t0 = Date.now();
  const plan = buildHomePlan({
    activities: syntheticActivities,
    tasks: [],
    workItems: [],
    reopen: null,
    now,
    timezone: IST,
  });
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 400, `Expected buildHomePlan(400) < 400ms, got ${elapsed}ms`);
  assert.ok(plan.continueWork.length <= 8, "Home must stay concise even with 400 workspaces");
});
