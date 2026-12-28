const test = require("node:test");
const assert = require("node:assert/strict");
const {
  observations,
  project,
  findCanonicalSubject,
} = require("../.test-build/universe");
const {
  buildActivities,
  buildActivityProgressProfile,
  buildResumeContext,
  getAttentionItems,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
} = require("../.test-build/activity-memory");
const { countCareerUpdates } = require("../.test-build/work");
const { taskList } = require("../.test-build/tasks");
const { directIntentions } = require("../.test-build/review");
const { buildQuickActionFact, inferQuickActionFromLabel } = require("../.test-build/quick-actions");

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

function obs(noteId, at, overrides) {
  return observations(noteId, at, [
    {
      name: "Item",
      kind: "activity",
      alias: "",
      quote: "Sample quote.",
      owner: "self",
      intent: "mentioned",
      status: "Active",
      paths: [["Activities", "Item"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "timeline",
      nature: "ongoing_activity",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Sample summary.",
      role: "mention",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
      ...overrides,
    },
  ])[0];
}

test("SCENARIO 1 — FLEXIBLE PERSONAL HABIT (Yoga): decision -> 20 min session -> weekend shift", () => {
  const day1 = "2026-12-20T08:00:00.000Z";
  const day2 = "2026-12-21T07:30:00.000Z";
  const day5 = "2026-12-24T09:00:00.000Z";

  // 1. Decision establishes flexible commitment, zero performed sessions, zero tasks/reminders
  const o1 = obs("n-yoga-1", day1, {
    name: "Yoga",
    kind: "habit",
    quote: "Aaj se yoga daily karne ki koshish karunga, kabhi skip ho gaya toh bhi theek hai bas aadat banani hai.",
    intent: "start flexible daily yoga habit",
    status: "Committed (flexible)",
    role: "decision",
    summary: "Decided to build a flexible daily yoga habit (skipping occasionally is okay).",
    semantics: {
      ...baseSem,
      kind: "commitment",
      performed: false,
      recurrence: {
        frequency: "daily",
        interval: 1,
        flexible: true,
        flexibilityNote: "Skipping occasionally is okay; focused on building the habit.",
      },
    },
  });

  const world1 = project([o1], []);
  const acts1 = buildActivities(world1, { now: new Date(day1), timezone: "Asia/Kolkata" });
  assert.equal(acts1.length, 1);
  const yoga1 = acts1[0];
  assert.equal(yoga1.eligibility.eligible, true, "Commitment establishes ongoing intention automatically");
  assert.equal(yoga1.decisions.length, 1, "Decision appears in history");
  assert.equal(yoga1.recurrencePreference?.frequency, "daily");
  assert.equal(yoga1.recurrencePreference?.flexible, true);

  const prof1 = buildActivityProgressProfile(yoga1, new Date(day1), "Asia/Kolkata");
  assert.equal(prof1.practiceSessions, 0, "Decision alone must record 0 performed sessions");
  assert.equal(prof1.practiceDays.length, 0, "Decision alone must record 0 practice days");
  assert.equal(prof1.totalPracticeMinutes, 0);

  // Explicit false task_intent produces zero tasks and zero review task obligations
  const ledgerItem = {
    id: "item-yoga-1",
    note_id: "n-yoga-1",
    category: "Task",
    content: o1.quote,
    event_timestamp: day1,
    created_at: day1,
    calendar_action: { is_actionable: false, kind: "none", task_intent: false },
  };
  assert.equal(taskList([ledgerItem], "Asia/Kolkata").length, 0, "No unintended task created");
  assert.equal(directIntentions([ledgerItem]).length, 0, "No invented task/reminder obligation");

  // 2. Performed session: "Aaj 20 minute yoga kiya." -> same canonical subject!
  const o2 = obs("n-yoga-2", day2, {
    name: "Daily Yoga",
    kind: "practice",
    quote: "Aaj 20 minute yoga kiya.",
    intent: "practiced yoga",
    status: "Practiced 20 min",
    role: "experience",
    summary: "Practiced yoga for 20 minutes.",
    semantics: {
      ...baseSem,
      kind: "practice_session",
      performed: true,
      durationMinutes: 20,
      quantity: 1,
      unit: "sessions",
    },
  });
  const matched = findCanonicalSubject(world1.items, o2);
  assert.equal(matched, yoga1.id, "Phrasing variant 'Daily Yoga' resolves to canonical 'Yoga'");
  o2.subject = matched;

  const world2 = project([o1, o2], []);
  const yoga2 = buildActivities(world2, { now: new Date(day2), timezone: "Asia/Kolkata" })[0];
  const prof2 = buildActivityProgressProfile(yoga2, new Date(day2), "Asia/Kolkata");
  assert.equal(prof2.practiceSessions, 1);
  assert.equal(prof2.practiceDays.length, 1);
  assert.equal(prof2.totalPracticeMinutes, 20);

  // 3. Preference change: "Ab weekends pe hi karunga."
  const o3 = obs("n-yoga-3", day5, {
    name: "Yoga",
    kind: "habit",
    quote: "Ab weekends pe hi karunga.",
    intent: "switch yoga to weekends",
    status: "Weekends only",
    role: "decision",
    summary: "Switched yoga preference to weekends only.",
    semantics: {
      ...baseSem,
      kind: "decision",
      performed: false,
      recurrence: {
        frequency: "weekends",
        interval: 1,
        flexible: true,
        flexibilityNote: "Switched to weekends only.",
      },
    },
  });
  o3.subject = yoga1.id;

  const world3 = project([o1, o2, o3], []);
  const yoga3 = buildActivities(world3, { now: new Date(day5), timezone: "Asia/Kolkata" })[0];
  const prof3 = buildActivityProgressProfile(yoga3, new Date(day5), "Asia/Kolkata");
  assert.equal(yoga3.recurrencePreference?.frequency, "weekends", "Current preference updated");
  assert.equal(yoga3.history.length, 3, "Earlier history preserved");
  assert.equal(yoga3.history[0].semantics?.recurrence?.frequency, "daily", "Original preference preserved in history");
  assert.equal(prof3.practiceSessions, 1, "No fabricated missed or extra sessions");
  assert.equal(prof3.practiceDays.length, 1);
});

test("SCENARIO 2 — JOB SEARCH: aggregate discovery vs applications without inventing companies", () => {
  const o1 = obs("n-job-1", "2026-12-20T10:00:00Z", {
    name: "Job search",
    kind: "career",
    nature: "long_term_ambition",
    quote: "Looking for a better full-time software development job.",
    summary: "Looking for a better full-time software development job.",
    role: "intention",
  });
  const world1 = project([o1], []);
  const jobId = world1.items[0].id;

  const o2 = obs("n-job-2", "2026-12-21T11:00:00Z", {
    name: "Job hunt",
    kind: "career",
    quote: "Found 10 interesting openings.",
    intent: "found openings",
    summary: "Found 10 interesting openings.",
    role: "observation",
    semantics: {
      ...baseSem,
      kind: "observation",
      performed: true,
      quantity: 10,
      unit: "openings",
    },
  });
  assert.equal(findCanonicalSubject(world1.items, o2), jobId, "Job hunt unifies with Job search");
  o2.subject = jobId;

  const o3 = obs("n-job-3", "2026-12-21T16:00:00Z", {
    name: "Job search",
    kind: "career",
    quote: "Applied to 4 companies today.",
    intent: "applied to companies",
    summary: "Applied to 4 companies.",
    role: "observation",
    progress: true,
    semantics: {
      ...baseSem,
      kind: "action_performed",
      performed: true,
      quantity: 4,
      unit: "applications",
    },
  });
  o3.subject = jobId;

  const world = project([o1, o2, o3], []);
  const acts = buildActivities(world, { now: new Date("2026-12-22T10:00:00Z") });
  assert.equal(acts.length, 1, "Single unified job-search activity");
  const counts = countCareerUpdates(acts[0].history);
  assert.equal(counts.opportunities, 10, "10 discovered opportunities tracked distinctly");
  assert.equal(counts.applications, 4, "4 applications tracked distinctly");
  assert.equal(counts.interviews, 0);
});

test("SCENARIO 3 — SOFTWARE DEV (GestureOS): issue -> agent reported -> failed test -> confirmed fix", () => {
  const o1 = obs("n-g-1", "2026-12-20T10:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    quote: "Working on GestureOS. The maximize command doesn't work.",
    role: "issue",
    summary: "The maximize command doesn't work.",
  });
  const id = o1.subject;

  const o2 = obs("n-g-2", "2026-12-20T14:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    quote: "Copilot says it implemented the fix.",
    role: "experiment",
    verificationPending: true,
    summary: "Copilot reported a fix for maximize — pending verification.",
    semantics: { ...baseSem, kind: "reported_unverified", performed: false },
  });
  o2.subject = id;

  // At step 2: must NOT be marked resolved or progress; must surface verification_pending!
  const world2 = project([o1, o2], []);
  const act2 = buildActivities(world2, { now: new Date("2026-12-20T15:00:00Z") })[0];
  assert.equal(act2.signals.progressEvents, 0, "Reported unverified must not count as confirmed progress");
  const attn2 = getAttentionItems(world2, { now: new Date("2026-12-20T15:00:00Z") });
  assert.ok(attn2.some((a) => a.kind === "verification_pending"), "Surfaces verification_pending");

  // Step 3: Tested it, still broken
  const o3 = obs("n-g-3", "2026-12-20T16:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    quote: "Tested it, still broken.",
    role: "issue",
    summary: "Tested maximize fix — still broken.",
    semantics: { ...baseSem, kind: "effort", performed: true },
  });
  o3.subject = id;

  const world3 = project([o1, o2, o3], []);
  const act3 = buildActivities(world3, { now: new Date("2026-12-20T17:00:00Z") })[0];
  assert.ok(act3.unresolvedIssues.length >= 1, "Failed test remains an open issue");

  // Step 4: Finally maximize works now
  const o4 = obs("n-g-4", "2026-12-21T10:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    quote: "Finally maximize works now.",
    role: "resolution",
    progress: true,
    outcome: true,
    summary: "Maximize command now works reliably.",
    semantics: { ...baseSem, kind: "resolution", performed: true },
  });
  o4.subject = id;

  const world4 = project([o1, o2, o3, o4], []);
  const act4 = buildActivities(world4, { now: new Date("2026-12-21T11:00:00Z") })[0];
  assert.equal(act4.unresolvedIssues.length, 0, "No unresolved issue remains after confirmed resolution");
  assert.equal(act4.history.length, 4, "Full chronological history preserved");
  assert.equal(act4.outcomes.length, 1);
});

