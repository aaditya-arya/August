const test = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveWorkspaceCapabilities,
  extractSetupSteps,
  summarizeWorkspaceProgress,
  computeContinuitySuggestions,
  matchLinkedTasksForActivity,
} = require("../.test-build/workspace-capabilities");
const {
  buildPracticeGardenModel,
  selectPracticeMetaphor,
  buildNaturalIntention,
} = require("../.test-build/practice-workspace");
const { buildQuickActionFact } = require("../.test-build/quick-actions");
const { inferActivityWorkflow } = require("../.test-build/work");
const { resolveWorkspaceIdentity } = require("../.test-build/workspace-identity");
const { project, observations } = require("../.test-build/universe");
const { buildActivities } = require("../.test-build/activity-memory");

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

function makeObs(overrides) {
  return observations(overrides.note || "n1", overrides.at || "2026-12-28T08:00:00.000Z", [
    {
      name: "Yoga",
      kind: "habit",
      alias: "yoga",
      quote: "I want to do yoga daily, kabhi skip ho to ho.",
      owner: "self",
      intent: "build daily yoga habit",
      status: "Starting",
      paths: [["Health & Fitness"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "timeline",
      nature: "ongoing_activity",
      role: "decision",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Decided to build a flexible daily yoga habit",
      attention: true,
      progress: false,
      outcome: false,
      ...overrides,
    },
  ])[0];
}

test("Acceptance 1–7: Yoga flexible habit, Not today (NO invented rest), Intentional rest, Later, Partial, Practising after noncompletion, Multiple sessions, Unanswered day", () => {
  const now = new Date("2026-12-28T15:00:00.000Z");
  const commit = makeObs({
    note: "n-commit",
    at: "2026-12-21T07:00:00.000Z",
    semantics: {
      ...baseSem,
      kind: "commitment",
      performed: false,
      recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "kabhi skip ho to ho" },
    },
  });

  // 1. Yoga gets flexible daily intention + lotus metaphor
  const act1 = buildActivities(project([commit], []), { now, timezone: "Asia/Kolkata" })[0];
  const m1 = buildPracticeGardenModel(act1, { now, timezone: "Asia/Kolkata" });
  assert.equal(m1.intention.subtitle, "I'd like to practise daily, with room for days off.");
  assert.equal(m1.metaphor.bloomSymbol, "🪷");
  assert.equal(m1.metaphor.isHealthRoutine, false);

  // 2. Explicitly NOT practising today -> kind="not_performed", NOT intentional rest!
  const notDoneFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health & Fitness"]],
    action: { id: "not_done", label: "Not today", behavior: "observation" },
    checkInState: "not_done",
    count: 1,
  });
  assert.equal(notDoneFact.semantics.kind, "not_performed");
  assert.equal(notDoneFact.semantics.performed, false);
  const notDoneObs = { ...notDoneFact, id: "nd-1", note: "n-nd-1", subject: commit.subject, at: "2026-12-28T10:00:00.000Z" };
  const act2 = buildActivities(project([commit, notDoneObs], []), { now, timezone: "Asia/Kolkata" })[0];
  const m2 = buildPracticeGardenModel(act2, { now, timezone: "Asia/Kolkata" });
  assert.equal(m2.todayStatus, "not_done");
  assert.equal(m2.restedToday, false, "Simple noncompletion must NEVER become intentional rest");
  assert.equal(m2.notDoneToday, true);
  assert.equal(m2.totalSessions, 0);

  // 3. Intentional rest on Dec 27 -> status="rest" (🌙)
  const restFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health & Fitness"]],
    action: { id: "rest_day", label: "Rest day", behavior: "observation" },
    checkInState: "intentional_rest",
    count: 1,
  });
  const restObs = { ...restFact, id: "r-1", note: "n-r-1", subject: commit.subject, at: "2026-12-27T10:00:00.000Z" };

  // 4. Deferred until later on Dec 26 -> status="later" (◷)
  const laterFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health & Fitness"]],
    action: { id: "later", label: "Later", behavior: "observation" },
    checkInState: "later",
    count: 1,
  });
  const laterObs = { ...laterFact, id: "l-1", note: "n-l-1", subject: commit.subject, at: "2026-12-26T10:00:00.000Z" };

  // Partial session on Dec 25 -> status="partial" (🌱)
  const partialFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health & Fitness"]],
    action: { id: "partial", label: "Partial session", behavior: "interaction", incrementCounter: true },
    checkInState: "partial",
    count: 1,
  });
  const partialObs = { ...partialFact, id: "p-1", note: "n-p-1", subject: commit.subject, at: "2026-12-25T10:00:00.000Z" };

  // 5 & 6. Practising twice on Dec 28 AFTER selecting "Not today" -> updates effective state to practised, counts 2 sessions on 1 distinct day
  const doneFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health & Fitness"]],
    action: { id: "practice_session", label: "Practised", behavior: "interaction", incrementCounter: true },
    checkInState: "completed",
    count: 1,
  });
  const done1 = { ...doneFact, id: "d-1", note: "n-d-1", subject: commit.subject, at: "2026-12-28T11:30:00.000Z" };
  const done2 = { ...doneFact, id: "d-2", note: "n-d-2", subject: commit.subject, at: "2026-12-28T14:30:00.000Z" };

  const actAll = buildActivities(
    project([commit, notDoneObs, restObs, laterObs, partialObs, done1, done2], []),
    { now, timezone: "Asia/Kolkata" },
  )[0];
  const mAll = buildPracticeGardenModel(actAll, { now, timezone: "Asia/Kolkata" });
  assert.equal(mAll.todayStatus, "practised", "Practising after Not today updates day state cleanly");
  assert.equal(mAll.todaySessionCount, 2);
  assert.equal(mAll.distinctPracticeDays, 2, "Dec 25 (partial) + Dec 28 (2 sessions) = 2 distinct days");
  assert.equal(mAll.monthCells.find((c) => c.dateKey === "2026-12-27").status, "rest");
  assert.equal(mAll.monthCells.find((c) => c.dateKey === "2026-12-26").status, "later");
  assert.equal(mAll.monthCells.find((c) => c.dateKey === "2026-12-25").status, "partial");
  // 7. Unanswered day (Dec 24) stays "empty", NEVER failure
  assert.equal(mAll.monthCells.find((c) => c.dateKey === "2026-12-24").status, "empty");
});

