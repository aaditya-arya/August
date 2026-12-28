const test = require("node:test");
const assert = require("node:assert/strict");
const { project, key } = require("../.test-build/universe");
const {
  OPTIONAL_ONBOARDING_EXAMPLES,
  suggestActivityFromInput,
  shouldShowHomeOnboarding,
} = require("../.test-build/onboarding");
const {
  buildActivities,
  getCurrentLifeSnapshot,
  getPersonalDiscoveries,
  summarizeNoteUpdates,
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
    options: fields.options || [],
    related: fields.related || [],
    resources: [],
    openQuestion: "",
    links: [],
    nature: fields.nature || "project",
    userRelation: fields.userRelation || "pursuing",
    role: fields.role || "mention",
    intent: fields.intent || "",
    status: fields.status || "",
    summary: fields.summary || "",
    quote: fields.quote || fields.summary || "",
    attention: fields.attention ?? true,
    attentionCount: fields.attentionCount ?? null,
    progress: fields.progress ?? false,
    progressSummary: fields.progressSummary || "",
    outcome: fields.outcome ?? false,
    outcomeSummary: fields.outcomeSummary || "",
    reasoning: fields.reasoning || "",
    futureIntention: fields.futureIntention || "",
    isStandaloneActivity: true,
  };
}

test("Part 11: Zero-pressure onboarding suggests clean activity name & quick actions without requiring personal disclosure", () => {
  const os = suggestActivityFromInput("I'm developing an operating system.");
  assert.ok(os);
  assert.equal(os.suggestedName, "Operating System Project");
  assert.deepEqual(
    os.suggestedActions.map((a) => a.label),
    ["Worked on it", "Progress", "Issue"],
  );

  const german = suggestActivityFromInput("Learning German");
  assert.ok(german);
  assert.equal(german.suggestedName, "Learning German");
  assert.deepEqual(
    german.suggestedActions.map((a) => a.label),
    ["Practiced", "Learned something", "Lesson completed"],
  );

  const jobs = suggestActivityFromInput("Applying for software roles");
  assert.ok(jobs);
  assert.equal(jobs.suggestedName, "Job Search");
  assert.deepEqual(
    jobs.suggestedActions.map((a) => a.label),
    ["Applied", "Response received", "Interview"],
  );

  assert.equal(suggestActivityFromInput("   "), null);
  assert.ok(OPTIONAL_ONBOARDING_EXAMPLES.length >= 2);
});

test("Home onboarding distinguishes empty, saved, processing, failed, loading, and failed requests", () => {
  const base = {
    loading: false, requestFailed: false, sample: false, activeActivities: 0,
    waitingWork: 0, attentionItems: 0, progressHighlights: 0,
  };
  const empty = { state: "empty", pendingCount: 0, failedCount: 0, hasContext: false };
  assert.equal(shouldShowHomeOnboarding({ ...base, organization: empty }), true);
  assert.equal(shouldShowHomeOnboarding({ ...base, organization: { ...empty, state: "organized", hasContext: true } }), false);
  assert.equal(shouldShowHomeOnboarding({ ...base, organization: { ...empty, state: "processing", pendingCount: 1 } }), false);
  assert.equal(shouldShowHomeOnboarding({ ...base, organization: { ...empty, state: "failed", failedCount: 1 } }), false);
  assert.equal(shouldShowHomeOnboarding({ ...base, loading: true, organization: empty }), false);
  assert.equal(shouldShowHomeOnboarding({ ...base, requestFailed: true, organization: empty }), false);
  assert.equal(shouldShowHomeOnboarding({ ...base, sample: true, organization: empty }), false);
});

