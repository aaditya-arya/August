"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  observations,
  project,
  findCanonicalSubject,
  normalizeSemanticDetails,
  reasoningVersion,
} = require("../.test-build/universe.js");
const { buildActivities } = require("../.test-build/activity-memory.js");
const {
  resolveActivityAuthority,
  sanitizeHttpUrl,
  SEMANTIC_CONTRACT_VERSION,
} = require("../.test-build/semantic-contract.js");
const { resolveWorkspaceCapabilities } = require("../.test-build/workspace-capabilities.js");
const { isRecurringPracticeActivity } = require("../.test-build/practice-workspace.js");
const {
  projectActivityState,
  projectDayOutcomes,
  localDateKeyForTz,
} = require("../.test-build/activity-projection.js");
const { buildHomePlan } = require("../.test-build/home-ranking.js");
const { planLegacyReinterpretation } = require("../.test-build/memory-repair.js");
const { taskUpdate, toTask } = require("../.test-build/tasks.js");

const IST = "Asia/Kolkata";

function makeFact(overrides) {
  return {
    name: overrides.name,
    alias: overrides.alias || "",
    kind: overrides.kind || "activity",
    owner: overrides.owner || "self",
    status: overrides.status || "open",
    intent: overrides.intent || "",
    quote: overrides.quote || overrides.name,
    paths: overrides.paths || [["Personal"]],
    related: overrides.related || [],
    options: overrides.options || [],
    nature: overrides.nature || "ongoing_activity",
    role: overrides.role || "mention",
    userRelation: overrides.userRelation || "pursuing",
    summary: overrides.summary || overrides.quote || overrides.name,
    occurredAt: overrides.occurredAt || "",
    attentionCount: overrides.attentionCount ?? null,
    progress: overrides.progress ?? false,
    outcome: overrides.outcome ?? false,
    reasoning: overrides.reasoning || "",
    futureIntention: overrides.futureIntention || "",
    openQuestion: overrides.openQuestion || "",
    parentActivity: overrides.parentActivity || "",
    resources: overrides.resources || [],
    verificationPending: overrides.verificationPending ?? false,
    priority: overrides.priority || null,
    objectiveHint: overrides.objectiveHint || null,
    semantics: overrides.semantics || null,
    semanticContract: overrides.semanticContract || null,
    reasoningVersion: overrides.reasoningVersion ?? SEMANTIC_CONTRACT_VERSION,
  };
}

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

// ============================================================================
// 1. PRIMARY ACCEPTANCE JOURNEY (28 Dec -> 29 Dec -> Alternate Paths -> Undo)
// ============================================================================

