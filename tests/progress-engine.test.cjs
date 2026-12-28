const test = require("node:test");
const assert = require("node:assert/strict");
const { project, key } = require("../.test-build/universe");
const {
  buildActionAcknowledgement,
  buildQuickActionFact,
  inferQuickActionFromLabel,
} = require("../.test-build/quick-actions");
const {
  buildActivities,
  buildActivityProgressProfile,
  getActivityDetail,
  getAttentionItems,
  getPersonalMilestones,
} = require("../.test-build/activity-memory");

const NOW = new Date("2026-12-26T16:00:00.000Z");

function makeObs(id, subject, noteId, at, fields) {
  return {
    id,
    note: noteId,
    subject,
    at,
    occurredAt: at,
    kind: fields.kind || "project",
    name: fields.name || "GestureOS",
    owner: "self",
    paths: fields.paths || [["Projects", fields.name || "GestureOS"]],
    tags: fields.tags || [],
    options: [],
    related: [],
    resources: [],
    openQuestion: "",
    links: [],
    nature: fields.nature || "project",
    userRelation: fields.user_relation || "building",
    role: fields.role || "mention",
    intent: fields.intent || "",
    status: fields.status || "",
    summary: fields.summary || "",
    quote: fields.quote || fields.summary || "",
    attention: fields.attention ?? true,
    attentionCount: fields.attention_count ?? null,
    progress: fields.progress ?? false,
    progressSummary: fields.progress_summary || "",
    outcome: fields.outcome ?? false,
    outcomeSummary: fields.outcome_summary || "",
    reasoning: fields.reasoning || "",
    semantics: fields.semantics || null,
    futureIntention: fields.future_intention || "",
    quickActionId: fields.quick_action_id,
    quickActionLabel: fields.quick_action_label,
    resolvesVerificationOnly: fields.resolves_verification_only,
  };
}