test("SCENARIO 4 & 5 — MONITORING (Portfolio) & ORDINARY PERSONAL MEMORY (Silver Palace)", () => {
  const p1 = obs("n-p-1", "2026-12-20T09:30:00Z", {
    name: "Portfolio",
    kind: "investing",
    nature: "ongoing_activity",
    userRelation: "maintaining",
    quote: "Checked portfolio, nothing interesting today.",
    summary: "Checked portfolio — nothing interesting.",
    semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 1, unit: "checks" },
  });
  const p2 = obs("n-p-2", "2026-12-20T14:30:00Z", {
    name: "My portfolio",
    kind: "portfolio",
    nature: "ongoing_activity",
    userRelation: "maintaining",
    quote: "Checked portfolio again in the afternoon, still holding.",
    summary: "Checked portfolio again — still holding.",
    semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 1, unit: "checks" },
  });
  const worldP1 = project([p1], []);
  const canonicalPort = findCanonicalSubject(worldP1.items, p2);
  assert.equal(canonicalPort, p1.subject);
  p2.subject = canonicalPort;

  const silver = obs("n-sp-1", "2026-12-20T21:00:00Z", {
    name: "Silver Palace",
    kind: "game",
    nature: "interest",
    userRelation: "exploring",
    isStandaloneActivity: false,
    quote: "Silver Palace looks beautiful, someday I want to play it.",
    summary: "Silver Palace looks beautiful — want to play someday.",
    role: "intention",
    semantics: { ...baseSem, kind: "aspiration", performed: false },
  });

  const world = project([p1, p2, silver], []);
  const acts = buildActivities(world, { now: new Date("2026-12-21T10:00:00Z") });
  const port = acts.find((a) => a.id === p1.subject);
  const sp = acts.find((a) => a.name === "Silver Palace");

  assert.equal(port.history.length, 2, "Two independent check occurrences retained");
  assert.equal(port.lifecycle, "active", "Monitoring activity stays active, never permanently completed");
  assert.equal(port.outcomes.length, 0, "No transaction or outcome invented");

  assert.ok(sp, "Original personal memory preserved in Universe");
  assert.equal(sp.eligibility.eligible, false, "Wishlist interest does not force a workspace");
  assert.equal(sp.eligibility.tier, "universe_only");
  assert.equal(sp.milestones.length, 0);
});