test("Primary Acceptance Journey: 28 Dec form -> 29 Dec follow-up -> inline & Hinglish title confirm -> reopen -> partial work -> complete -> undo", () => {
  assert.equal(reasoningVersion, 3);
  const now29 = new Date("2026-12-29T05:30:00.000Z"); // 11:00 IST on 29 Dec 2026

  // Day 1 (28 Dec 2026, Journal)
  const note1 = observations("n-form-1", "2026-12-28T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "College project form to be filled within next 3 days - priority !",
      summary: "Fill out college project form within three days",
      nature: "finite_task",
      role: "intention",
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
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "no_workspace",
        followUp: "contextually_relevant_later",
      }),
    }),
  ]);

  // Day 2 (29 Dec 2026, Home capture) — resolves to SAME College project form!
  const worldDay1 = project(note1, []);
  const note2Fact = makeFact({
    name: "college form",
    kind: "form",
    quote:
      "the college form is too long I will need a proper 1 hour of timing and will need to decide project title before it",
    summary: "Needs about an hour and a chosen project title first",
    nature: "finite_task",
    role: "observation",
    objectiveHint: "finite_responsibility",
    semanticContract: makeContract({
      actionRequirement: "explicit_finite_responsibility",
      continuity: "bounded_activity",
      activityIdentity: "existing_activity_update",
      followUp: "contextually_relevant_later",
      effortEstimateMinutes: 60,
      prerequisiteLabel: "Choose a project title first",
      prerequisiteKind: "decision",
      prerequisiteStatus: "open",
    }),
  });
  const note2 = observations("n-form-2", "2026-12-29T04:00:00.000Z", [note2Fact]);
  // Verify canonical subject resolution attaches "college form" -> "College project form"
  const canonicalId = findCanonicalSubject(worldDay1.items, note2[0]);
  assert.equal(canonicalId, worldDay1.items[0].id);
  note2[0].subject = canonicalId;
  note2[0].name = worldDay1.items[0].name;

  const worldDay2 = project([...note1, ...note2], []);
  assert.equal(worldDay2.items.length, 1, "Must NOT duplicate form");
  const [formAct] = buildActivities(worldDay2, { now: now29, timezone: IST });

  const proj29 = projectActivityState(formAct, { now: now29, timezone: IST });
  assert.equal(proj29.authority.layout, "responsibility");
  assert.equal(proj29.priority, "high");
  assert.equal(proj29.dueAt, "2026-12-31T16:30:00.000Z");
  assert.equal(proj29.effortEstimateMinutes, 60);
  assert.equal(proj29.effortEstimateLabel, "About 1 hour");
  assert.ok(proj29.openPrerequisite);
  assert.equal(proj29.openPrerequisite.label, "Choose a project title first");
  assert.equal(proj29.headline, "Choose a project title first");
  assert.equal(proj29.subline, "You’ll need about an hour for the form.");
  assert.equal(proj29.primaryAction.id, "resolve_prerequisite");
  assert.equal(proj29.secondaryAction.id, "plan_time");
  assert.equal(proj29.secondaryAction.durationMinutes, 60);
  assert.equal(isRecurringPracticeActivity(formAct), false);

  // Home on 29 Dec shows ZERO earned outcomes before user confirms anything
  const plan29 = buildHomePlan({
    tasks: [],
    activities: [formAct],
    workItems: [],
    now: now29,
    timezone: IST,
  });
  assert.equal(plan29.dayOutcomes.length, 0, "Effort estimate must not invent an achievement");
  assert.equal(plan29.todaysRoutines.length, 0, "Form must never appear in routines");
  assert.equal(plan29.primaryFocus.title, "College project form");
  assert.equal(plan29.primaryFocus.isHighPriority, true);

  // Candidate saved ONLY -> decision MUST remain open and earn 0 constellation stars!
  const candidateChange = {
    id: "chg-cand-1",
    action: "prereq_decision",
    target: formAct.id,
    value: JSON.stringify({
      prereqId: proj29.openPrerequisite.id,
      status: "open",
      label: proj29.openPrerequisite.label,
      kind: "decision",
      candidates: ["Campus Connect"],
      confirmedAt: "2026-12-29T05:00:00.000Z",
    }),
  };
  const worldCand = project([...note1, ...note2], [candidateChange]);
  const [actCand] = buildActivities(worldCand, { now: now29, timezone: IST });
  const projCand = projectActivityState(actCand, { now: now29, timezone: IST });
  assert.ok(projCand.openPrerequisite, "Saving a candidate must keep decision open");
  assert.deepEqual(projCand.openPrerequisite.candidates, ["Campus Connect"]);
  assert.equal(
    projectDayOutcomes({ activities: [actCand], tasks: [], now: now29, timezone: IST }).length,
    0,
  );

  // Path A: Inline confirmation of "Campus Connect"
  const confirmChange = {
    id: "chg-conf-1",
    action: "prereq_decision",
    target: formAct.id,
    value: JSON.stringify({
      prereqId: proj29.openPrerequisite.id,
      status: "confirmed",
      label: proj29.openPrerequisite.label,
      kind: "decision",
      value: "Campus Connect",
      candidates: ["Campus Connect"],
      confirmedAt: "2026-12-29T05:10:00.000Z",
    }),
  };
  const worldInlineConfirmed = project([...note1, ...note2], [candidateChange, confirmChange]);
  const [actInline] = buildActivities(worldInlineConfirmed, { now: now29, timezone: IST });
  const projInline = projectActivityState(actInline, { now: now29, timezone: IST });
  assert.equal(projInline.openPrerequisite, null);
  assert.equal(projInline.confirmedPrerequisite.value, "Campus Connect");
  assert.equal(projInline.headline, "Title chosen · Campus Connect");
  assert.equal(projInline.subline, "Ready to fill · About 1 hour");
  // Without saved URL, Open form is NOT shown — Start focus is promoted & Add link is unobtrusive!
  assert.equal(projInline.primaryAction.id, "start_focus");
  assert.equal(projInline.hasUnobtrusiveAddLink, true);

  const outcomesInline = projectDayOutcomes({
    activities: [actInline],
    tasks: [],
    now: now29,
    timezone: IST,
  });
  assert.equal(outcomesInline.length, 1);
  assert.equal(outcomesInline[0].kind, "prerequisite_confirmed");
  assert.equal(outcomesInline[0].title, "Decided: Campus Connect");

  // Adding a validated URL switches primaryAction to open_resource ("Open form") while rejecting javascript: URL!
  assert.equal(sanitizeHttpUrl("javascript:alert(1)"), null);
  const linkChange = {
    id: "chg-link-1",
    action: "activity_links",
    target: formAct.id,
    value: JSON.stringify([
      { id: "lnk-bad", label: "Bad", url: "javascript:alert(1)" },
      { id: "lnk-good", label: "College portal", url: "https://college.example.edu/project-form" },
    ]),
  };
  const worldWithLink = project([...note1, ...note2], [candidateChange, confirmChange, linkChange]);
  const [actWithLink] = buildActivities(worldWithLink, { now: now29, timezone: IST });
  const projWithLink = projectActivityState(actWithLink, { now: now29, timezone: IST });
  assert.equal(projWithLink.savedLinks.length, 1);
  assert.equal(projWithLink.primaryAction.id, "open_resource");
  assert.equal(projWithLink.primaryAction.label, "Open form");
  assert.equal(projWithLink.secondaryAction.id, "start_focus");

  // Path B: Natural-language Hinglish confirmation ("title final kar diya, Campus Connect rakh diya")
  const note3HinglishConfirm = observations("n-form-3", "2026-12-29T05:15:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "title final kar diya, Campus Connect rakh diya",
      summary: "Project title finalized as Campus Connect",
      nature: "finite_task",
      role: "decision",
      progress: true,
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        valence: "positive",
        prerequisiteLabel: "Choose a project title first",
        prerequisiteKind: "decision",
        prerequisiteStatus: "confirmed",
        prerequisiteChoice: "Campus Connect",
      }),
    }),
  ]);
  note3HinglishConfirm[0].subject = canonicalId;
  const worldNLConfirm = project([...note1, ...note2, ...note3HinglishConfirm], []);
  const [actNL] = buildActivities(worldNLConfirm, { now: now29, timezone: IST });
  const projNL = projectActivityState(actNL, { now: now29, timezone: IST });
  assert.equal(projNL.openPrerequisite, null);
  assert.equal(projNL.confirmedPrerequisite.value, "Campus Connect");
  const outcomesNL = projectDayOutcomes({ activities: [actNL], tasks: [], now: now29, timezone: IST });
  assert.equal(outcomesNL.length, 1, "Same prerequisite resolves ONCE");

  // Reopen via Hinglish ("actually title abhi final nahi hai") -> reopens prerequisite & reconciles progress!
  const note4Reopen = observations("n-form-4", "2026-12-29T05:20:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "actually title abhi final nahi hai",
      summary: "Reopened project title decision",
      nature: "finite_task",
      role: "observation",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        prerequisiteLabel: "Choose a project title first",
        prerequisiteKind: "decision",
        prerequisiteStatus: "reopened",
      }),
    }),
  ]);
  note4Reopen[0].subject = canonicalId;
  const worldReopened = project([...note1, ...note2, ...note3HinglishConfirm, ...note4Reopen], []);
  const [actReopened] = buildActivities(worldReopened, { now: now29, timezone: IST });
  const projReopened = projectActivityState(actReopened, { now: now29, timezone: IST });
  assert.ok(projReopened.openPrerequisite, "Prerequisite must reopen cleanly");
  assert.equal(
    projectDayOutcomes({ activities: [actReopened], tasks: [], now: now29, timezone: IST }).length,
    0,
    "Reopening prerequisite reconciles earned progress back to 0",
  );

  // Partial work ("20 min kiya, abhi aadha baaki hai") -> resumes cleanly, NO percentage, estimate stays 60 min!
  const note5Partial = observations("n-form-5", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "20 min kiya, abhi aadha baaki hai",
      summary: "Worked 20 min on the college form, half remaining",
      nature: "finite_task",
      role: "observation",
      objectiveHint: "finite_responsibility",
      semantics: normalizeSemanticDetails({
        kind: "partial_session",
        performed: true,
        durationMinutes: 20,
        certainty: "explicit",
      }),
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        partialWorkDetail: "20 min kiya, abhi aadha baaki hai",
      }),
    }),
  ]);
  note5Partial[0].subject = canonicalId;
  const worldPartial = project([...note1, ...note2, ...note3HinglishConfirm, ...note5Partial], []);
  const [actPartial] = buildActivities(worldPartial, { now: now29, timezone: IST });
  const projPartial = projectActivityState(actPartial, { now: now29, timezone: IST });
  assert.equal(projPartial.effortEstimateMinutes, 60, "Original 60 min estimate is NOT subtracted");
  assert.equal(projPartial.latestPartialWork.durationMinutes, 20);
  assert.equal(projPartial.primaryAction.label, "Resume");
  assert.ok(!/%/.test(projPartial.headline), "No percentage fabricated from elapsed time");

  // Completion ("Form bhar diya") -> concludes form ONCE & adds 2nd constellation star!
  const note6Done = observations("n-form-6", "2026-12-29T06:45:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "Form bhar diya",
      summary: "Filled out the college project form",
      nature: "finite_task",
      role: "resolution",
      progress: true,
      outcome: true,
      objectiveHint: "finite_responsibility",
      semantics: normalizeSemanticDetails({
        kind: "action_performed",
        performed: true,
        certainty: "explicit",
      }),
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        valence: "positive",
        followUp: "none",
      }),
    }),
  ]);
  note6Done[0].subject = canonicalId;
  assert.equal(note6Done[0].semantics.performed, true, "normalizeSemanticDetails MUST preserve performed=true on action_performed!");

  const worldDone = project(
    [...note1, ...note2, ...note3HinglishConfirm, ...note5Partial, ...note6Done],
    [],
  );
  const [actDone] = buildActivities(worldDone, { now: now29, timezone: IST });
  const projDone = projectActivityState(actDone, { now: now29, timezone: IST });
  assert.equal(projDone.isCompleted, true);
  const outcomesDone = projectDayOutcomes({ activities: [actDone], tasks: [], now: now29, timezone: IST });
  assert.equal(outcomesDone.length, 2, "Constellation has 2 distinct outcomes: title decision + form completion");
  assert.deepEqual(
    outcomesDone.map((o) => o.kind),
    ["prerequisite_confirmed", "goal_completed"],
  );

  // Direct completion WITHOUT prior title confirmation MUST NOT fabricate a title outcome!
  const worldDirectComplete = project([...note1, ...note2, ...note6Done], []);
  const [actDirect] = buildActivities(worldDirectComplete, { now: now29, timezone: IST });
  const outcomesDirect = projectDayOutcomes({
    activities: [actDirect],
    tasks: [],
    now: now29,
    timezone: IST,
  });
  assert.equal(outcomesDirect.length, 1, "Direct completion earns only 1 outcome (form), never a fabricated title decision");
  assert.equal(outcomesDirect[0].kind, "goal_completed");
});