test("Acceptance 8–9: Vestibular exercise differs completely from Yoga (calm marker, no invented schedule, no fire emoji, no milestones)", () => {
  const now = new Date("2026-12-28T15:00:00.000Z");
  const vestObs = makeObs({
    note: "n-v1",
    name: "vestibular exercise",
    kind: "exercise",
    alias: "vestibular exercise",
    quote: "Completed my first vestibular exercise session today.",
    paths: [["Health", "Fitness"]],
    summary: "Completed first vestibular exercise session",
    role: "experience",
    semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1, unit: "sessions" },
  });
  const act = buildActivities(project([vestObs], []), { now, timezone: "Asia/Kolkata" })[0];
  const res = resolveWorkspaceCapabilities(act);
  assert.equal(res.primaryLayout, "practice");
  assert.equal(res.practiceSubtype, "health_exercise");

  const metaphor = selectPracticeMetaphor(act);
  assert.equal(metaphor.bloomSymbol, "🌀");
  assert.notEqual(metaphor.bloomSymbol, "🔥");
  assert.equal(metaphor.isHealthRoutine, true);
  assert.equal(resolveWorkspaceIdentity(act).emoji, "🌀");

  const intention = buildNaturalIntention(act);
  assert.notEqual(intention.subtitle, "I'd like to practise daily, with room for days off.");
  assert.equal(intention.frequencyLabel, null, "Must never invent a medical exercise frequency");

  const model = buildPracticeGardenModel(act, { now, timezone: "Asia/Kolkata" });
  assert.equal(model.milestones.length, 0, "Health routines must not push streak/milestone gamification");
  assert.equal(model.totalSessions, 1);

  const snap = summarizeWorkspaceProgress(act, { resolution: res, timezone: "Asia/Kolkata", now });
  assert.equal(snap.statusLine, "First session completed");
  assert.equal(snap.badgeText, "Today ✓");

  // Unknown-frequency recurring activity does not invent a schedule either
  const sketchObs = makeObs({
    note: "n-sk",
    name: "sketching",
    kind: "hobby",
    quote: "Started sketching again.",
    summary: "Started sketching again",
    paths: [["Personal", "Art"]],
    semantics: null,
  });
  const sketchAct = buildActivities(project([sketchObs], []), { now })[0];
  const sketchInt = buildNaturalIntention(sketchAct);
  assert.equal(sketchInt.frequencyLabel, null);
  assert.doesNotMatch(sketchInt.subtitle, /daily/i);
});