test("SCENARIO 6 & 7 — MIXED ENTRY & IRREGULAR USER RETURNING AFTER 15 DAYS", () => {
  const mixedAt = "2026-12-10T18:00:00Z";
  const job = obs("n-mix-1", mixedAt, {
    name: "Job search",
    kind: "career",
    nature: "long_term_ambition",
    quote: "Applied to three companies, checked my portfolio and Copilot finished the login fix but I haven't tested it.",
    intent: "applied",
    summary: "Applied to 3 companies.",
    progress: true,
    semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 3, unit: "applications" },
  });
  const port = obs("n-mix-1", mixedAt, {
    name: "Portfolio",
    kind: "investing",
    nature: "ongoing_activity",
    userRelation: "maintaining",
    quote: "Applied to three companies, checked my portfolio and Copilot finished the login fix but I haven't tested it.",
    intent: "checked",
    summary: "Checked portfolio.",
    semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 1, unit: "checks" },
  });
  const app = obs("n-mix-1", mixedAt, {
    name: "SignalDesk",
    kind: "project",
    nature: "project",
    quote: "Applied to three companies, checked my portfolio and Copilot finished the login fix but I haven't tested it.",
    intent: "login fix reported",
    summary: "Copilot finished the login fix — awaiting testing.",
    verificationPending: true,
    semantics: { ...baseSem, kind: "reported_unverified", performed: false },
  });

  const world = project([job, port, app], []);
  // User returns 15 full days later!
  const returnNow = new Date("2026-12-25T19:00:00Z");
  const snap = getCurrentLifeSnapshot(world, { now: returnNow });
  const acts = buildActivities(world, { now: returnNow });

  const jobAct = acts.find((a) => a.name === "Job search");
  const appAct = acts.find((a) => a.name === "SignalDesk");
  assert.equal(countCareerUpdates(jobAct.history).applications, 3);
  assert.equal(appAct.signals.progressEvents, 0, "Unverified Copilot fix is not counted as verified progress");
  assert.ok(snap.attentionItems.some((a) => a.activityId === appAct.id && a.kind === "verification_pending"));

  const resume = buildResumeContext(world, appAct.id, { now: returnNow });
  assert.equal(resume.gapDays, 15);
  assert.equal(resume.lifecycle, "active", "15-day absence does not declare failure or abandon activity");
  assert.ok(resume.lastDoing.summary.includes("login fix"));
});

