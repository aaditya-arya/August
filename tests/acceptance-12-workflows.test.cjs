const test = require("node:test");
const assert = require("node:assert/strict");
const { project, key } = require("../.test-build/universe");
const { suggestActivityFromInput } = require("../.test-build/onboarding");
const {
  buildActionAcknowledgement,
  buildQuickActionFact,
  inferQuickActionFromLabel,
} = require("../.test-build/quick-actions");
const {
  buildActivities,
  buildActivityProgressProfile,
  buildResumeContext,
  getAttentionItems,
  getCurrentLifeSnapshot,
  getGlobalActivityHistory,
  getPersonalDiscoveries,
  getPersonalMilestones,
  summarizeNoteUpdates,
} = require("../.test-build/activity-memory");
const { taskList } = require("../.test-build/tasks");

const NOW = new Date("2026-12-26T16:00:00.000Z");

function makeObs(id, subject, noteId, at, fields) {
  return {
    id,
    note: noteId,
    subject,
    at,
    occurredAt: at,
    kind: fields.kind || "project",
    name: fields.name || "Activity",
    owner: fields.owner || "self",
    paths: fields.paths || [["Projects", fields.name || "Activity"]],
    tags: [],
    options: fields.options || [],
    related: fields.related || [],
    resources: fields.resources || [],
    openQuestion: fields.openQuestion || "",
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
    quickActionId: fields.quickActionId,
    quickActionLabel: fields.quickActionLabel,
    verificationPending: fields.verificationPending,
    resolvesVerificationOnly: fields.resolvesVerificationOnly,
    isStandaloneActivity: fields.isStandaloneActivity ?? true,
  };
}

function qaObs(subject, noteId, at, fact, eventId) {
  return {
    ...fact,
    id: key("qa", "test-user", subject, eventId || `${noteId}:${at}`),
    note: noteId,
    subject,
    at,
    occurredAt: at,
    tags: [],
    options: [],
    related: [],
    resources: [],
    openQuestion: "",
    links: [],
  };
}

test("TEST 1 — NEW USER: zero personal disclosure -> create 1 activity in seconds -> first 1-tap interaction -> useful feedback", () => {
  // Brand-new account has zero fabricated items
  const emptySnap = getCurrentLifeSnapshot(project([], []), { now: NOW });
  assert.equal(emptySnap.ongoingActivities.length, 0);
  assert.equal(emptySnap.pinnedActivities.length, 0);
  assert.equal(emptySnap.discoveries.length, 0);

  // Instant zero-LLM suggestion without personal bio questions
  const suggestion = suggestActivityFromInput("I'm developing an operating system.");
  assert.ok(suggestion);
  assert.equal(suggestion.suggestedName, "Operating System Project");
  assert.deepEqual(
    suggestion.suggestedActions.map((a) => a.label),
    ["Worked on it", "Progress", "Issue"],
  );

  // First 1-tap interaction + calm grounded acknowledgement
  const sid = key("project", suggestion.suggestedName, "self");
  const firstAction = suggestion.suggestedActions[0];
  const fact = buildQuickActionFact({
    activityName: suggestion.suggestedName,
    activityKind: suggestion.kind,
    activityPaths: [["Projects", suggestion.suggestedName]],
    action: firstAction,
  });
  const world = project(
    [qaObs(sid, "n-1", "2026-12-26T10:00:00Z", fact, "ev-1")],
    [{ id: "c1", action: "promote", target: sid, value: "promote" }],
  );
  const ack = buildActionAcknowledgement({
    activityName: suggestion.suggestedName,
    action: firstAction,
    todayCountIncludingThis: 1,
    priorMilestoneCount: 0,
    hadPendingVerification: false,
  });
  assert.equal(ack.text, "Worked on it recorded for Operating System Project.");
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.equal(snap.ongoingActivities.length, 1);
  assert.equal(snap.ongoingActivities[0].name, "Operating System Project");
});

