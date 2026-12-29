const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isValidRecurringFrequency,
  normalizeSemanticDetails,
  observations,
  project,
} = require("../.test-build/universe.js");
const { buildActivities } = require("../.test-build/activity-memory.js");
const {
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
} = require("../.test-build/workspace-capabilities.js");
const {
  buildPracticeGardenModel,
  isRecurringPracticeActivity,
  resolveDailyPracticeState,
} = require("../.test-build/practice-workspace.js");
const {
  buildHomePlan,
  resolveGreetingName,
} = require("../.test-build/home-ranking.js");

function makeFact(overrides) {
  return {
    name: "Sample",
    kind: "task",
    alias: "",
    quote: "Sample quote",
    owner: "self",
    intent: "do sample",
    status: "Open",
    paths: [["Personal"]],
    options: [],
    publicTitle: "",
    related: [],
    style: "notes",
    nature: "ongoing_activity",
    role: "mention",
    userRelation: "pursuing",
    isStandaloneActivity: true,
    summary: "Sample summary",
    attention: true,
    progress: false,
    outcome: false,
    reasoningVersion: 2,
    semantics: null,
    ...overrides,
  };
}

test("Strict recurrence validation rejects once/ongoing and accepts repeated cadences", () => {
  for (const invalid of [
    "",
    "once",
    "One-time",
    "one time",
    "single",
    "ongoing",
    "continuous",
    "indefinite",
    "someday",
    "when needed",
    "none",
    null,
    undefined,
  ]) {
    assert.equal(isValidRecurringFrequency(invalid), false, `Expected invalid: ${invalid}`);
  }

  for (const valid of [
    "daily",
    "every day",
    "every evening",
    "weekly",
    "3 times a week",
    "twice a week",
    "alternate days",
    "weekdays",
    "monthly",
    "every morning",
  ]) {
    assert.equal(isValidRecurringFrequency(valid), true, `Expected valid: ${valid}`);
  }

  const normalizedOnce = normalizeSemanticDetails({
    kind: "commitment",
    performed: false,
    durationMinutes: null,
    quantity: null,
    unit: "",
    recurrence: { frequency: "once", interval: 1, flexible: false, flexibilityNote: "" },
    schedulingRequested: false,
    reminderRequested: false,
    scheduledFor: "2026-12-31T16:30:00.000Z",
    historical: false,
    certainty: "explicit",
  });
  assert.equal(normalizedOnce.recurrence, null);

  const normalizedDaily = normalizeSemanticDetails({
    kind: "commitment",
    performed: false,
    durationMinutes: null,
    quantity: null,
    unit: "",
    recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "ok to skip" },
    schedulingRequested: false,
    reminderRequested: false,
    scheduledFor: "",
    historical: false,
    certainty: "explicit",
  });
  assert.equal(normalizedDaily.recurrence.frequency, "daily");
});

test("Legacy misclassified College project form record is safely reconciled without losing history", () => {
  // Simulates an EXISTING stored row from production before the fix:
  // nature: "finite_task", semantics.kind: "commitment", semantics.recurrence.frequency: "once"
  const legacyObs = observations("note-college", "2026-12-28T10:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "task",
      quote: "College project form to be filled within next 3 days - priority !",
      summary: "Filling out college project form within three days",
      nature: "finite_task",
      role: "intention",
      paths: [["Education", "College"]],
      semantics: {
        kind: "commitment",
        performed: false,
        durationMinutes: null,
        quantity: null,
        unit: "",
        recurrence: { frequency: "once", interval: 1, flexible: false, flexibilityNote: "" },
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "2026-12-31T16:30:00.000Z",
        historical: false,
        certainty: "explicit",
      },
    }),
  ]);

  const world = project(legacyObs, []);
  const activities = buildActivities(world, { now: new Date("2026-12-28T18:00:00.000Z"), timezone: "Asia/Kolkata" });
  assert.equal(activities.length, 1);

  const act = activities[0];
  // Reconciled safely on read: no recurrencePreference, finite_task tier, high priority, dueAt preserved
  assert.equal(act.recurrencePreference, null);
  assert.equal(act.eligibility.tier, "finite_task");
  assert.equal(act.priority, "high");
  assert.equal(act.dueAt, "2026-12-31T16:30:00.000Z");
  assert.equal(act.history.length, 1);
  assert.equal(act.history[0].source.quote, "College project form to be filled within next 3 days - priority !");

  // Capability resolution routes to responsibility, NEVER practice!
  const res = resolveWorkspaceCapabilities(act);
  assert.equal(res.primaryLayout, "responsibility");
  assert.equal(res.objective, "finite_responsibility");
  assert.equal(isRecurringPracticeActivity(act), false);
});

