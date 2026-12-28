const test = require("node:test");
const assert = require("node:assert/strict");

const {
  sanitizeSingleEmoji,
  sanitizeVisualIdentity,
  resolveWorkspaceIdentity,
  resolveWorkspaceIdentityMap,
  formatWorkspaceDisplayTitle,
} = require("../.test-build/workspace-identity");
const {
  isRecurringPracticeActivity,
  buildPracticeGardenModel,
  selectPracticeMetaphor,
} = require("../.test-build/practice-workspace");
const { project, observations } = require("../.test-build/universe");
const { buildActivities } = require("../.test-build/activity-memory");
const { buildQuickActionFact } = require("../.test-build/quick-actions");

function makeObs(overrides) {
  const base = {
    name: "yoga",
    kind: "habit",
    alias: "yoga",
    quote: "Aaj maine decide kiya hai ki main daily yoga karunga, kabhi skip ho to ho but fir try yahi hai ki ye aadat me laana hai.",
    owner: "self",
    intent: "build daily yoga habit",
    status: "starting",
    paths: [["Personal", "Health"]],
    options: [],
    publicTitle: "",
    related: [],
    style: "timeline",
    nature: "ongoing_activity",
    role: "decision",
    userRelation: "pursuing",
    isStandaloneActivity: true,
    summary: "Decided to build a daily yoga habit",
    attention: true,
    progress: false,
    outcome: false,
    semantics: {
      kind: "commitment",
      performed: false,
      durationMinutes: null,
      quantity: null,
      unit: "",
      recurrence: {
        frequency: "daily",
        interval: 1,
        flexible: true,
        flexibilityNote: "kabhi skip ho to ho",
      },
      schedulingRequested: false,
      reminderRequested: false,
      scheduledFor: "",
      historical: false,
      certainty: "explicit",
    },
    ...overrides,
  };
  return observations(overrides.note || "note-1", overrides.at || "2026-12-01T08:00:00.000Z", [base])[0];
}

test("1. Contextual visual identity assigns purpose-specific icons and preserves full Unicode emojis", () => {
  // Full multi-codepoint / variation-selector / ZWJ emoji sequences preserved intact
  assert.equal(sanitizeSingleEmoji("🧘‍♂️"), "🧘‍♂️");
  assert.equal(sanitizeSingleEmoji("🕯️"), "🕯️");
  assert.equal(sanitizeSingleEmoji("🖐️"), "🖐️");
  assert.equal(sanitizeSingleEmoji("🎙️"), "🎙️");
  assert.equal(sanitizeSingleEmoji("🖥️"), "🖥️");
  assert.equal(sanitizeSingleEmoji("🪷"), "🪷");
  assert.equal(sanitizeSingleEmoji("not an emoji"), null);

  const workspaces = [
    { id: "yoga", name: "yoga", kind: "habit", paths: [["Personal", "Health"]] },
    { id: "gesture", name: "GestureOS", description: "Intelligent Linux desktop with voice commands and hand gestures", kind: "project" },
    { id: "signal", name: "SignalDesk", description: "Financial intelligence platform for equities", kind: "project" },
    { id: "nest", name: "NEST 3.0", description: "Clinical trial research competition", kind: "competition" },
    { id: "august", name: "August", description: "Personal memory application", kind: "project" },
    { id: "jobs", name: "Job search", description: "Full-time software engineering applications", kind: "career" },
  ];

  const resolved = resolveWorkspaceIdentityMap(workspaces);
  assert.equal(resolved.get("yoga").emoji, "🧘");
  assert.notEqual(resolved.get("yoga").outlineIcon, "dumbbell");
  assert.ok(resolved.get("yoga").suggestedEmojis.length >= 6);
  assert.ok(resolved.get("yoga").suggestedOutlines.length >= 4);

  // Distinctive purpose icons — NOT a blanket laptop for every tech/job item
  assert.equal(resolved.get("gesture").emoji, "🖐️");
  assert.equal(resolved.get("signal").emoji, "📡");
  assert.equal(resolved.get("nest").emoji, "🧬");
  assert.equal(resolved.get("august").emoji, "🪶");
  assert.equal(resolved.get("jobs").emoji, "💼");

  const activeEmojis = [...resolved.values()].map((r) => r.emoji);
  assert.equal(new Set(activeEmojis).size, activeEmojis.length, "Sibling workspaces should receive distinct emojis");

  // Serious/sensitive workspace prefers calm outline icon by default
  const sensitive = resolveWorkspaceIdentity({
    id: "care",
    name: "Medical treatment",
    description: "Tracking surgery recovery and follow-ups",
  });
  assert.equal(sensitive.activeKind, "outline");
  assert.equal(sensitive.preferOutline, true);
});