test("Existing activities get relevant quick actions without a manual work-item setup", () => {
  const jobId = key("job", "Job Hunt", "self");
  const job = buildActivities(
    project(
      [
        makeObs("job-1", jobId, "job-note", "2026-12-26T10:00:00Z", {
          name: "Job Hunt",
          kind: "job search",
          nature: "project",
          summary: "Searching for a full-time software development role",
        }),
      ],
      [],
    ),
    { now: NOW },
  )[0];
  assert.deepEqual(job.suggestedQuickActions, [
    "Found opportunity",
    "Applied",
    "Received response",
    "Interview scheduled",
    "Received offer",
    "Rejected",
  ]);

  const marketId = key("market", "Swing trading", "self");
  const markets = buildActivities(
    project(
      [
        makeObs("market-1", marketId, "market-note", "2026-12-26T10:00:00Z", {
          name: "Swing trading",
          kind: "investing",
          nature: "ongoing_activity",
          summary: "Reviewing portfolio positions",
        }),
      ],
      [],
    ),
    { now: NOW },
  )[0];
  assert.deepEqual(markets.suggestedQuickActions, [
    "Checked portfolio",
    "No trade",
    "Record observation",
  ]);
});

test("TEST 2 — MULTIPLE PROJECTS: 8 ongoing activities produce manageable Home selection, clear attention, and full access", () => {
  const names = [
    "GestureOS",
    "August",
    "SignalDesk",
    "NEST 3.0",
    "Job Search",
    "Markets",
    "Learning German",
    "Developer Internship",
  ];
  const rows = [];
  const changes = [];
  names.forEach((name, idx) => {
    const sid = key("project", name, "self");
    rows.push(
      makeObs(`m-${idx}`, sid, `note-${idx}`, `2026-12-${String(18 + idx).padStart(2, "0")}T10:00:00Z`, {
        name,
        role: idx === 0 ? "state" : "progress",
        progress: idx !== 0,
        verificationPending: idx === 0,
        summary: idx === 0 ? "Agent finished voice routing; awaiting verification" : `Active progress on ${name}`,
      }),
    );
    changes.push({ id: `p-${idx}`, action: "promote", target: sid, value: "promote" });
    if (idx < 2) {
      changes.push({ id: `pin-${idx}`, action: "pin", target: sid, value: "pin" });
    }
  });

  const world = project(rows, changes);
  const all = buildActivities(world, { now: NOW });
  assert.equal(all.length, 8);

  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.equal(snap.pinnedActivities.length, 2);
  assert.equal(snap.ongoingActivities.length, 6);
  assert.equal(snap.attentionItems.length, 1);
  assert.equal(snap.attentionItems[0].activityName, "GestureOS");
  assert.equal(snap.attentionItems[0].kind, "verification_pending");
});

test("TEST 3 — REPEATED INTERACTIONS: 5 portfolio checks retained accurately without 5 repetitive Home cards", () => {
  const sid = key("investing", "Markets", "self");
  const checkAction = inferQuickActionFromLabel("Portfolio checked");
  const times = [
    "2026-12-26T09:15:00Z",
    "2026-12-26T10:30:00Z",
    "2026-12-26T12:00:00Z",
    "2026-12-26T14:10:00Z",
    "2026-12-26T15:25:00Z",
  ];
  const rows = times.map((t, i) =>
    qaObs(
      sid,
      `n-chk-${i}`,
      t,
      buildQuickActionFact({
        activityName: "Markets",
        activityKind: "investing",
        activityPaths: [["Investing", "Markets"]],
        action: checkAction,
      }),
      `chk-${i}`,
    ),
  );
  const world = project(rows, [{ id: "c1", action: "promote", target: sid, value: "promote" }]);
  const acts = buildActivities(world, { now: NOW });
  assert.equal(acts.length, 1);
  assert.equal(acts[0].history.length, 5);
  assert.equal(acts[0].todayActionSummary, "Portfolio checked 5 times today");

  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.equal(snap.ongoingActivities.filter((a) => a.activityId === sid).length, 1);
});

test("TEST 4 — AGENT SUPERVISION: assign -> awaiting verification -> surfaces attention -> verified -> attention disappears", () => {
  const sid = key("project", "GestureOS", "self");
  const step1 = qaObs(
    sid,
    "a1",
    "2026-12-26T10:00:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Agent assigned"),
    }),
    "agent-1",
  );
  const step2 = qaObs(
    sid,
    "a2",
    "2026-12-26T11:30:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Awaiting verification"),
    }),
    "agent-2",
  );

  const before = project([step1, step2], []);
  const attnBefore = getAttentionItems(before, { now: NOW });
  assert.equal(attnBefore.length, 1);
  assert.equal(attnBefore[0].kind, "verification_pending");

  const step3 = qaObs(
    sid,
    "a3",
    "2026-12-26T12:15:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Tested successfully"),
    }),
    "agent-3",
  );
  const after = project([step1, step2, step3], []);
  const attnAfter = getAttentionItems(after, { now: NOW });
  assert.equal(attnAfter.some((a) => a.kind === "verification_pending"), false);
  assert.equal(buildActivities(after, { now: NOW })[0].history.length, 3);
});

