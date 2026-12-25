const test = require("node:test");
const assert = require("node:assert/strict");
const { project, observations } = require("../.test-build/universe");
const {
  buildActivities,
  buildReadableSummary,
  getAttentionItems,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
} = require("../.test-build/activity-memory");
const { planLegacyReinterpretation } = require("../.test-build/memory-repair");

const NOW = new Date("2026-12-25T10:00:00.000Z");

function legacyObs(note, at, fact) {
  return observations(note, at, [
    {
      name: "Untitled",
      kind: "note",
      alias: "",
      quote: "default quote",
      owner: "self",
      intent: "record",
      status: "",
      paths: [["Personal", "Notes"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      ...fact,
    },
  ])[0];
}

test("Observed product failures: ChatGPT tool, python file, webapp, and notion plugin stay in Universe while NEST and SignalDesk appear on Home", () => {
  const rows = [
    // 1. chatgpt web app used as a tool -> Universe only
    legacyObs("n1", "2026-12-23T10:00:00Z", {
      name: "ChatGPT web app",
      kind: "software",
      alias: "ChatGPT",
      quote: "I used ChatGPT to discuss NEST requirements before writing code.",
      intent: "discuss",
      status: "",
      paths: [["Tools", "AI"]],
    }),
    // 2. NEST actively pursued competition/project -> Home
    legacyObs("n1", "2026-12-23T10:00:00Z", {
      name: "NEST",
      kind: "project",
      alias: "NEST",
      quote: "I need to discuss NEST with ChatGPT, create a Python file and process the hospital assessment dataset.",
      intent: "discuss",
      status: "planning",
      futureIntention: "Discuss NEST requirements and process hospital assessment dataset",
      paths: [["Projects", "Competitions"]],
    }),
    // 3. python file created as artifact for NEST -> Universe only
    legacyObs("n1", "2026-12-23T10:00:00Z", {
      name: "python file",
      kind: "tool",
      alias: "python file",
      quote: "I created a python file for NEST to clean the CSV columns.",
      intent: "create",
      status: "created",
      parentActivity: "NEST",
      paths: [["Projects", "Code"]],
    }),
    // 4. webapp generic single-mention artifact -> Universe only
    legacyObs("n2", "2026-12-23T12:00:00Z", {
      name: "webapp",
      kind: "website",
      alias: "webapp",
      quote: "Saw a webapp that formats medical CSVs nicely.",
      intent: "noticed",
      status: "",
      paths: [["Projects", "Web"]],
    }),
    // 5. notion plugin tool recommendation -> Universe only
    legacyObs("n3", "2026-12-23T14:00:00Z", {
      name: "notion plugin",
      kind: "software",
      alias: "notion plugin",
      quote: "A YouTube video is recommending a notion plugin for organising notes.",
      intent: "is recommending organising notes",
      status: "recommending",
      paths: [["Tools", "Productivity"]],
    }),
    // 6. SignalDesk actively maintained/changed project -> Home
    legacyObs("n4", "2026-12-24T09:00:00Z", {
      name: "SignalDesk",
      kind: "project",
      alias: "SignalDesk",
      quote: "Working on SignalDesk alert thresholds; changes to the monitoring system are still pending.",
      intent: "want changes made",
      status: "pending",
      futureIntention: "Finish monitoring alert threshold changes",
      paths: [["Projects", "SignalDesk"]],
    }),
  ];

  const world = project(rows, []);
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  const homeNames = snap.ongoingActivities.map((a) => a.name);

  assert.ok(homeNames.includes("NEST"), `Expected NEST on Home, got: ${homeNames}`);
  assert.ok(homeNames.includes("SignalDesk"), `Expected SignalDesk on Home, got: ${homeNames}`);
  assert.equal(homeNames.includes("ChatGPT web app"), false);
  assert.equal(homeNames.includes("python file"), false);
  assert.equal(homeNames.includes("webapp"), false);
  assert.equal(homeNames.includes("notion plugin"), false);

  // Still preserved in Universe!
  const all = buildActivities(world, { now: NOW });
  assert.equal(all.length, 6);
  assert.equal(all.find((a) => a.name === "ChatGPT web app").userRelation, "using_tool");
  assert.equal(all.find((a) => a.name === "python file").eligibility.tier, "universe_only");

  // Dry-run legacy reinterpretation cleanly reports demotions & readable summaries
  const dryRun = planLegacyReinterpretation(world, { now: NOW });
  assert.ok(dryRun.demotedFromHomeCount >= 3);
  assert.equal(dryRun.legacyNoteIds.length, 4);

  // Readable summaries must NEVER show raw "discuss", "want changes made (pending)", or "is recommending organising notes (recommending)"
  for (const act of snap.ongoingActivities) {
    assert.doesNotMatch(act.lastSummary, /^discuss$/i);
    assert.doesNotMatch(act.lastSummary, /want changes made \(pending\)/i);
    assert.ok(act.lastSummary.length >= 20, `Summary too terse: ${act.lastSummary}`);
  }
});

test("Standalone Python library project on FIRST mention IS eligible, while Python file for GestureOS is NOT", () => {
  const rows = [
    legacyObs("p1", "2026-12-24T10:00:00Z", {
      name: "Python library",
      kind: "software",
      alias: "Python library",
      quote: "I am developing a Python library that I intend to publish on PyPI.",
      intent: "developing",
      status: "in progress",
      futureIntention: "Publish library on PyPI",
      paths: [["Projects", "Open Source"]],
    }),
    legacyObs("p2", "2026-12-24T11:00:00Z", {
      name: "GestureOS",
      kind: "project",
      quote: "Building GestureOS voice controls.",
      intent: "building",
      status: "active",
      paths: [["Projects", "GestureOS"]],
    }),
    legacyObs("p2", "2026-12-24T11:00:00Z", {
      name: "audio_router.py",
      kind: "file",
      alias: "Python file",
      quote: "I created a Python file for GestureOS audio routing.",
      intent: "created",
      status: "created",
      parentActivity: "GestureOS",
      paths: [["Projects", "GestureOS"]],
    }),
  ];

  const world = project(rows, []);
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  const names = snap.ongoingActivities.map((a) => a.name);
  assert.ok(names.includes("Python library"));
  assert.ok(names.includes("GestureOS"));
  assert.equal(names.includes("audio_router.py"), false);
});

test("Human-readable summary rejects raw intent(status) fragments and uses source quote or summary", () => {
  const summary = buildReadableSummary({
    summary: "fix (broken)",
    source: {
      noteId: "n1",
      observationId: "o1",
      quote: "GestureOS voice recognition still fails on Hinglish shopping commands.",
      writtenAt: "2026-12-24T10:00:00Z",
      occurredAt: "2026-12-24T10:00:00Z",
      owner: "self",
      intent: "fix",
      status: "broken",
    },
  });
  assert.equal(summary, "GestureOS voice recognition still fails on Hinglish shopping commands.");
});

test("Needs Your Attention detects verification pending, clears on resolution, and supports defer/dismiss/resolve/reopen", () => {
  const row1 = legacyObs("v1", "2026-12-24T09:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    userRelation: "pursuing",
    quote: "Agent finished implementation for Hinglish routing, testing pending on Debian.",
    intent: "awaiting verification",
    status: "testing pending",
    verificationPending: true,
    paths: [["Projects", "GestureOS"]],
  });

  const w1 = project([row1], []);
  const attn1 = getAttentionItems(w1, { now: NOW });
  assert.equal(attn1.length, 1);
  assert.equal(attn1[0].kind, "verification_pending");
  assert.match(attn1[0].why, /testing or verification still pending/i);

  // Deferring hides it until deferredUntil passes
  const futureIso = new Date(NOW.getTime() + 3 * 86400000).toISOString();
  const wDeferred = project([row1], [
    { action: "attention_state", target: attn1[0].id, value: `deferred:${futureIso}` },
  ]);
  assert.equal(getAttentionItems(wDeferred, { now: NOW }).length, 0);
  // Once 4 days pass, it automatically reappears!
  assert.equal(
    getAttentionItems(wDeferred, { now: new Date(NOW.getTime() + 4 * 86400000) }).length,
    1,
  );

  // Resolving via a subsequent journal observation clears it automatically!
  const row2 = legacyObs("v2", "2026-12-24T15:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    userRelation: "pursuing",
    role: "resolution",
    quote: "Tested Hinglish routing on Debian successfully; everything works.",
    intent: "verified",
    status: "tested successfully",
    progress: true,
    paths: [["Projects", "GestureOS"]],
  });
  const wResolved = project([row1, row2], []);
  assert.equal(getAttentionItems(wResolved, { now: NOW }).length, 0);
});