// ============================================================================
// 2. SECTION 11 REGRESSION GUARANTEES (NO HARDCODED KEYWORD TRAPS!)
// ============================================================================

test("Section 11 guarantees: illness, doctor mention, clinical research, negated practice, 5-day medication, negative outcome, family memory", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");

  // A. Illness with fever, dizziness, saw doctor -> strictly memory_only!
  const illnessObs = observations("n-ill", "2026-12-29T05:00:00.000Z", [
    makeFact({
      name: "Illness",
      kind: "health",
      quote: "Having fever and dizziness since morning, saw doctor and resting today.",
      summary: "Fever and dizziness, visited doctor",
      nature: "observation",
      userRelation: "experiencing",
      objectiveHint: "health_routine", // Even if an AI mistakenly emits health_routine!
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "temporary_circumstance",
        activityIdentity: "no_workspace",
        valence: "negative",
        followUp: "none",
      }),
    }),
  ]);
  const [illAct] = buildActivities(project(illnessObs, []), { now, timezone: IST });
  const illAuth = resolveActivityAuthority(illAct);
  assert.equal(illAuth.layout, "memory_only");
  assert.equal(illAuth.isMemoryOnly, true);
  assert.equal(illAuth.homeEligible, false);
  assert.equal(illAuth.workspaceEligible, false);
  assert.equal(isRecurringPracticeActivity(illAct), false);
  assert.ok(!illAuth.capabilities.includes("practice_calendar"));
  assert.ok(illAuth.diagnostics.some((d) => d.code === "TEMPORARY_CIRCUMSTANCE_NO_PRACTICE"));

  // B. Temporary 5-day prescribed medication -> NOT practice!
  const medObs = observations("n-med", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "Antibiotics course",
      kind: "medication",
      quote: "Doctor prescribed antibiotics twice a day for 5 days.",
      summary: "Taking prescribed antibiotics for 5 days",
      nature: "temporary_responsibility",
      objectiveHint: "health_routine",
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "temporary_circumstance",
        activityIdentity: "no_workspace",
        boundedDurationDays: 5,
      }),
    }),
  ]);
  const [medAct] = buildActivities(project(medObs, []), { now, timezone: IST });
  const medAuth = resolveActivityAuthority(medAct);
  assert.equal(medAuth.layout, "memory_only");
  assert.equal(isRecurringPracticeActivity(medAct), false);

  // C. Clinical trial research -> project/work, NEVER medical exercise!
  const clinicalObs = observations("n-clin", "2026-12-29T06:30:00.000Z", [
    makeFact({
      name: "NEST 3.0",
      kind: "competition",
      quote: "Working on clinical trial problem statement and doctor review pipeline.",
      summary: "Researching clinical trial problem statement for NEST 3.0",
      paths: [["Competitions"]],
      nature: "project",
      objectiveHint: "software_project",
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "ongoing_initiative",
        activityIdentity: "new_activity",
      }),
    }),
  ]);
  const [clinAct] = buildActivities(project(clinicalObs, []), { now, timezone: IST });
  const clinRes = resolveWorkspaceCapabilities(clinAct);
  assert.equal(clinRes.primaryLayout, "project");
  assert.equal(isRecurringPracticeActivity(clinAct), false);

  // D. Negated/revoked practice -> supersedes stale recurrence, disappears from routines!
  const yogaStart = observations("n-y1", "2026-12-20T06:00:00.000Z", [
    makeFact({
      name: "Morning running",
      kind: "habit",
      quote: "Want to run every morning.",
      summary: "Decided to run every morning",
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
      semanticContract: makeContract({
        continuity: "intentional_recurring_practice",
        activityIdentity: "new_activity",
      }),
    }),
  ]);
  const yogaStop = observations("n-y2", "2026-12-29T07:00:00.000Z", [
    makeFact({
      name: "Morning running",
      kind: "habit",
      quote: "Decided not to run anymore, stopping this habit.",
      summary: "Decided to stop morning running",
      nature: "decision",
      semanticContract: makeContract({
        continuity: "memory_only",
        activityIdentity: "existing_activity_update",
        negated: true,
        revoked: true,
      }),
    }),
  ]);
  yogaStop[0].subject = yogaStart[0].subject;
  const [stoppedAct] = buildActivities(project([...yogaStart, ...yogaStop], []), { now, timezone: IST });
  assert.equal(resolveActivityAuthority(stoppedAct).layout, "memory_only");
  assert.equal(stoppedAct.recurrencePreference, null);
  assert.equal(isRecurringPracticeActivity(stoppedAct), false);

  // E. Negative outcome (rejection) -> NEVER celebrated in dayOutcomes!
  const rejObs = observations("n-rej", "2026-12-29T08:00:00.000Z", [
    makeFact({
      name: "Theater audition",
      kind: "event",
      quote: "Got rejected from the audition today.",
      summary: "Rejected from theater audition",
      nature: "event",
      role: "outcome",
      outcome: true,
      semanticContract: makeContract({
        continuity: "memory_only",
        valence: "negative",
      }),
    }),
  ]);
  const [rejAct] = buildActivities(project(rejObs, []), { now, timezone: IST });
  const rejOutcomes = projectDayOutcomes({ activities: [rejAct], tasks: [], now, timezone: IST });
  assert.equal(rejOutcomes.length, 0, "Rejection must NEVER appear as positive progress or constellation star");

  // F. Genuine recurring calligraphy practice (unseen domain!) -> practice layout works!
  const calObs = observations("n-cal", "2026-12-29T08:30:00.000Z", [
    makeFact({
      name: "Calligraphy",
      kind: "hobby",
      quote: "I want to practise calligraphy three times a week.",
      summary: "Started practising calligraphy three times a week",
      nature: "ongoing_activity",
      objectiveHint: "recurring_practice",
      semantics: {
        kind: "commitment",
        performed: false,
        durationMinutes: null,
        quantity: null,
        unit: "",
        recurrence: { frequency: "3_per_week", interval: 3, flexible: true, flexibilityNote: "" },
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "",
        historical: false,
        certainty: "explicit",
      },
      semanticContract: makeContract({
        continuity: "intentional_recurring_practice",
        activityIdentity: "new_activity",
      }),
    }),
  ]);
  const [calAct] = buildActivities(project(calObs, []), { now, timezone: IST });
  assert.equal(resolveActivityAuthority(calAct).layout, "practice");
  assert.equal(isRecurringPracticeActivity(calAct), true);

  // G. Ordinary family memory -> memory_only, never enters Home routines or active work!
  const famObs = observations("n-fam", "2026-12-29T09:00:00.000Z", [
    makeFact({
      name: "Dinner with cousins",
      kind: "event",
      quote: "Had a lovely dinner with my cousins and laughed about childhood stories.",
      summary: "Dinner with cousins",
      nature: "event",
      userRelation: "experiencing",
      semanticContract: makeContract({
        continuity: "memory_only",
        activityIdentity: "no_workspace",
        valence: "positive",
      }),
    }),
  ]);
  const [famAct] = buildActivities(project(famObs, []), { now, timezone: IST });
  const famPlan = buildHomePlan({
    tasks: [],
    activities: [illAct, medAct, stoppedAct, rejAct, famAct, calAct],
    workItems: [],
    now,
    timezone: IST,
  });
  assert.deepEqual(
    famPlan.todaysRoutines.map((r) => r.title),
    ["Calligraphy"],
    "Only genuine grounded recurring practice enters Today's routines",
  );
  assert.equal(famPlan.dayOutcomes.length, 0);
});