test("TEST 5 — ZERO PROGRESS DAY: hours debugging without fix records effort without fake progress or punishment", () => {
  const sid = key("project", "GestureOS", "self");
  const world = project(
    [
      makeObs("d1", sid, "n-dbg", "2026-12-26T15:00:00Z", {
        name: "GestureOS",
        role: "issue",
        status: "unresolved",
        progress: false,
        outcome: false,
        quote: "Spent four hours debugging GestureOS audio lag today but still couldn't fix it.",
        summary: "Spent four hours debugging audio lag without a fix",
      }),
    ],
    [],
  );
  const act = buildActivities(world, { now: NOW })[0];
  assert.equal(act.history[0].eventCategory, "effort");
  assert.equal(act.signals.effortSessions, 1);
  assert.equal(act.signals.progressEvents, 0);
  assert.equal(act.unresolvedIssues.length, 1);
  assert.equal(getPersonalMilestones(world).length, 0);
});

test("TEST 6 — MULTIPLE TOPICS: 3 projects + personal interest + investment observation + tool stay organized without unnecessary tasks", () => {
  const noteId = "22222222-3333-4444-8555-666666666666";
  const gId = key("project", "GestureOS", "self");
  const nId = key("project", "NEST 3.0", "self");
  const sId = key("project", "SignalDesk", "self");
  const cId = key("interest", "Natural Gas", "self");
  const iId = key("company", "Tata Elxsi", "self");
  const toolId = key("tool", "ChatGPT", "self");

  const world = project(
    [
      makeObs("mt1", gId, noteId, "2026-12-26T14:00:00Z", {
        name: "GestureOS",
        role: "resolution",
        progress: true,
        progressSummary: "Firefox voice launch works",
      }),
      makeObs("mt2", nId, noteId, "2026-12-26T14:00:00Z", {
        name: "NEST 3.0",
        role: "progress",
        progress: true,
        progressSummary: "Reviewed dataset schema",
      }),
      makeObs("mt3", sId, noteId, "2026-12-26T14:00:00Z", {
        name: "SignalDesk",
        role: "decision",
        summary: "Decided to deploy on VPS",
      }),
      makeObs("mt4", cId, noteId, "2026-12-26T14:00:00Z", {
        name: "Natural Gas",
        kind: "commodity",
        nature: "interest",
        userRelation: "exploring",
        paths: [["Commodities"]],
        summary: "Interesting swing range in Natural Gas",
        isStandaloneActivity: false,
      }),
      makeObs("mt5", iId, noteId, "2026-12-26T14:00:00Z", {
        name: "Tata Elxsi",
        kind: "company",
        nature: "research",
        userRelation: "observing",
        paths: [["Investing", "Watchlist"]],
        summary: "Kept Tata Elxsi on watchlist",
        isStandaloneActivity: false,
      }),
      makeObs("mt6", toolId, noteId, "2026-12-26T14:00:00Z", {
        name: "ChatGPT",
        kind: "tool",
        nature: "entity",
        userRelation: "using_tool",
        paths: [["Tools"]],
        summary: "Used ChatGPT to discuss NEST",
        isStandaloneActivity: false,
      }),
    ],
    [],
  );

  const updates = summarizeNoteUpdates(world, noteId);
  assert.ok(updates.length >= 5);
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.equal(snap.ongoingActivities.some((a) => a.activityId === toolId), false);

  // No unnecessary tasks created from ongoing projects or interests
  const tasks = taskList(
    [
      { id: "1", category: "Task", content: "I am developing GestureOS.", tags: [], event_timestamp: NOW.toISOString(), created_at: NOW.toISOString(), calendar_action: { is_actionable: false, kind: "none" } },
      { id: "2", category: "Task", content: "I enjoy researching companies.", tags: [], event_timestamp: NOW.toISOString(), created_at: NOW.toISOString(), calendar_action: { is_actionable: false, kind: "none" } },
    ],
    "UTC",
  );
  assert.equal(tasks.length, 0);
});