test("Part 9: Distinguishes all 9 event categories cleanly without confusing background/effort/exploratory intentions for achievements or commitments", () => {
  const btechId = key("education", "B.Tech", "self");
  const gestureId = key("project", "GestureOS", "self");
  const careerId = key("career", "Career", "self");

  const world = project(
    [
      // 1. Background information
      makeObs("o1", btechId, "n1", "2026-12-20T09:00:00Z", {
        name: "B.Tech",
        kind: "education",
        nature: "ongoing_activity",
        paths: [["Education", "B.Tech"]],
        role: "mention",
        quote: "I am in my final year of B.Tech.",
        summary: "Final year of B.Tech",
      }),
      // 2. Existing activity
      makeObs("o2", gestureId, "n2", "2026-12-20T10:00:00Z", {
        name: "GestureOS",
        role: "mention",
        quote: "I am developing GestureOS, an intelligent Linux desktop.",
        summary: "Developing GestureOS",
      }),
      // 3. Attention
      makeObs("o3", gestureId, "n3", "2026-12-21T10:00:00Z", {
        name: "GestureOS",
        role: "mention",
        quote: "I checked GestureOS today.",
        summary: "Checked GestureOS",
      }),
      // 4. Effort without progress (must NOT falsely mark progress; keeps unresolved issue)
      makeObs("o4", gestureId, "n4", "2026-12-22T18:00:00Z", {
        name: "GestureOS",
        role: "issue",
        status: "unresolved",
        progress: false,
        quote: "I spent three hours trying to resolve recognition issues but couldn't fix them.",
        summary: "Spent three hours debugging recognition issues without a fix",
      }),
      // 5. Progress
      makeObs("o5", gestureId, "n5", "2026-12-24T12:00:00Z", {
        name: "GestureOS",
        role: "progress",
        progress: true,
        progress_summary: "Firefox now opens correctly through voice commands",
        quote: "Firefox now opens correctly through voice commands.",
      }),
      // 6. Milestone
      makeObs("o6", gestureId, "n6", "2026-12-25T15:00:00Z", {
        name: "GestureOS",
        role: "milestone",
        progress: true,
        progress_summary: "Completed the first working offline voice control prototype",
        quote: "I completed the first working offline voice control prototype.",
      }),
      // 7. Outcome
      makeObs("o7", careerId, "n7", "2026-12-26T10:00:00Z", {
        name: "Career",
        kind: "career",
        paths: [["Career"]],
        role: "outcome",
        outcome: true,
        outcome_summary: "Received an interview call",
        quote: "I received an interview call.",
      }),
      // 8. Decision
      makeObs("o8", gestureId, "n8", "2026-12-26T11:00:00Z", {
        name: "GestureOS",
        role: "decision",
        summary: "Replaced the current speech recognition model",
        reasoning: "Lower latency on Hinglish phrases",
        quote: "I decided to replace the current speech recognition model.",
      }),
      // 9. Exploratory future intention (must NOT nag in Needs Your Attention)
      makeObs("o9", gestureId, "n9", "2026-12-20T12:00:00Z", {
        name: "GestureOS",
        role: "intention",
        future_intention: "I might explore another speech model",
        quote: "I might explore another speech model.",
      }),
    ],
    [],
  );

  const activities = buildActivities(world, { now: NOW });
  const btech = activities.find((a) => a.name === "B.Tech");
  const gesture = activities.find((a) => a.name === "GestureOS");
  const career = activities.find((a) => a.name === "Career");

  assert.ok(btech && gesture && career);
  assert.equal(btech.history[0].eventCategory, "background_info");

  const byId = Object.fromEntries(gesture.history.map((h) => [h.observationId, h]));
  assert.equal(byId.o2.eventCategory, "existing_activity");
  assert.equal(byId.o3.eventCategory, "attention");
  assert.equal(byId.o4.eventCategory, "effort");
  assert.equal(byId.o4.progress, false);
  assert.equal(byId.o5.eventCategory, "progress");
  assert.equal(byId.o6.eventCategory, "milestone");
  assert.equal(byId.o8.eventCategory, "decision");
  assert.equal(byId.o9.eventCategory, "future_intention");
  assert.equal(byId.o9.isExploratoryIntention, true);

  assert.equal(career.history[0].eventCategory, "outcome");
  assert.equal(gesture.signals.effortSessions, 1);

  // Background info & existing activity introductions must NOT appear as personal milestones
  const milestones = getPersonalMilestones(world);
  assert.equal(milestones.some((m) => m.activityName === "B.Tech"), false);
  assert.equal(milestones.some((m) => /developing GestureOS/i.test(m.summary)), false);
  assert.equal(milestones.some((m) => /offline voice control prototype/i.test(m.summary)), true);
  assert.equal(milestones.some((m) => /interview call/i.test(m.summary)), true);

  // Tentative exploratory intention ("might explore") must NOT nag in Needs Your Attention
  const attention = getAttentionItems(world, { now: NOW });
  assert.equal(
    attention.some((a) => a.kind === "return_intention" && /might explore/i.test(a.summary)),
    false,
  );
});

test("practice profile counts only performed practice sessions and uses local distinct days", () => {
  const subject = key("activity", "Stretching", "self");
  const base = { name: "Stretching", kind: "activity", nature: "ongoing_activity", owner: "self" };
  const world = project([
    makeObs("decision", subject, "n1", "2026-12-26T10:00:00Z", {
      ...base,
      role: "decision",
      summary: "Decided to build the habit",
      quote: "I decided to make this a habit.",
      semantics: {
        kind: "commitment", performed: false, durationMinutes: null, quantity: null, unit: "",
        recurrence: { frequency: "daily", interval: null, flexible: true, flexibilityNote: "Missing days are okay." },
        schedulingRequested: false, reminderRequested: false, scheduledFor: "", historical: false, certainty: "explicit",
      },
    }),
    makeObs("skip", subject, "n2", "2026-12-26T11:00:00Z", {
      ...base,
      role: "experience",
      summary: "Skipped today",
      quote: "I could not do it today.",
      semantics: {
        kind: "skipped", performed: false, durationMinutes: null, quantity: null, unit: "",
        recurrence: null, schedulingRequested: false, reminderRequested: false, scheduledFor: "",
        historical: false, certainty: "explicit",
      },
    }),
    makeObs("session-1", subject, "n3", "2026-12-25T18:30:00Z", {
      ...base,
      role: "experience",
      summary: "Practiced for 15 minutes",
      quote: "I practiced for 15 minutes.",
      semantics: {
        kind: "practice_session", performed: true, durationMinutes: 15, quantity: 1, unit: "sessions",
        recurrence: null, schedulingRequested: false, reminderRequested: false, scheduledFor: "",
        historical: false, certainty: "explicit",
      },
    }),
    makeObs("session-2", subject, "n4", "2026-12-26T17:00:00Z", {
      ...base,
      role: "experience",
      summary: "Practiced again",
      quote: "I practiced again.",
      semantics: {
        kind: "practice_session", performed: true, durationMinutes: null, quantity: 1, unit: "sessions",
        recurrence: null, schedulingRequested: false, reminderRequested: false, scheduledFor: "",
        historical: false, certainty: "explicit",
      },
    }),
    makeObs("reminder", subject, "n5", "2026-12-26T12:00:00Z", {
      ...base,
      role: "intention",
      summary: "Reminder request",
      quote: "Remind me tomorrow.",
      semantics: {
        kind: "reminder_request", performed: false, durationMinutes: null, quantity: null, unit: "",
        recurrence: null, schedulingRequested: true, reminderRequested: true, scheduledFor: "tomorrow",
        historical: false, certainty: "explicit",
      },
    }),
  ], []);
  const activity = buildActivities(world, { now: new Date("2026-12-27T00:00:00Z") }).find((item) => item.name === "Stretching");
  const profile = buildActivityProgressProfile(activity, new Date("2026-12-27T00:00:00Z"), "Asia/Kolkata");
  assert.equal(profile.practiceSessions, 2);
  assert.deepEqual(profile.practiceDays, ["2026-12-26"]);
  assert.equal(profile.totals.decisions, 1);
  assert.equal(profile.totals.milestones, 0);
});