test("Acceptance 10–14: Freelancer Profile uses setup workspace (NOT Career job pipeline), zero double counting, evolves to client acquisition; genuine Job Search keeps pipeline", () => {
  const now = new Date("2026-12-28T15:00:00.000Z");
  const freeObs = makeObs({
    note: "n-fp1",
    name: "Freelancer Profile",
    kind: "career",
    alias: "Freelancer profile",
    quote: "Started setting up my Freelancer profile — fill in main details, select title, verify phone number, create 3D showcase video.",
    paths: [["Career"]],
    role: "mention",
    summary: "Started setting up your Freelancer profile",
    semantics: null,
  });
  const act = buildActivities(project([freeObs], []), { now })[0];
  const linkedTasks = [
    {
      id: "t-fp",
      title: "Set up Freelancer Profile",
      content: "Complete Freelancer account setup",
      completed: false,
      tags: ["freelancer"],
      subtasks: [
        { id: "st1", title: "Fill in main profile details", completed: true },
        { id: "st2", title: "Choose a professional title", completed: false },
        { id: "st3", title: "Verify phone number", completed: false },
        { id: "st4", title: "Create 3D showcase video", completed: false },
      ],
    },
  ];
  const children = [
    {
      id: "child-3d",
      name: "Freelancer Showcase 3D Video",
      lifecycle: "active",
      currentState: "In progress",
      readableSummary: "Editing demo clip",
      lastInvolvedAt: "2026-12-28T12:00:00.000Z",
    },
  ];

  // Category "Career" must NOT force job-application pipeline!
  assert.notEqual(inferActivityWorkflow(act), "Career");
  const matched = matchLinkedTasksForActivity(act, linkedTasks);
  assert.equal(matched.length, 1);
  const res = resolveWorkspaceCapabilities(act, { linkedTasks: matched, childActivities: children });
  assert.equal(res.primaryLayout, "setup");
  assert.equal(res.objective, "profile_setup");
  assert.ok(res.capabilities.includes("setup_checklist"));
  assert.ok(res.capabilities.includes("verification"));
  assert.ok(res.capabilities.includes("creative_deliverable"));
  assert.ok(!res.capabilities.includes("application_pipeline"));

  // Steps count ONLY subtasks (4 steps, NOT 5 with parent task!)
  const steps = extractSetupSteps(act, matched, children);
  assert.equal(steps.length, 4);
  assert.equal(steps.filter((s) => s.completed).length, 1);

  const snap = summarizeWorkspaceProgress(act, { resolution: res, linkedTasks: matched, childActivities: children, now });
  assert.equal(snap.progressFraction.done, 1);
  assert.equal(snap.progressFraction.total, 4);
  assert.match(snap.statusLine, /Profile setup · 1 of 4 steps done/);

  // Proactive continuity detects open verification while showcase video is active
  const cont = computeContinuitySuggestions(
    [{ activity: act, resolution: res, linkedTasks: matched, childActivities: children }],
    { now },
  );
  assert.equal(cont.length, 1);
  assert.equal(cont[0].kind, "verification_open");
  assert.match(cont[0].title, /Verify phone number/);
  assert.match(cont[0].detail, /Freelancer Showcase 3D Video/);

  // 13. Transition to client acquisition preserves setup history!
  const evolveObs = makeObs({
    note: "n-fp2",
    name: "Freelancer Profile",
    kind: "career",
    at: "2026-12-29T10:00:00.000Z",
    quote: "Profile complete ho gayi ab clients dhundhne hai.",
    summary: "Profile setup completed; ready to find clients",
    role: "milestone",
    semantics: { ...baseSem, kind: "decision", performed: false },
  });
  const evolvedAct = buildActivities(project([freeObs, evolveObs], []), { now })[0];
  const evolvedRes = resolveWorkspaceCapabilities(evolvedAct, { linkedTasks: matched, childActivities: children });
  assert.equal(evolvedRes.phase, "client_acquisition");
  assert.equal(evolvedRes.setupTransitionedToClients, true);
  assert.ok(evolvedRes.capabilities.includes("client_acquisition"));

  // 14. Genuine job search KEEPS application pipeline!
  const jobObs = makeObs({
    note: "n-job",
    name: "Full-time job search",
    kind: "career",
    quote: "Applied to 4 companies this week for software engineering roles.",
    paths: [["Career"]],
    role: "observation",
    summary: "Applied to 4 companies",
    semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 4, unit: "applications" },
  });
  const jobAct = buildActivities(project([jobObs], []), { now })[0];
  const jobRes = resolveWorkspaceCapabilities(jobAct);
  assert.equal(jobRes.objective, "job_search");
  assert.ok(jobRes.capabilities.includes("application_pipeline"));
});