test("TEST 7 — RETURNING USER (15 DAYS): meaningful continuation context without guilt-based overdue wall", () => {
  const sid = key("project", "GestureOS", "self");
  const world = project(
    [
      makeObs("r1", sid, "rn1", "2026-12-10T11:00:00Z", {
        name: "GestureOS",
        role: "milestone",
        progress: true,
        progressSummary: "Offline voice recognition works on Debian",
      }),
      makeObs("r2", sid, "rn2", "2026-12-11T15:00:00Z", {
        name: "GestureOS",
        role: "intention",
        futureIntention: "Test multi-command chaining next",
        summary: "Planned to test multi-command chaining next",
      }),
    ],
    [{ id: "p1", action: "promote", target: sid, value: "promote" }],
  );

  const after15Days = new Date("2026-12-26T16:00:00.000Z");
  const ctx = buildResumeContext(world, sid, { now: after15Days });
  assert.ok(ctx);
  assert.equal(ctx.gapDays, 15);
  assert.match(ctx.lastAccomplished.summary, /Offline voice recognition/i);
  assert.equal(ctx.plannedNext.status, "specified");
  assert.match(ctx.plannedNext.summary, /multi-command chaining/i);

  // After 15 days of silence, project stays active (never declared abandoned or overdue!)
  const act = buildActivities(world, { now: after15Days })[0];
  assert.equal(act.lifecycle, "active");
  assert.doesNotMatch(act.inactivityNote || "", /failed|abandoned|overdue/i);
  const snap = getCurrentLifeSnapshot(world, { now: after15Days });
  assert.equal(snap.finiteTasks.length, 0);
  assert.equal(snap.ongoingActivities.some((a) => a.activityId === sid), true);
});

test("TEST 8 — PERSONAL DISCOVERY: meaningful cross-time discovery without redundant entity permutations", () => {
  const gId = key("project", "GestureOS", "self");
  const cId = key("tool", "Codex", "self");
  const aId = key("tool", "Antigravity", "self");
  const sshId = key("learning", "SSH", "self");
  const srvId = key("project", "Cloud Deploy", "self");

  const world = project(
    [
      makeObs("p1", gId, "np", "2026-12-15T10:00:00Z", { name: "GestureOS", related: ["Codex", "Antigravity"], summary: "Used Codex and Antigravity" }),
      makeObs("p2", cId, "np", "2026-12-15T10:00:00Z", { name: "Codex", kind: "tool", userRelation: "using_tool", related: ["GestureOS", "Antigravity"], summary: "Tool" }),
      makeObs("p3", aId, "np", "2026-12-15T10:00:00Z", { name: "Antigravity", kind: "tool", userRelation: "using_tool", related: ["GestureOS", "Codex"], summary: "Tool" }),
      makeObs("p4", sshId, "n-old", "2026-09-15T10:00:00Z", { name: "SSH", kind: "learning", role: "issue", summary: "Struggled with SSH configuration" }),
      makeObs("p5", srvId, "n-new", "2026-12-25T10:00:00Z", { name: "Cloud Deploy", kind: "project", role: "milestone", progress: true, progressSummary: "Deployed app cleanly on cloud server" }),
    ],
    [],
  );

  const disc = getPersonalDiscoveries(world, { now: NOW });
  assert.equal(disc.filter((d) => /Codex|Antigravity/i.test(d.title)).length, 0);
  assert.equal(disc.some((d) => d.id.startsWith("disc:growth:")), true);
});

test("TEST 9 — PERSONAL HISTORY: 1 introductory journal entry with 17 facts stays 1 journal entry with 0 fake progress/milestones", () => {
  const nid = "33333333-4444-4555-8666-777777777777";
  const rows = Array.from({ length: 17 }, (_, i) =>
    makeObs(`intro-${i}`, key("entity", `Topic${i + 1}`, "self"), nid, "2026-12-26T09:00:00Z", {
      name: `Topic${i + 1}`,
      role: "mention",
      summary: `I am currently interested in Topic${i + 1}`,
      quote: "I am in my final year of B.Tech and here are 17 things I am into.",
    }),
  );
  const world = project(rows, []);
  const hist = getGlobalActivityHistory(world, { now: NOW });
  assert.equal(hist.eventCount, 0);
  assert.equal(hist.backgroundNoteCount, 1);
  assert.equal(hist.days[0].backgroundNotes[0].subjectCount, 17);
  assert.equal(getPersonalMilestones(world).length, 0);
});