// ============================================================================
// 3. UNSEEN STRUCTURAL HOLDOUT: Renewing a permit after obtaining a photo
// ============================================================================

test("Unseen structural holdout: renewing a permit after obtaining a passport photo works with zero hardcoding", () => {
  const now = new Date("2026-12-29T09:00:00.000Z");

  const n1 = observations("n-p1", "2026-12-28T09:00:00.000Z", [
    makeFact({
      name: "Work permit renewal",
      kind: "permit",
      quote: "Need to renew my work permit before Jan 10, high priority.",
      summary: "Renew work permit before Jan 10",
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
        scheduledFor: "2027-01-10T12:00:00.000Z",
        historical: false,
        certainty: "explicit",
      },
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        followUp: "contextually_relevant_later",
      }),
    }),
  ]);
  const w1 = project(n1, []);

  const n2 = observations("n-p2", "2026-12-29T07:00:00.000Z", [
    makeFact({
      name: "the permit",
      kind: "permit",
      quote: "Before renewing the permit I need to get a passport photo first, renewal takes 45 min.",
      summary: "Needs passport photo before 45-min renewal",
      nature: "finite_task",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        effortEstimateMinutes: 45,
        prerequisiteLabel: "Obtain a passport photo",
        prerequisiteKind: "artifact",
        prerequisiteStatus: "open",
      }),
    }),
  ]);
  const targetId = findCanonicalSubject(w1.items, n2[0]);
  assert.equal(targetId, w1.items[0].id, "Follow-up 'the permit' resolves to 'Work permit renewal'");
  n2[0].subject = targetId;
  n2[0].name = w1.items[0].name;

  const [act] = buildActivities(project([...n1, ...n2], []), { now, timezone: IST });
  const proj = projectActivityState(act, { now, timezone: IST });
  assert.equal(proj.authority.layout, "responsibility");
  assert.equal(proj.effortEstimateMinutes, 45);
  assert.equal(proj.openPrerequisite.label, "Obtain a passport photo");
  assert.equal(proj.openPrerequisite.kind, "artifact");
  assert.equal(proj.primaryAction.id, "resolve_prerequisite");
  assert.equal(proj.secondaryAction.durationMinutes, 45);
});