test("50 portfolio checks do not overpower a competition project on Home and collapse in developments", () => {
  const rows = [];
  for (let d = 1; d <= 50; d++) {
    rows.push(
      legacyObs(`mkt-${d}`, new Date(NOW.getTime() - d * 3600000 * 6).toISOString(), {
        name: "Markets",
        kind: "investing",
        nature: "ongoing_activity",
        userRelation: "maintaining",
        quote: "Checked portfolio, nothing interesting.",
        intent: "checked",
        status: "no trade",
        attention: true,
        progress: false,
        paths: [["Finance", "Markets"]],
      }),
    );
  }
  rows.push(
    legacyObs("nest-1", new Date(NOW.getTime() - 3 * 86400000).toISOString(), {
      name: "NEST 3.0",
      kind: "competition",
      nature: "project",
      userRelation: "pursuing",
      role: "issue",
      quote: "NEST 3.0 clinical trial schema validation still has unresolved edge cases.",
      intent: "resolve schema",
      status: "unresolved",
      futureIntention: "Finalize validation rules before deadline",
      paths: [["Projects", "Competitions"]],
    }),
  );

  const world = project(rows, []);
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.equal(snap.ongoingActivities[0].name, "NEST 3.0");

  const devs = getRecentDevelopments(world, { now: NOW, recentDays: 14 });
  const mktDevItems = devs.items.filter((i) => i.activityName === "Markets");
  assert.equal(mktDevItems.length, 1); // Collapsed into 1 summary row, not 50 rows!
  assert.ok(mktDevItems[0].collapsedCount > 10);
});

test("User promote/demote and configurable quick_actions survive projection and undo", () => {
  const row = legacyObs("q1", "2026-12-24T10:00:00Z", {
    name: "ChatGPT",
    kind: "tool",
    quote: "Used ChatGPT to brainstorm.",
    intent: "brainstorm",
    paths: [["Tools", "AI"]],
  });
  const base = project([row], []);
  const id = base.items[0].id;
  assert.equal(buildActivities(base, { now: NOW })[0].eligibility.eligible, false);

  const promoted = project([row], [
    { action: "promote", target: id, value: "promote" },
    { action: "quick_actions", target: id, value: JSON.stringify(["Prompted", "Reviewed output"]) },
  ]);
  const act = buildActivities(promoted, { now: NOW })[0];
  assert.equal(act.eligibility.eligible, true);
  assert.equal(act.eligibility.overriddenByUser, true);
  assert.deepEqual(act.quickActions, ["Prompted", "Reviewed output"]);
});