test("Capability incompatibility rules keep purchases, creative channels, and one-time registrations out of wrong templates", () => {
  const now = new Date("2026-12-28T18:00:00.000Z");

  // 1. Bought a guitar yesterday -> NOT practice
  const guitarWorld = project(
    observations("n-guitar", "2026-12-28T09:00:00.000Z", [
      makeFact({
        name: "Guitar",
        kind: "instrument",
        quote: "Bought a guitar yesterday.",
        summary: "Bought a guitar yesterday",
        nature: "event",
        objectiveHint: "experience_or_purchase",
        semantics: {
          kind: "outcome",
          performed: false,
          durationMinutes: null,
          quantity: null,
          unit: "",
          recurrence: null,
          schedulingRequested: false,
          reminderRequested: false,
          scheduledFor: "",
          historical: true,
          certainty: "explicit",
        },
      }),
    ]),
    [],
  );
  const [guitarAct] = buildActivities(guitarWorld, { now });
  assert.notEqual(resolveWorkspaceCapabilities(guitarAct).primaryLayout, "practice");
  assert.equal(isRecurringPracticeActivity(guitarAct), false);

  // 2. Decided to start YouTube channel -> creative project, NOT daily practice
  const ytWorld = project(
    observations("n-yt", "2026-12-28T09:00:00.000Z", [
      makeFact({
        name: "YouTube Channel",
        kind: "project",
        quote: "I decided to start my own YouTube channel.",
        summary: "Decided to start a YouTube channel",
        nature: "project",
        objectiveHint: "creative_project",
        semantics: {
          kind: "decision",
          performed: false,
          durationMinutes: null,
          quantity: null,
          unit: "",
          recurrence: { frequency: "ongoing", interval: null, flexible: true, flexibilityNote: "" },
          schedulingRequested: false,
          reminderRequested: false,
          scheduledFor: "",
          historical: false,
          certainty: "explicit",
        },
      }),
    ]),
    [],
  );
  const [ytAct] = buildActivities(ytWorld, { now });
  assert.equal(ytAct.recurrencePreference, null);
  assert.equal(resolveWorkspaceCapabilities(ytAct).primaryLayout, "project");
  assert.equal(resolveWorkspaceCapabilities(ytAct).objective, "creative_deliverable");

  // 3. Scholarship registration -> finite responsibility, NOT multi-step profile setup
  const scholWorld = project(
    observations("n-schol", "2026-12-28T09:00:00.000Z", [
      makeFact({
        name: "Scholarship Registration",
        kind: "task",
        quote: "Need to complete scholarship registration.",
        summary: "Complete scholarship registration",
        nature: "finite_task",
        objectiveHint: "finite_responsibility",
      }),
    ]),
    [],
  );
  const [scholAct] = buildActivities(scholWorld, { now });
  assert.equal(resolveWorkspaceCapabilities(scholAct).primaryLayout, "responsibility");

  // 4. Setting up Upwork profile -> setup_checklist (generalized without hardcoded Upwork brand)
  const upworkWorld = project(
    observations("n-upwork", "2026-12-28T09:00:00.000Z", [
      makeFact({
        name: "Upwork Profile",
        kind: "profile",
        quote: "I'm setting up my Upwork profile.",
        summary: "Setting up Upwork profile",
        nature: "project",
        objectiveHint: "setup_onboarding",
      }),
    ]),
    [],
  );
  const [upworkAct] = buildActivities(upworkWorld, { now });
  assert.equal(resolveWorkspaceCapabilities(upworkAct).primaryLayout, "setup");

  // 5. Shoulder physiotherapy stretches -> health_exercise routine (calm spiral metaphor)
  const physioWorld = project(
    observations("n-physio", "2026-12-28T09:00:00.000Z", [
      makeFact({
        name: "Shoulder Physiotherapy",
        kind: "exercise",
        quote: "Doing shoulder physiotherapy stretches as advised by my doctor.",
        summary: "Doing doctor-advised shoulder physiotherapy stretches",
        nature: "ongoing_activity",
        objectiveHint: "health_routine",
      }),
    ]),
    [],
  );
  const [physioAct] = buildActivities(physioWorld, { now });
  const physioRes = resolveWorkspaceCapabilities(physioAct);
  assert.equal(physioRes.primaryLayout, "practice");
  assert.equal(physioRes.practiceSubtype, "health_exercise");
});