test("Part 10: Adaptive Visual Progress builds Capability Journey for software, Funnel breakdown for Career, and Practice Days for Learning with zero fake percentages", () => {
  // 1) Software project: GestureOS
  const gId = key("project", "GestureOS", "self");
  const gWorld = project(
    [
      makeObs("g1", gId, "gn1", "2026-12-18T10:00:00Z", {
        name: "GestureOS",
        role: "milestone",
        progress: true,
        progress_summary: "Debian installed",
      }),
      makeObs("g2", gId, "gn2", "2026-12-22T11:00:00Z", {
        name: "GestureOS",
        role: "progress",
        progress: true,
        progress_summary: "Firefox command successful",
      }),
      makeObs("g3", gId, "gn3", "2026-12-25T14:00:00Z", {
        name: "GestureOS",
        role: "issue",
        status: "unresolved",
        summary: "Multiple-command execution under investigation",
      }),
      makeObs("g4", gId, "gn4", "2026-12-26T10:00:00Z", {
        name: "GestureOS",
        role: "decision",
        summary: "Switched to faster offline speech model",
      }),
    ],
    [],
  );
  const gDetail = getActivityDetail(gWorld, gId, { now: NOW });
  assert.ok(gDetail?.progressProfile);
  assert.equal(gDetail.progressProfile.visualStyle, "capability_journey");
  assert.equal(gDetail.progressProfile.journeyNodes.some((n) => n.state === "confirmed" && /Debian installed/.test(n.label)), true);
  assert.equal(gDetail.progressProfile.journeyNodes.some((n) => n.state === "investigating" && /Multiple-command/.test(n.label)), true);
  assert.equal(gDetail.progressProfile.journeyNodes.some((n) => n.state === "decision"), true);
  assert.equal("percentComplete" in gDetail.progressProfile, false);
  assert.equal("streak" in gDetail.progressProfile, false);

  // 2) Career funnel: daily / weekly / monthly action breakdown
  const cId = key("career", "Career", "self");
  const applied = inferQuickActionFromLabel("Applied");
  const interview = inferQuickActionFromLabel("Interview");
  const cWorld = project(
    [
      {
        ...buildQuickActionFact({
          activityName: "Career",
          activityKind: "career",
          activityPaths: [["Career"]],
          action: applied,
        }),
        id: "c1",
        note: "cn1",
        subject: cId,
        at: "2026-12-10T10:00:00Z",
        occurred_at: "2026-12-10T10:00:00Z",
      },
      {
        ...buildQuickActionFact({
          activityName: "Career",
          activityKind: "career",
          activityPaths: [["Career"]],
          action: applied,
        }),
        id: "c2",
        note: "cn2",
        subject: cId,
        at: "2026-12-26T09:00:00Z",
        occurred_at: "2026-12-26T09:00:00Z",
      },
      {
        ...buildQuickActionFact({
          activityName: "Career",
          activityKind: "career",
          activityPaths: [["Career"]],
          action: applied,
        }),
        id: "c3",
        note: "cn3",
        subject: cId,
        at: "2026-12-26T11:00:00Z",
        occurred_at: "2026-12-26T11:00:00Z",
      },
      {
        ...buildQuickActionFact({
          activityName: "Career",
          activityKind: "career",
          activityPaths: [["Career"]],
          action: interview,
        }),
        id: "c4",
        note: "cn4",
        subject: cId,
        at: "2026-12-26T13:00:00Z",
        occurred_at: "2026-12-26T13:00:00Z",
      },
    ],
    [],
  );
  const careerAct = buildActivities(cWorld, { now: NOW })[0];
  const cProfile = buildActivityProgressProfile(careerAct, NOW);
  assert.equal(cProfile.visualStyle, "funnel_activity");
  const appliedRow = cProfile.actionBreakdown.find((r) => r.label === "Applied");
  assert.ok(appliedRow);
  assert.equal(appliedRow.today, 2);
  assert.equal(appliedRow.week, 2);
  assert.equal(appliedRow.month, 3);
  assert.equal(appliedRow.total, 3);
  assert.equal(cProfile.periods.today.outcomes, 1);

  // 3) Learning log: German practice history with irregular gaps
  const lId = key("learning", "Learning German", "self");
  const practiced = inferQuickActionFromLabel("Practiced");
  const lWorld = project(
    [
      {
        ...buildQuickActionFact({
          activityName: "Learning German",
          activityKind: "learning",
          activityPaths: [["Learning", "German"]],
          action: practiced,
        }),
        id: "l1",
        note: "ln1",
        subject: lId,
        at: "2026-12-05T08:00:00Z",
        occurred_at: "2026-12-05T08:00:00Z",
      },
      {
        ...buildQuickActionFact({
          activityName: "Learning German",
          activityKind: "learning",
          activityPaths: [["Learning", "German"]],
          action: practiced,
        }),
        id: "l2",
        note: "ln2",
        subject: lId,
        at: "2026-12-26T08:00:00Z",
        occurred_at: "2026-12-26T08:00:00Z",
      },
    ],
    [],
  );
  const learnAct = buildActivities(lWorld, { now: NOW })[0];
  const lProfile = buildActivityProgressProfile(learnAct, NOW);
  assert.equal(lProfile.visualStyle, "learning_log");
  assert.deepEqual(lProfile.practiceDays, ["2026-12-05", "2026-12-26"]);
});