// ============================================================================
// 4. AMBIGUITY & NEGATIVE-TRIGGER PROBES
// ============================================================================

test("Ambiguity guard: two plausible open forms refuse to silently merge 'the form'", () => {
  const f1 = observations("n-a1", "2026-12-28T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "Need to fill the college project form.",
      nature: "finite_task",
    }),
  ]);
  const f2 = observations("n-a2", "2026-12-28T07:00:00.000Z", [
    makeFact({
      name: "Scholarship application form",
      kind: "form",
      quote: "Need to fill the scholarship application form.",
      nature: "finite_task",
    }),
  ]);
  const world = project([...f1, ...f2], []);
  const ambiguousFollowUp = observations("n-a3", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "the form",
      kind: "form",
      quote: "the form will take an hour",
      nature: "finite_task",
    }),
  ])[0];

  const resolved = findCanonicalSubject(world.items, ambiguousFollowUp);
  assert.equal(resolved, null, "Must preserve ambiguity when two open forms match equally");
});

test("Other person's obligation stays strictly memory_only and never enters user Home", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");
  const sisterObs = observations("n-sis", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "Visa form",
      kind: "form",
      owner: "sister",
      userRelation: "other_person",
      quote: "My sister needs to fill her visa form within 3 days - high priority for her.",
      nature: "finite_task",
      priority: "high",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
      }),
    }),
  ]);
  const [act] = buildActivities(project(sisterObs, []), { now, timezone: IST });
  const auth = resolveActivityAuthority(act);
  assert.equal(auth.layout, "memory_only");
  assert.equal(auth.homeEligible, false);
  assert.ok(auth.diagnostics.some((d) => d.code === "NON_SELF_OWNER"));
});