test("Acceptance 15 & voluntary Forgot pattern: Software keeps dev workspace; >=3 Forgot triggers grounded observation", () => {
  const now = new Date("2026-12-28T15:00:00.000Z");
  const swObs = makeObs({
    note: "n-sw",
    name: "GestureOS",
    kind: "project",
    quote: "Debugging Linux desktop voice commands.",
    paths: [["Projects", "Software"]],
    semantics: null,
  });
  const swAct = buildActivities(project([swObs], []), { now })[0];
  const swRes = resolveWorkspaceCapabilities(swAct);
  assert.equal(swRes.objective, "software_development");
  assert.equal(swRes.primaryLayout, "project");

  // My World summary reflects real open issues & awaiting testing
  const swSnap = summarizeWorkspaceProgress(swAct, {
    resolution: swRes,
    workItems: [
      { state: "Blocked", kind: "Bug", title: "A" },
      { state: "Blocked", kind: "Bug", title: "B" },
      { state: "Awaiting verification", kind: "Feature", title: "C" },
    ],
    now,
  });
  assert.equal(swSnap.statusLine, "2 unresolved issues · 1 implementation awaiting testing");

  // Voluntary Forgot pattern on Yoga (3 times in last 30 days)
  const commit = makeObs({
    note: "n-y0",
    at: "2026-12-01T07:00:00.000Z",
    semantics: { ...baseSem, kind: "commitment", performed: false, recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "" } },
  });
  const fFact = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Health"]],
    action: { id: "not_done", label: "Not today", behavior: "observation" },
    checkInState: "not_done",
    skipReason: "Forgot",
    count: 1,
  });
  const f1 = { ...fFact, id: "f1", note: "nf1", subject: commit.subject, at: "2026-12-10T10:00:00.000Z" };
  const f2 = { ...fFact, id: "f2", note: "nf2", subject: commit.subject, at: "2026-12-15T10:00:00.000Z" };
  const f3 = { ...fFact, id: "f3", note: "nf3", subject: commit.subject, at: "2026-12-20T10:00:00.000Z" };
  const actForgot = buildActivities(project([commit, f1, f2, f3], []), { now, timezone: "Asia/Kolkata" })[0];
  const modelForgot = buildPracticeGardenModel(actForgot, { now, timezone: "Asia/Kolkata" });
  assert.ok(modelForgot.patternNotice);
  assert.equal(modelForgot.patternNotice.count, 3);
  assert.match(modelForgot.patternNotice.headline, /forgetting yoga 3 times/i);
});