test("Part 10: Grounded calm acknowledgements adapt to counts, cleared verifications, decisions, and genuine milestones", () => {
  const applied = inferQuickActionFromLabel("Applied");
  const ack3 = buildActionAcknowledgement({
    activityName: "Career",
    action: applied,
    todayCountIncludingThis: 3,
    priorMilestoneCount: 0,
    hadPendingVerification: false,
  });
  assert.equal(ack3.text, "Application recorded. That’s 3 today.");
  assert.equal(ack3.isMajorMilestone, false);

  const tested = inferQuickActionFromLabel("Tested successfully");
  const ackVerify = buildActionAcknowledgement({
    activityName: "GestureOS",
    action: tested,
    todayCountIncludingThis: 1,
    priorMilestoneCount: 0,
    hadPendingVerification: true,
  });
  assert.equal(ackVerify.text, "Tested successfully. Pending verification cleared.");
  assert.equal(ackVerify.isMajorMilestone, true);

  const milestone = inferQuickActionFromLabel("Lesson completed");
  const ackFirst = buildActionAcknowledgement({
    activityName: "Learning German",
    action: milestone,
    optionalNote: "Unit 1 greetings",
    todayCountIncludingThis: 1,
    priorMilestoneCount: 0,
    hadPendingVerification: false,
  });
  assert.equal(ackFirst.isMajorMilestone, true);
  assert.match(ackFirst.text, /First milestone recorded for Learning German/i);

  const noTrade = inferQuickActionFromLabel("No trade");
  const ackDec = buildActionAcknowledgement({
    activityName: "Markets",
    action: noTrade,
    todayCountIncludingThis: 1,
    priorMilestoneCount: 0,
    hadPendingVerification: false,
  });
  assert.equal(ackDec.text, "Decision recorded: No trade.");
  assert.equal(ackDec.isMajorMilestone, false);
});