// ============================================================================
// 5. EXISTING PRE-UPGRADE ACCOUNT RECONCILIATION (Section 8)
// ============================================================================

test("Existing-account reconciliation downgrades legacy Illness with erroneous practice taps to memory_only without deleting history", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");
  const legacyIllness = observations("n-leg-ill", "2026-12-26T08:00:00.000Z", [
    makeFact({
      name: "Illness",
      kind: "health",
      quote: "Had fever and dizziness, visited doctor.",
      summary: "Fever and dizziness, visited doctor",
      nature: "observation",
      userRelation: "experiencing",
      objectiveHint: "health_routine",
      reasoningVersion: 2,
      semanticContract: null,
    }),
  ]);
  // Simulate an accidental old practice quick-action tap logged as a universe_facts observation when Illness had a practice UI
  const erroneousTapObs = {
    ...legacyIllness[0],
    id: "obs-err-tap",
    note: "n-err-tap",
    at: "2026-12-26T10:00:00.000Z",
    occurredAt: "2026-12-26T10:00:00.000Z",
    quickActionId: "practice_session",
    quickActionLabel: "Practised",
    summary: "Practised",
    quote: "Practised",
  };
  const world = project([...legacyIllness, erroneousTapObs], []);
  const plan = planLegacyReinterpretation(world, { now });

  const item = plan.entries.find((x) => x.name === "Illness");
  assert.ok(item, "Illness must appear in reconciliation preview");
  assert.equal(item.afterDeterministic.proposedLayout, "memory_only");
  assert.ok(item.afterDeterministic.capabilitiesRemoved.includes("practice_calendar"));
  assert.equal(item.afterDeterministic.historicalEventsForReview, 1, "Erroneous practice tap is flagged for review without deleting it");
  // Source journal note remains completely intact
  const [act] = buildActivities(world, { now, timezone: IST });
  assert.ok(act.history.some((h) => h.source.quote.includes("fever and dizziness")));
  assert.equal(resolveActivityAuthority(act).layout, "memory_only");
});