test("Shared daily practice state stays synchronized across Not today -> Busy -> reload -> Change -> Log session", () => {
  const tz = "Asia/Kolkata";
  const now = new Date("2026-12-28T13:00:00.000Z"); // 18:30 IST on Dec 28

  const baseObs = observations("n-yoga-init", "2026-12-28T04:00:00.000Z", [
    makeFact({
      name: "Yoga",
      kind: "habit",
      quote: "I want to do yoga daily, kabhi skip ho to ho.",
      summary: "Decided to build a daily yoga habit",
      nature: "ongoing_activity",
      objectiveHint: "recurring_practice",
      semantics: {
        kind: "commitment",
        performed: false,
        durationMinutes: null,
        quantity: null,
        unit: "",
        recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "kabhi skip ho to ho" },
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "",
        historical: false,
        certainty: "explicit",
      },
    }),
  ]);

  // Step 1: Pending
  const w1 = project(baseObs, []);
  const [a1] = buildActivities(w1, { now, timezone: tz });
  const d1 = resolveDailyPracticeState(a1, { now, timezone: tz });
  assert.equal(d1.status, "pending");

  // Step 2: Not today + Busy (simulates clicking Not today then Busy reason chip)
  const notTodayObs = observations("n-yoga-skip", "2026-12-28T12:30:00.000Z", [
    makeFact({
      name: "Yoga",
      kind: "habit",
      quote: "Not today — Busy",
      summary: "Not today — Busy",
      quickActionId: "not_done",
      quickActionLabel: "Not today",
      nature: "ongoing_activity",
      semantics: {
        kind: "not_performed",
        performed: false,
        durationMinutes: null,
        quantity: null,
        unit: "",
        recurrence: null,
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "",
        historical: false,
        certainty: "explicit",
      },
    }),
  ]);
  const w2 = project([...baseObs, ...notTodayObs], []);
  const [a2] = buildActivities(w2, { now, timezone: tz });

  const d2 = resolveDailyPracticeState(a2, { now, timezone: tz });
  const g2 = buildPracticeGardenModel(a2, { now, timezone: tz });
  const res2 = resolveWorkspaceCapabilities(a2);
  const snap2 = summarizeWorkspaceProgress(a2, { resolution: res2, timezone: tz, now });

  assert.equal(d2.status, "not_done");
  assert.equal(d2.reason, "Busy");
  assert.equal(g2.notDoneToday, true);
  assert.equal(g2.todayReason, "Busy");
  assert.equal(snap2.statusLine, "Not practised today · Busy");

  // Step 3: Later user clicks Change -> Log a session -> transitions cleanly to practised (count 1)
  const sessionObs = observations("n-yoga-done", "2026-12-28T13:00:00.000Z", [
    makeFact({
      name: "Yoga",
      kind: "habit",
      quote: "Practised",
      summary: "Practised",
      quickActionId: "practice_session",
      quickActionLabel: "Practised",
      nature: "ongoing_activity",
      semantics: {
        kind: "practice_session",
        performed: true,
        durationMinutes: 20,
        quantity: 1,
        unit: "sessions",
        recurrence: null,
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "",
        historical: false,
        certainty: "explicit",
      },
    }),
  ]);
  const w3 = project([...baseObs, ...notTodayObs, ...sessionObs], []);
  const [a3] = buildActivities(w3, { now, timezone: tz });

  const d3 = resolveDailyPracticeState(a3, { now, timezone: tz });
  const g3 = buildPracticeGardenModel(a3, { now, timezone: tz });
  const snap3 = summarizeWorkspaceProgress(a3, { resolution: res2, timezone: tz, now });

  assert.equal(d3.status, "practised");
  assert.equal(d3.sessionCount, 1);
  assert.equal(g3.practisedToday, true);
  assert.equal(g3.totalSessions, 1);
  assert.equal(snap3.badgeText, "Today ✓");
});