test("Part 12: Privacy controls hide sensitive items from Home and exclude notes/activities from Discover reversibly", () => {
  const sensitiveId = key("health", "Private Health", "self");
  const gestureId = key("project", "GestureOS", "self");

  const rows = [
    makeObs("s1", sensitiveId, "note-sens-1", "2026-12-10T09:00:00Z", {
      name: "Private Health",
      kind: "health",
      paths: [["Personal", "Private Health"]],
      role: "issue",
      status: "unresolved",
      summary: "Private medical follow-up pending",
      quote: "Need to schedule private medical follow-up",
    }),
    makeObs("s2", sensitiveId, "note-sens-2", "2026-12-26T09:00:00Z", {
      name: "Private Health",
      kind: "health",
      paths: [["Personal", "Private Health"]],
      role: "progress",
      progress: true,
      status: "improving",
      progressSummary: "Got lab results back",
      quote: "Got lab results back today",
    }),
    makeObs("g1", gestureId, "note-g-1", "2026-12-10T10:00:00Z", {
      name: "GestureOS",
      role: "mention",
      status: "Installing Debian",
      summary: "Installing Debian on test machine",
    }),
    makeObs("g2", gestureId, "note-g-2", "2026-12-26T10:00:00Z", {
      name: "GestureOS",
      role: "milestone",
      progress: true,
      status: "Voice commands working",
      progressSummary: "Firefox works through voice commands",
    }),
  ];

  // Hide sensitive activity from Home AND exclude from Discover
  const hiddenWorld = project(rows, [
    { id: "c1", action: "promote", target: sensitiveId, value: "promote" },
    { id: "c2", action: "promote", target: gestureId, value: "promote" },
    { id: "c3", action: "hide_from_home", target: sensitiveId, value: "on" },
    { id: "c4", action: "exclude_discovery", target: sensitiveId, value: "on" },
  ]);

  const snapHidden = getCurrentLifeSnapshot(hiddenWorld, { now: NOW });
  assert.equal(snapHidden.ongoingActivities.some((a) => a.activityId === sensitiveId), false);
  assert.equal(snapHidden.ongoingActivities.some((a) => a.activityId === gestureId), true);
  assert.equal(snapHidden.attentionItems.some((a) => a.activityId === sensitiveId), false);
  assert.equal(
    (snapHidden.progressHighlights || []).some((p) => p.activityId === sensitiveId),
    false,
  );
  assert.equal(
    getPersonalDiscoveries(hiddenWorld, { now: NOW }).some((d) => d.activityId === sensitiveId),
    false,
  );
  // Still privately accessible in full activities list
  const allActs = buildActivities(hiddenWorld, { now: NOW });
  assert.equal(allActs.find((a) => a.id === sensitiveId)?.hiddenFromHome, true);

  // Reversible via "off"
  const restoredWorld = project(rows, [
    { id: "c1", action: "promote", target: sensitiveId, value: "promote" },
    { id: "c3", action: "hide_from_home", target: sensitiveId, value: "on" },
    { id: "c5", action: "hide_from_home", target: sensitiveId, value: "off" },
  ]);
  const snapRestored = getCurrentLifeSnapshot(restoredWorld, { now: NOW });
  assert.equal(snapRestored.ongoingActivities.some((a) => a.activityId === sensitiveId), true);
});

test("Part 13: Quick Capture summary groups multi-topic updates per activity and keeps ambiguous mentions unassigned", () => {
  const noteId = "11111111-2222-4333-8444-555555555555";
  const gId = key("project", "GestureOS", "self");
  const cId = key("career", "Career", "self");
  const mId = key("investing", "Markets", "self");

  const world = project(
    [
      makeObs("u1", gId, noteId, "2026-12-26T15:00:00Z", {
        name: "GestureOS",
        role: "resolution",
        progress: true,
        progressSummary: "Firefox issue resolved",
        quote: "Finally Firefox works.",
      }),
      makeObs("u2", cId, noteId, "2026-12-26T15:00:00Z", {
        name: "Career",
        kind: "career",
        paths: [["Career"]],
        role: "progress",
        progress: true,
        attentionCount: 3,
        progressSummary: "Three applications recorded",
        quote: "Applied to three companies.",
      }),
      makeObs("u3", mId, noteId, "2026-12-26T15:00:00Z", {
        name: "Markets",
        kind: "investing",
        paths: [["Investing", "Markets"]],
        role: "mention",
        attentionCount: 2,
        summary: "Portfolio checked",
        quote: "Checked portfolio twice.",
      }),
      makeObs("u4", key("entity", "That company", "self"), noteId, "2026-12-26T15:00:00Z", {
        name: "That company",
        options: ["Tata Elxsi", "KPIT"],
        quote: "Need to re-read that company report.",
      }),
    ],
    [],
  );

  const updates = summarizeNoteUpdates(world, noteId);
  assert.equal(updates.length, 4);
  assert.equal(
    updates.some((u) => u.activityName === "GestureOS" && /Firefox issue resolved/i.test(u.summary)),
    true,
  );
  assert.equal(
    updates.some((u) => u.activityName === "Career" && /Three applications recorded/i.test(u.summary)),
    true,
  );
  assert.equal(
    updates.some((u) => u.activityName === "Markets" && /twice|2×/i.test(u.summary)),
    true,
  );
  const ambig = updates.find((u) => u.ambiguous);
  assert.ok(ambig);
  assert.equal(ambig.activityId, null);
});