// ============================================================================
// 6. LOCAL MIDNIGHT BOUNDARY & PER-SUBTASK TIMESTAMPS
// ============================================================================

test("Local midnight boundary (Asia/Kolkata) & per-subtask completed_at timestamps prevent yesterday's work from polluting today", () => {
  // 2026-12-28 18:25 UTC = 2026-12-28 23:55 IST
  // 2026-12-28 18:35 UTC = 2026-12-29 00:05 IST
  assert.equal(localDateKeyForTz("2026-12-28T18:25:00.000Z", IST), "2026-12-28");
  assert.equal(localDateKeyForTz("2026-12-28T18:35:00.000Z", IST), "2026-12-29");

  const ledgerItem = {
    id: "t-setup",
    category: "Task",
    content: "Complete merchant verification",
    created_at: "2026-12-28T06:00:00.000Z",
    tags: ["merchant"],
    calendar_action: {
      is_actionable: false,
      task_intent: true,
      task: {
        version: 1,
        kind: "task",
        title: "Merchant onboarding",
        due_at: null,
        completed: false,
        completed_at: null,
        updated_at: "2026-12-28T18:25:00.000Z",
        subtasks: [
          {
            id: "st-1",
            title: "Upload tax ID",
            completed: true,
            completed_at: "2026-12-28T18:25:00.000Z", // 23:55 IST Dec 28 (yesterday!)
          },
          {
            id: "st-2",
            title: "Verify bank account",
            completed: false,
            completed_at: null,
          },
        ],
      },
    },
  };

  // Complete st-2 at 00:05 IST on Dec 29
  const now29 = new Date("2026-12-28T18:35:00.000Z");
  const nextCalendar = taskUpdate(
    ledgerItem,
    {
      subtasks: [
        { id: "st-1", title: "Upload tax ID", completed: true },
        { id: "st-2", title: "Verify bank account", completed: true },
      ],
    },
    IST,
    now29,
  );
  const updated = toTask({ ...ledgerItem, calendar_action: nextCalendar }, IST);
  // st-1 keeps its Dec 28 timestamp; st-2 gets Dec 29 timestamp!
  assert.equal(updated.subtasks[0].completed_at, "2026-12-28T18:25:00.000Z");
  assert.equal(updated.subtasks[1].completed_at, "2026-12-28T18:35:00.000Z");

  // Today's (Dec 29 IST) Day Outcomes must contain ONLY st-2, NOT st-1!
  const todayOutcomes = projectDayOutcomes({
    activities: [],
    tasks: [updated],
    now: now29,
    timezone: IST,
  });
  assert.equal(todayOutcomes.length, 1);
  assert.equal(todayOutcomes[0].title, "Verify bank account");
});