test("A-Q SEMANTIC DISTINCTION MATRIX + ONE-TAP UNIFICATION", () => {
  // 1-tap quick actions produce identical semantic metadata to natural-language entries
  const qaPractice = buildQuickActionFact({
    activityName: "Yoga",
    activityKind: "habit",
    activityPaths: [["Wellness", "Yoga"]],
    action: inferQuickActionFromLabel("Practiced"),
    count: 1,
  });
  assert.equal(qaPractice.semantics?.kind, "practice_session");
  assert.equal(qaPractice.semantics?.performed, true);

  const qaApplied = buildQuickActionFact({
    activityName: "Job search",
    activityKind: "career",
    activityPaths: [["Career", "Job search"]],
    action: inferQuickActionFromLabel("Applied"),
    count: 2,
  });
  assert.equal(qaApplied.semantics?.kind, "action_performed");
  assert.equal(qaApplied.semantics?.quantity, 2);
  assert.equal(qaApplied.semantics?.unit, "applications");

  // Other person's activity stays universe_only; skipped session is never performed
  const otherPerson = obs("n-aq-1", "2026-12-25T10:00:00Z", {
    name: "Rahul's startup",
    kind: "project",
    owner: "Rahul",
    quote: "Rahul is building an edtech app.",
    summary: "Rahul is building an edtech app.",
  });
  const skipped = obs("n-aq-2", "2026-12-25T11:00:00Z", {
    name: "Yoga",
    kind: "habit",
    quote: "Skipped yoga today because I was tired.",
    summary: "Skipped yoga today.",
    semantics: { ...baseSem, kind: "skipped", performed: false },
  });
  const world = project([otherPerson, skipped], []);
  const acts = buildActivities(world, { now: new Date("2026-12-25T12:00:00Z") });
  const rahul = acts.find((a) => a.name === "Rahul's startup");
  const yoga = acts.find((a) => a.name === "Yoga");
  assert.equal(rahul.eligibility.eligible, false);
  const yogaProf = buildActivityProgressProfile(yoga, new Date("2026-12-25T12:00:00Z"));
  assert.equal(yogaProf.practiceSessions, 0, "Skipped session must NEVER count as performed");
  assert.equal(yogaProf.practiceDays.length, 0);
  const devs = getRecentDevelopments(world, { now: new Date("2026-12-25T12:00:00Z"), recentDays: 7 });
  assert.equal(devs.counts.milestones, 0);
});