test("Home prioritization ranks high-priority deadline first, separates setup & routines, respects passed deadlines, and guards greeting name", () => {
  const tz = "Asia/Kolkata";
  const now = new Date("2026-12-28T13:30:00.000Z"); // 19:00 IST (evening)

  const rows = [
    ...observations("n-yoga", "2026-12-28T05:00:00.000Z", [
      makeFact({
        name: "Yoga",
        kind: "habit",
        quote: "Want to do yoga daily",
        nature: "ongoing_activity",
        objectiveHint: "recurring_practice",
        semantics: {
          kind: "commitment",
          performed: false,
          durationMinutes: null,
          quantity: null,
          unit: "",
          recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "" },
          schedulingRequested: false,
          reminderRequested: false,
          scheduledFor: "",
          historical: false,
          certainty: "explicit",
        },
      }),
    ]),
    ...observations("n-vest", "2026-12-28T06:00:00.000Z", [
      makeFact({
        name: "Vestibular exercise",
        kind: "exercise",
        quote: "Completed first vestibular exercise session today",
        nature: "ongoing_activity",
        objectiveHint: "health_routine",
        semantics: {
          kind: "practice_session",
          performed: true,
          durationMinutes: null,
          quantity: 1,
          unit: "sessions",
          recurrence: null,
          schedulingRequested: false,
          reminderRequested: false,
          scheduledFor: "",
          historical: false,
          certainty: "explicit",
        },
      }),
    ]),
    ...observations("n-fl", "2026-12-28T07:00:00.000Z", [
      makeFact({
        name: "Freelancer Profile",
        kind: "profile",
        quote: "Setting up my Freelancer profile",
        nature: "project",
        objectiveHint: "setup_onboarding",
      }),
    ]),
    ...observations("n-col", "2026-12-28T08:00:00.000Z", [
      makeFact({
        name: "College project form",
        kind: "task",
        quote: "College project form to be filled within next 3 days - priority !",
        nature: "finite_task",
        priority: "high",
        objectiveHint: "finite_responsibility",
        semantics: {
          kind: "commitment",
          performed: false,
          durationMinutes: null,
          quantity: null,
          unit: "",
          recurrence: null,
          schedulingRequested: false,
          reminderRequested: false,
          scheduledFor: "2026-12-31T16:30:00.000Z",
          historical: false,
          certainty: "explicit",
        },
      }),
    ]),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now, timezone: tz });

  const tasks = [
    {
      id: "task-college",
      title: "College project form",
      content: "College project form to be filled within next 3 days - priority !",
      due_at: "2026-12-31T16:30:00.000Z",
      priority: "high",
      completed: false,
      tags: ["college", "priority"],
      subtasks: [],
      created_at: "2026-12-28T08:00:00.000Z",
      updated_at: "2026-12-28T08:00:00.000Z",
    },
    {
      id: "task-freelancer",
      title: "Set up Freelancer Profile",
      content: "Fill main details, verify phone, add showcase video",
      due_at: null,
      completed: false,
      tags: ["freelancer"],
      subtasks: [
        { id: "s1", title: "Fill in main profile details", completed: false },
        { id: "s2", title: "Verify phone number", completed: false },
        { id: "s3", title: "Add 3D showcase video", completed: false },
      ],
      created_at: "2026-12-28T07:00:00.000Z",
      updated_at: "2026-12-28T07:00:00.000Z",
    },
  ];

  const plan = buildHomePlan({
    tasks,
    activities,
    workItems: [],
    preferredName: "",
    user: {
      email: "ndsolanki19121949@gmail.com",
      user_metadata: { given_name: "Nd", full_name: "Nd Solanki" },
    },
    now,
    timezone: tz,
  });

  // Greeting guard blocks "Nd" initials
  assert.equal(plan.greetingText, "Good evening.");
  assert.equal(
    resolveGreetingName("", { email: "ndsolanki19121949@gmail.com", user_metadata: { given_name: "Nd" } }),
    "",
  );
  assert.equal(resolveGreetingName("Aaditya", { user_metadata: { given_name: "Nd" } }), "Aaditya");

  // Needs Your Attention has College project form first with due date & priority
  assert.equal(plan.needsAttention.length, 1);
  assert.equal(plan.needsAttention[0].title, "College project form");
  assert.equal(plan.needsAttention[0].isHighPriority, true);
  assert.match(plan.needsAttention[0].subtitle, /Due December 31 · 3 days remaining/);
  assert.equal(plan.needsAttention[0].secondaryLine, "Marked as a priority.");
  assert.ok(plan.needsAttention[0].rankExplanation.score >= 80);

  // Continue has Freelancer Profile with 3 steps to finish
  assert.equal(plan.continueWork.length, 1);
  assert.equal(plan.continueWork[0].title, "Freelancer Profile");
  assert.equal(plan.continueWork[0].totalStepCount, 3);
  assert.equal(plan.continueWork[0].pendingStepCount, 3);

  // Today's Routines has ONLY Yoga and Vestibular exercise — NEVER College project form or Freelancer Profile!
  const routineNames = plan.todaysRoutines.map((r) => r.title).sort();
  assert.deepEqual(routineNames, ["Vestibular exercise", "Yoga"]);

  // Moved forward shows Vestibular exercise first session
  assert.equal(plan.movedForward.length, 1);
  assert.equal(plan.movedForward[0].title, "Vestibular exercise");

  // New single-day account has NO fabricated multi-day summary
  assert.equal(plan.recentProgress, null);

  // Past deadline test: advance clock 5 days past Dec 31 -> still open, says "Due date passed", NEVER completed!
  const afterDeadline = new Date("2027-01-03T13:30:00.000Z");
  const overduePlan = buildHomePlan({
    tasks,
    activities,
    workItems: [],
    now: afterDeadline,
    timezone: tz,
  });
  assert.equal(overduePlan.needsAttention[0].title, "College project form");
  assert.equal(overduePlan.needsAttention[0].isPastDeadline, true);
  assert.match(overduePlan.needsAttention[0].subtitle, /Due date passed/);
});