test("2. Manual icon overrides and removal survive new entries and never alter lastInvolvedAt or progress", () => {
  const obs1 = makeObs({ note: "n1", at: "2026-12-20T08:00:00.000Z" });
  const obs2 = makeObs({
    note: "n2",
    at: "2026-12-22T08:00:00.000Z",
    quote: "Did a short morning yoga stretch.",
    visualIdentity: {
      recommendedEmoji: "🌿",
      suggestedEmojis: ["🌿", "🧘", "🪷", "🌅", "🍃", "🕯️"],
      outlineIcon: "lotus",
      preferOutline: false,
    },
  });

  const baseWorld = project([obs1], []);
  const baseAct = buildActivities(baseWorld, { now: new Date("2026-12-28T10:00:00Z") })[0];

  // User manually picks 🪷
  const customWorld = project(
    [obs1, obs2],
    [
      {
        action: "activity_meta",
        target: obs1.subject,
        value: JSON.stringify({ iconMode: "custom", icon: "🪷", outlineIcon: "" }),
      },
    ],
  );
  const customAct = buildActivities(customWorld, { now: new Date("2026-12-28T10:00:00Z") })[0];
  const customIdentity = resolveWorkspaceIdentity(customAct);
  assert.equal(customIdentity.mode, "custom");
  assert.equal(customIdentity.emoji, "🪷");

  // User removes icon -> stays removed even with AI visualIdentity on obs2
  const noneWorld = project(
    [obs1, obs2],
    [
      {
        action: "activity_meta",
        target: obs1.subject,
        value: JSON.stringify({ iconMode: "none", icon: "", outlineIcon: "" }),
      },
    ],
  );
  const noneAct = buildActivities(noneWorld, { now: new Date("2026-12-28T10:00:00Z") })[0];
  const noneIdentity = resolveWorkspaceIdentity(noneAct);
  assert.equal(noneIdentity.mode, "none");
  assert.equal(noneIdentity.activeKind, "none");

  // Icon change on obs1-only world must NOT change lastInvolvedAt or progressEvents
  const metaOnlyWorld = project(
    [obs1],
    [
      {
        action: "activity_meta",
        target: obs1.subject,
        value: JSON.stringify({ iconMode: "custom", icon: "🧘‍♂️" }),
      },
    ],
  );
  const metaOnlyAct = buildActivities(metaOnlyWorld, { now: new Date("2026-12-28T10:00:00Z") })[0];
  assert.equal(metaOnlyAct.lastInvolvedAt, baseAct.lastInvolvedAt);
  assert.equal(metaOnlyAct.signals.progressEvents, baseAct.signals.progressEvents);
  assert.equal(metaOnlyAct.icon, "🧘‍♂️");

  // Sanitize AI visual identity gracefully
  const vi = sanitizeVisualIdentity({
    recommendedEmoji: "🧘",
    suggestedEmojis: ["🧘", "🪷", "not-emoji", "🌿", "🌅", "🍃", "🕯️"],
    outlineIcon: "lotus",
    preferOutline: false,
  });
  assert.ok(vi);
  assert.deepEqual(vi.suggestedEmojis, ["🧘", "🪷", "🌿", "🌅", "🍃", "🕯️"]);
});

test("3. Display title naturally capitalizes lowercase names while preserving intentional casing", () => {
  assert.equal(formatWorkspaceDisplayTitle("yoga"), "Yoga");
  assert.equal(formatWorkspaceDisplayTitle("morning reading"), "Morning reading");
  assert.equal(formatWorkspaceDisplayTitle("GestureOS"), "GestureOS");
  assert.equal(formatWorkspaceDisplayTitle("NEST 3.0"), "NEST 3.0");
  assert.equal(formatWorkspaceDisplayTitle("iOS Dev"), "iOS Dev");
});

test("4. Recurring-practice selector is capability-driven and works for non-Yoga practices too", () => {
  const yogaAct = buildActivities(project([makeObs({})], []))[0];
  assert.equal(isRecurringPracticeActivity(yogaAct, []), true);

  // Unknown recurring practice (e.g. Guitar practice with recurrence preference)
  const guitarObs = makeObs({
    name: "guitar practice",
    kind: "hobby",
    quote: "Want to practice guitar 3 times a week.",
    paths: [["Personal", "Music"]],
    semantics: {
      kind: "commitment",
      performed: false,
      durationMinutes: null,
      quantity: null,
      unit: "",
      recurrence: { frequency: "3 times a week", interval: null, flexible: true, flexibilityNote: "" },
      schedulingRequested: false,
      reminderRequested: false,
      scheduledFor: "",
      historical: false,
      certainty: "explicit",
    },
  });
  const guitarAct = buildActivities(project([guitarObs], []))[0];
  assert.equal(isRecurringPracticeActivity(guitarAct, []), true);
  assert.equal(selectPracticeMetaphor(guitarAct).bloomSymbol, "✦");

  // Software project is NEVER selected as a practice garden
  const gestureObs = makeObs({
    name: "GestureOS",
    kind: "project",
    quote: "Developing GestureOS Linux desktop voice commands.",
    paths: [["Projects", "Software"]],
    semantics: null,
  });
  const gestureAct = buildActivities(project([gestureObs], []))[0];
  assert.equal(isRecurringPracticeActivity(gestureAct, []), false);

  // Career job search is NEVER selected as a practice garden
  const careerObs = makeObs({
    name: "full-time software development job hunt",
    kind: "career",
    quote: "Applying to software jobs regularly.",
    paths: [["Career"]],
    semantics: null,
  });
  const careerAct = buildActivities(project([careerObs], []))[0];
  assert.equal(isRecurringPracticeActivity(careerAct, []), false);
});