// ============================================================================
// 7. IDEMPOTENT / DELAYED OUT-OF-ORDER EXTRACTION & TWO-ACCOUNT ISOLATION
// ============================================================================

test("Delayed older extraction never overwrites newer title decision; duplicate confirms never double-credit", () => {
  const now29 = new Date("2026-12-29T08:00:00.000Z");
  const n1 = observations("n-d1", "2026-12-28T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "College project form due in 3 days",
      nature: "finite_task",
      priority: "high",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
      }),
    }),
  ]);
  // Newer decision saved at 07:00 UTC
  const newerConfirm = {
    id: "chg-new",
    action: "prereq_decision",
    target: n1[0].subject,
    value: JSON.stringify({
      prereqId: "prereq:project-title-first",
      status: "confirmed",
      label: "Choose a project title first",
      kind: "decision",
      value: "Campus Connect",
      confirmedAt: "2026-12-29T07:00:00.000Z",
    }),
  };
  // Retried duplicate confirmation
  const duplicateConfirm = {
    id: "chg-dup",
    action: "prereq_decision",
    target: n1[0].subject,
    value: JSON.stringify({
      prereqId: "prereq:project-title-first",
      status: "confirmed",
      label: "Choose a project title first",
      kind: "decision",
      value: "Campus Connect",
      confirmedAt: "2026-12-29T07:00:01.000Z",
    }),
  };
  // Delayed older note from 05:00 UTC arrives AFTER the 07:00 UTC confirmation!
  const delayedOlderNote = observations("n-d2", "2026-12-29T05:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "need 1 hour and need to decide project title before it",
      nature: "finite_task",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        activityIdentity: "existing_activity_update",
        effortEstimateMinutes: 60,
        prerequisiteLabel: "Choose a project title first",
        prerequisiteKind: "decision",
        prerequisiteStatus: "open",
      }),
    }),
  ]);
  delayedOlderNote[0].subject = n1[0].subject;

  const world = project([...n1, ...delayedOlderNote], [newerConfirm, duplicateConfirm]);
  const [act] = buildActivities(world, { now: now29, timezone: IST });
  const proj = projectActivityState(act, { now: now29, timezone: IST });
  assert.equal(proj.openPrerequisite, null, "Delayed older note (05:00) must NOT overwrite newer confirmation (07:00)");
  assert.equal(proj.confirmedPrerequisite.value, "Campus Connect");
  assert.equal(proj.effortEstimateMinutes, 60, "Effort estimate from delayed note IS still preserved");

  const outcomes = projectDayOutcomes({ activities: [act], tasks: [], now: now29, timezone: IST });
  assert.equal(outcomes.length, 1, "Duplicate confirmation emits exactly 1 stable outcome ID");
});

test("Two-account isolation: Account A's projects, decisions, and outcomes are completely isolated from Account B", () => {
  const now = new Date("2026-12-29T09:00:00.000Z");
  const acctAObs = observations("n-acctA", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "College project form",
      kind: "form",
      quote: "College project form due in 3 days",
      nature: "finite_task",
      priority: "high",
      objectiveHint: "finite_responsibility",
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
      }),
    }),
  ]);
  const acctBObs = observations("n-acctB", "2026-12-29T06:00:00.000Z", [
    makeFact({
      name: "Calligraphy",
      kind: "hobby",
      quote: "Practise calligraphy daily",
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
      semanticContract: makeContract({
        continuity: "intentional_recurring_practice",
        activityIdentity: "new_activity",
      }),
    }),
  ]);

  const actsA = buildActivities(project(acctAObs, []), { now, timezone: IST });
  const actsB = buildActivities(project(acctBObs, []), { now, timezone: IST });
  const planA = buildHomePlan({ tasks: [], activities: actsA, workItems: [], now, timezone: IST });
  const planB = buildHomePlan({ tasks: [], activities: actsB, workItems: [], now, timezone: IST });

  assert.equal(planA.primaryFocus.title, "College project form");
  assert.equal(planA.todaysRoutines.length, 0);
  assert.equal(planB.primaryFocus, null);
  assert.deepEqual(planB.todaysRoutines.map((r) => r.title), ["Calligraphy"]);
});