test("REGRESSION: flexible habit never leaks into Tasks and always qualifies for Home & Sidebar regardless of nature", () => {
  // Even if Gemini slips is_task=true with "Build Daily Yoga Habit" and subtasks, taskList() must reject it
  const leakedHabitTask = {
    id: "item-habit-leak",
    note_id: "n-habit-leak",
    category: "Task",
    content: "Aaj se yoga daily karne ki koshish karunga, kabhi skip ho gaya toh bhi theek hai bas aadat banani hai.",
    event_timestamp: "2026-12-28T10:00:00.000Z",
    created_at: "2026-12-28T10:00:00.000Z",
    calendar_action: {
      is_actionable: false,
      kind: "none",
      task_intent: true,
      task: {
        version: 1,
        title: "Build Daily Yoga Habit",
        kind: "task",
        due_at: null,
        subtasks: [
          { id: "s1", title: "Try to do yoga daily", completed: false },
          { id: "s2", title: "Build it into a regular habit even if occasionally skipped", completed: false },
        ],
      },
    },
  };
  assert.equal(taskList([leakedHabitTask], "Asia/Kolkata").length, 0, "Flexible yoga habit must NEVER appear in Tasks");

  // Even if Gemini emits nature="decision", userRelation="exploring", isStandaloneActivity=false on a commitment,
  // it must STILL become eligible (tier="ongoing") for Home & Sidebar!
  const decYoga = obs("n-yoga-dec", "2026-12-28T10:00:00.000Z", {
    name: "Yoga",
    kind: "habit",
    nature: "decision",
    userRelation: "exploring",
    isStandaloneActivity: false,
    futureIntention: "",
    quote: "Aaj se yoga daily karne ki koshish karunga, kabhi skip ho gaya toh bhi theek hai bas aadat banani hai.",
    summary: "Building a flexible daily yoga habit.",
    semantics: {
      ...baseSem,
      kind: "commitment",
      performed: false,
      recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "Skipping is okay" },
    },
  });
  const world = project([decYoga], []);
  const acts = buildActivities(world, { now: new Date("2026-12-28T11:00:00.000Z"), timezone: "Asia/Kolkata" });
  assert.equal(acts[0].eligibility.eligible, true);
  assert.equal(acts[0].eligibility.tier, "ongoing");
});