test("TEST 10 — CROSS-PLATFORM SYNC: Android quick action + desktop correction project identically across shared contract", () => {
  const sid = key("project", "GestureOS", "self");
  // Recorded on Android with android-qa-* eventId
  const androidObs = qaObs(
    sid,
    "n-android-1",
    "2026-12-26T10:00:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Tested successfully"),
      optionalNote: "Firefox opened cleanly",
    }),
    "android-qa-1234",
  );
  // Desktop correction: rename/identify + hide_from_home toggle
  const afterDesktopEdit = project(
    [androidObs],
    [
      { id: "ed1", action: "identify", target: sid, value: "GestureOS Desktop" },
      { id: "ed2", action: "hide_from_home", target: sid, value: "on" },
    ],
  );
  const act = buildActivities(afterDesktopEdit, { now: NOW })[0];
  assert.equal(act.name, "GestureOS Desktop");
  assert.equal(act.hiddenFromHome, true);
  assert.equal(act.history[0].noteId, "n-android-1");
  // Hidden on Home across both Web and Android overviews
  assert.equal(getCurrentLifeSnapshot(afterDesktopEdit, { now: NOW }).ongoingActivities.length, 0);
});

test("TEST 11 — IRREGULAR USAGE: multi-day 1-tap actions without journal writing retain full history & progress profile", () => {
  const sid = key("learning", "Learning German", "self");
  const practiced = inferQuickActionFromLabel("Practiced");
  const lesson = inferQuickActionFromLabel("Lesson completed");
  const rows = [
    qaObs(sid, "d1", "2026-12-10T08:00:00Z", buildQuickActionFact({ activityName: "Learning German", activityKind: "learning", activityPaths: [["Learning", "German"]], action: practiced }), "g1"),
    qaObs(sid, "d2", "2026-12-11T08:00:00Z", buildQuickActionFact({ activityName: "Learning German", activityKind: "learning", activityPaths: [["Learning", "German"]], action: practiced }), "g2"),
    // 10-day gap — completely normal irregular human usage
    qaObs(sid, "d3", "2026-12-22T09:00:00Z", buildQuickActionFact({ activityName: "Learning German", activityKind: "learning", activityPaths: [["Learning", "German"]], action: lesson, optionalNote: "Unit 1 completed" }), "g3"),
    qaObs(sid, "d4", "2026-12-26T09:00:00Z", buildQuickActionFact({ activityName: "Learning German", activityKind: "learning", activityPaths: [["Learning", "German"]], action: practiced }), "g4"),
  ];
  const world = project(rows, [{ id: "p", action: "promote", target: sid, value: "promote" }]);
  const act = buildActivities(world, { now: NOW })[0];
  const profile = buildActivityProgressProfile(act, NOW);
  assert.equal(profile.visualStyle, "learning_log");
  assert.deepEqual(profile.practiceDays, ["2026-12-10", "2026-12-11", "2026-12-22", "2026-12-26"]);
  assert.equal(profile.totals.milestones, 1);
  assert.equal(profile.actionBreakdown.find((r) => r.label === "Practiced")?.total, 3);
});

test("TEST 12 — DATA INTEGRITY: idempotent keys, deletions, corrections, and undo preserve consistent state", () => {
  const sid = key("project", "August", "self");
  // Deterministic idempotency key prevents duplicate IDs on network retry
  const idA = key("qa", "user-1", sid, "retry-token-99");
  const idB = key("qa", "user-1", sid, "retry-token-99");
  assert.equal(idA, idB);

  const obs1 = makeObs("i1", sid, "note-keep", "2026-12-20T10:00:00Z", { name: "August", status: "Active", summary: "Working on memory engine" });
  const obs2 = makeObs("i2", sid, "note-del", "2026-12-26T10:00:00Z", { name: "August", status: "Accidental note", summary: "Accidental test entry" });

  // Correction + Undo (removing the last change restores original name)
  const changeRename = { id: "chg-1", action: "identify", target: sid, value: "August Memory" };
  const renamed = project([obs1, obs2], [changeRename]);
  assert.equal(buildActivities(renamed, { now: NOW })[0].name, "August Memory");

  const undone = project([obs1, obs2], []);
  assert.equal(buildActivities(undone, { now: NOW })[0].name, "August");

  // Deleting note-del removes derived observation i2 cleanly
  const afterDelete = project([obs1], []);
  const act = buildActivities(afterDelete, { now: NOW })[0];
  assert.equal(act.history.length, 1);
  assert.equal(act.currentState, "Active");
});