test("5. Practice Garden progressive states A–E, rest days, multi-session days, timezone boundaries, and evolution", () => {
  // State A: Commitment only (0 sessions)
  const commitObs = makeObs({
    note: "n-commit",
    at: "2026-12-28T07:00:00.000Z",
  });
  const actA = buildActivities(project([commitObs], []), {
    now: new Date("2026-12-28T10:00:00.000Z"),
    timezone: "Asia/Kolkata",
  })[0];
  const modelA = buildPracticeGardenModel(actA, {
    now: new Date("2026-12-28T10:00:00.000Z"),
    timezone: "Asia/Kolkata",
  });
  assert.equal(modelA.stage, "commitment_only");
  assert.equal(modelA.totalSessions, 0);
  assert.equal(modelA.distinctPracticeDays, 0);
  assert.equal(modelA.evolution, null);
  assert.equal(modelA.intention.subtitle, "I'd like to practise daily, with room for days off.");
  assert.match(modelA.intention.originalQuote, /kabhi skip ho to ho/i);

  // State B: First session logged via 1-tap quick action (no duration invented!)
  const tapFact = buildQuickActionFact({
    activityName: "yoga",
    activityKind: "habit",
    activityPaths: [["Personal", "Health"]],
    action: { id: "practice_session", label: "I practised", behavior: "interaction", incrementCounter: true },
    count: 1,
  });
  const tapObs = { ...tapFact, id: "qa-1", note: "n-tap-1", subject: commitObs.subject, at: "2026-12-28T11:00:00.000Z" };
  const actB = buildActivities(project([commitObs, tapObs], []), {
    now: new Date("2026-12-28T12:00:00.000Z"),
    timezone: "Asia/Kolkata",
  })[0];
  const modelB = buildPracticeGardenModel(actB, {
    now: new Date("2026-12-28T12:00:00.000Z"),
    timezone: "Asia/Kolkata",
  });
  assert.equal(modelB.stage, "first_session");
  assert.equal(modelB.totalSessions, 1);
  assert.equal(modelB.distinctPracticeDays, 1);
  assert.equal(modelB.totalKnownMinutes, 0);
  assert.equal(modelB.practisedToday, true);
  assert.ok(modelB.milestones.some((m) => m.id === "first_practice"));

  // Rest day + practising later on the SAME local day -> blooms as practised; 2 sessions same day = 1 distinct day
  const restFact = buildQuickActionFact({
    activityName: "yoga",
    activityKind: "habit",
    activityPaths: [["Personal", "Health"]],
    action: { id: "rest_day", label: "Rest day", behavior: "observation" },
    isRestDay: true,
    count: 1,
  });
  const restObs = { ...restFact, id: "qa-rest", note: "n-rest", subject: commitObs.subject, at: "2026-12-27T09:00:00.000Z" };
  const restSameDay = { ...restFact, id: "qa-rest-today", note: "n-rest-today", subject: commitObs.subject, at: "2026-12-28T06:00:00.000Z" };
  const tap2Fact = buildQuickActionFact({
    activityName: "yoga",
    activityKind: "habit",
    activityPaths: [["Personal", "Health"]],
    action: { id: "practice_session", label: "I practised", behavior: "interaction", incrementCounter: true },
    durationMinutes: 20,
    count: 1,
  });
  const tap2Obs = { ...tap2Fact, id: "qa-2", note: "n-tap-2", subject: commitObs.subject, at: "2026-12-28T17:00:00.000Z" };
  const actMulti = buildActivities(project([commitObs, restObs, restSameDay, tapObs, tap2Obs], []), {
    now: new Date("2026-12-28T18:00:00.000Z"),
    timezone: "Asia/Kolkata",
  })[0];
  const modelMulti = buildPracticeGardenModel(actMulti, {
    now: new Date("2026-12-28T18:00:00.000Z"),
    timezone: "Asia/Kolkata",
  });
  assert.equal(modelMulti.totalSessions, 2);
  assert.equal(modelMulti.distinctPracticeDays, 1, "Two sessions on one local date must count as 1 distinct practice day");
  assert.equal(modelMulti.totalKnownMinutes, 20);
  const dec27 = modelMulti.monthCells.find((c) => c.dateKey === "2026-12-27");
  const dec28 = modelMulti.monthCells.find((c) => c.dateKey === "2026-12-28");
  assert.equal(dec27.status, "rest");
  assert.equal(dec28.status, "practised");
  assert.equal(dec28.restEntries.length, 1, "Rest note on same day remains preserved in inspector");

  // Timezone boundary test: 2026-12-27T20:00:00Z is Dec 28 01:30 AM in Asia/Kolkata!
  const lateUtcSession = { ...tap2Fact, id: "qa-tz", note: "n-tz", subject: commitObs.subject, at: "2026-12-27T20:00:00.000Z" };
  const actTz = buildActivities(project([commitObs, lateUtcSession], []), {
    now: new Date("2026-12-28T04:00:00.000Z"),
    timezone: "Asia/Kolkata",
  })[0];
  const modelTzIst = buildPracticeGardenModel(actTz, {
    now: new Date("2026-12-28T04:00:00.000Z"),
    timezone: "Asia/Kolkata",
  });
  const modelTzUtc = buildPracticeGardenModel(actTz, {
    now: new Date("2026-12-28T04:00:00.000Z"),
    timezone: "UTC",
  });
  assert.equal(modelTzIst.practisedToday, true, "01:30 IST should belong to Dec 28 in Asia/Kolkata");
  assert.equal(modelTzUtc.practisedToday, false, "20:00 UTC should belong to Dec 27 in UTC");

  // State D (30-day established practice with returns + duration growth) & State E (8-day absence)
  const startObs = makeObs({ note: "n-start", at: "2026-11-26T07:00:00.000Z" });
  // 14 practice days spread over 30 days with two >=4-day breaks, last practice Dec 20 (8 days before Dec 28!)
  const practiceDays = [
    { day: "2026-11-27", min: 10 },
    { day: "2026-11-28", min: 10 },
    { day: "2026-11-29", min: 15 },
    // 5-day break -> return #1 on Dec 04
    { day: "2026-12-04", min: 15 },
    { day: "2026-12-05", min: 15 },
    { day: "2026-12-06", min: 20 },
    { day: "2026-12-08", min: 20 },
    { day: "2026-12-09", min: 20 },
    // 5-day break -> return #2 on Dec 14
    { day: "2026-12-14", min: 20 },
    { day: "2026-12-15", min: 20 },
    { day: "2026-12-16", min: 25 },
    { day: "2026-12-18", min: 20 },
    { day: "2026-12-19", min: 25 },
    { day: "2026-12-20", min: 25 },
  ];
  const sessionObs = practiceDays.map((p, i) => {
    const f = buildQuickActionFact({
      activityName: "yoga",
      activityKind: "habit",
      activityPaths: [["Personal", "Health"]],
      action: { id: "practice_session", label: "I practised", behavior: "interaction", incrementCounter: true },
      durationMinutes: p.min,
      count: 1,
    });
    return { ...f, id: `s-${i}`, note: `ns-${i}`, subject: startObs.subject, at: `${p.day}T07:30:00.000Z` };
  });
  const actDE = buildActivities(project([startObs, ...sessionObs], []), {
    now: new Date("2026-12-28T10:00:00.000Z"),
    timezone: "Asia/Kolkata",
  })[0];
  const modelDE = buildPracticeGardenModel(actDE, {
    now: new Date("2026-12-28T10:00:00.000Z"),
    timezone: "Asia/Kolkata",
  });
  assert.equal(modelDE.stage, "established");
  assert.equal(modelDE.distinctPracticeDays, 14);
  assert.equal(modelDE.totalKnownMinutes, 260);
  assert.equal(modelDE.returnCount, 2);
  assert.equal(modelDE.isReturningAfterAbsence, true);
  assert.match(modelDE.welcomeBackMessage, /8 days ago/);
  assert.match(modelDE.welcomeBackMessage, /14 sessions are still here/);
  assert.ok(modelDE.evolution);
  assert.match(modelDE.evolution.summary, /14 days/);
  assert.match(modelDE.evolution.summary, /260 minutes/);
  assert.match(modelDE.evolution.summary, /returned 2 times/);
  assert.match(modelDE.evolution.durationComparison, /10 minutes.*25/);
  assert.match(modelDE.evolution.originalQuote, /kabhi skip ho to ho/i);
  assert.ok(modelDE.milestones.some((m) => m.id === "rhythm_5"));
  assert.ok(modelDE.milestones.some((m) => m.id === "one_month"));
});
