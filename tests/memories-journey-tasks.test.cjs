const test = require("node:test");
const assert = require("node:assert/strict");
const { project, key } = require("../.test-build/universe");
const {
  getGlobalActivityHistory,
  getPersonalDiscoveries,
  humanizeSummary,
} = require("../.test-build/activity-memory");
const {
  questionableStoredTasks,
  taskList,
  taskUpdate,
  toTask,
} = require("../.test-build/tasks");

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
    tags: [],
    options: [],
    related: fields.related || [],
    resources: [],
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
    isStandaloneActivity: true,
  };
}

test("Part 15: Personal discovery blocks tool-project permutations and surfaces real struggle-to-capability growth arcs", () => {
  const gId = key("project", "GestureOS", "self");
  const codexId = key("tool", "Codex", "self");
  const agyId = key("tool", "Antigravity", "self");
  const sshId = key("learning", "SSH Configuration", "self");
  const cloudId = key("project", "SignalDesk Cloud", "self");

  const world = project(
    [
      // Redundant tool-project triangle (must NOT produce 3 permutations!)
      makeObs("t1", gId, "n-tri", "2026-12-20T10:00:00Z", {
        name: "GestureOS",
        related: ["Codex", "Antigravity"],
        summary: "Worked on GestureOS using Codex and Antigravity",
      }),
      makeObs("t2", codexId, "n-tri", "2026-12-20T10:00:00Z", {
        name: "Codex",
        kind: "tool",
        userRelation: "using_tool",
        paths: [["Tools", "Codex"]],
        related: ["GestureOS", "Antigravity"],
        summary: "Used Codex on GestureOS",
      }),
      makeObs("t3", agyId, "n-tri", "2026-12-20T10:00:00Z", {
        name: "Antigravity",
        kind: "tool",
        userRelation: "using_tool",
        paths: [["Tools", "Antigravity"]],
        related: ["GestureOS", "Codex"],
        summary: "Used Antigravity on GestureOS",
      }),
      // Real 3-month growth arc: struggled with SSH -> deploying applications on cloud servers
      makeObs("s1", sshId, "n-ssh", "2026-09-20T10:00:00Z", {
        name: "SSH Configuration",
        kind: "learning",
        nature: "research",
        paths: [["Learning", "Linux"]],
        role: "issue",
        summary: "Struggled with SSH configuration and key permissions",
        quote: "Spent hours struggling with SSH configuration today.",
      }),
      makeObs("c1", cloudId, "n-cloud", "2026-12-25T15:00:00Z", {
        name: "SignalDesk Cloud",
        kind: "project",
        paths: [["Projects", "SignalDesk"]],
        role: "milestone",
        progress: true,
        progressSummary: "Deployed SignalDesk cleanly on cloud server",
        quote: "SignalDesk is now deployed and running on my cloud server.",
      }),
    ],
    [],
  );

  const discoveries = getPersonalDiscoveries(world, { now: NOW });
  assert.equal(
    discoveries.some((d) => d.kind === "connection" && /Codex|Antigravity/i.test(d.title)),
    false,
  );
  const growth = discoveries.find((d) => d.id.startsWith("disc:growth:"));
  assert.ok(growth, "Expected struggle-to-capability growth discovery");
  assert.equal(growth.sources.length, 2);
});

test("Part 16: One introductory journal entry with 17 extracted subjects collapses into 1 journal entry instead of 17 activities today", () => {
  const introNoteId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const actionNoteId = "ffffffff-1111-4222-8333-444444444444";
  const rows = [];

  for (let i = 1; i <= 17; i++) {
    const name = `IntroSubject${i}`;
    rows.push(
      makeObs(`bg-${i}`, key("entity", name, "self"), introNoteId, "2026-12-26T09:00:00Z", {
        name,
        role: "mention",
        summary: `I am interested in ${name}`,
        quote: "Long introductory journal entry describing 17 parts of my life.",
      }),
    );
  }
  // Plus 1 genuine recorded action today
  rows.push(
    makeObs("act-1", key("project", "GestureOS", "self"), actionNoteId, "2026-12-26T14:00:00Z", {
      name: "GestureOS",
      role: "progress",
      progress: true,
      progressSummary: "Firefox now opens via voice command",
      quote: "Finally Firefox opens via voice command.",
    }),
  );

  const world = project(rows, []);
  const hist = getGlobalActivityHistory(world, { now: NOW });
  assert.equal(hist.eventCount, 1);
  assert.equal(hist.backgroundNoteCount, 1);
  assert.equal(hist.days.length, 1);
  assert.equal(hist.days[0].entries.length, 1);
  assert.equal(hist.days[0].backgroundNotes.length, 1);
  assert.equal(hist.days[0].backgroundNotes[0].subjectCount, 17);
});

test("Part 17: Prevents ongoing activities, habits, interests, and wishes from becoming tasks while keeping finite responsibilities and supporting reversible cleanup", () => {
  const base = {
    tags: [],
    event_timestamp: "2026-12-26T10:00:00Z",
    created_at: "2026-12-26T10:00:00Z",
  };
  const items = [
    { ...base, id: "t-ongoing", category: "Task", content: "I am developing GestureOS.", calendar_action: { is_actionable: false, kind: "none" } },
    { ...base, id: "t-habit", category: "Task", content: "I monitor my portfolio regularly.", calendar_action: { is_actionable: false, kind: "none" } },
    { ...base, id: "t-interest", category: "Task", content: "I enjoy researching companies.", calendar_action: { is_actionable: false, kind: "none" } },
    { ...base, id: "t-wish", category: "Task", content: "I might learn German someday.", calendar_action: { is_actionable: false, kind: "none" } },
    { ...base, id: "t-finite", category: "Task", content: "I need to test Firefox tomorrow.", calendar_action: { is_actionable: false, kind: "task" } },
    { ...base, id: "t-reminder", category: "Reminder", content: "Remind me to apply to this company before Friday.", calendar_action: { is_actionable: false, kind: "reminder" } },
  ];

  const tasks = taskList(items, "UTC");
  const ids = tasks.map((t) => t.id);
  assert.equal(ids.includes("t-ongoing"), false);
  assert.equal(ids.includes("t-habit"), false);
  assert.equal(ids.includes("t-interest"), false);
  assert.equal(ids.includes("t-wish"), false);
  assert.equal(ids.includes("t-finite"), true);
  assert.equal(ids.includes("t-reminder"), true);

  // Reversible cleanup preview flags legacy auto-tasks and supports release + restore
  const questionable = questionableStoredTasks(items, "UTC");
  assert.equal(questionable.length, 4);

  const legacyWithPlan = {
    ...items[0],
    calendar_action: {
      is_actionable: false,
      kind: "task",
      review_state: { version: 1, status: "active", title: "Developing GestureOS", next_step: "", target_date: null, target_amount: null, saved_amount: null, currency: "USD", updated_at: base.created_at },
    },
  };
  assert.ok(toTask(legacyWithPlan, "UTC"));
  const releasedCal = taskUpdate(legacyWithPlan, { status: "released" }, "UTC", NOW);
  assert.equal(toTask({ ...legacyWithPlan, calendar_action: releasedCal }, "UTC"), null);
  const restoredCal = taskUpdate({ ...legacyWithPlan, calendar_action: releasedCal }, { status: "active" }, "UTC", NOW);
  assert.ok(toTask({ ...legacyWithPlan, calendar_action: restoredCal }, "UTC"));
});

test("Part 19: Never outputs robotic third-person summaries starting with The writer / The user / The individual", () => {
  for (const input of [
    "The writer is developing GestureOS.",
    "The user is currently in their final year of B.Tech.",
    "The individual decided to switch speech recognition models.",
    "The individual recorded that Firefox works now.",
  ]) {
    const out = humanizeSummary(input);
    assert.equal(/^(the\s+(writer|user|individual|author|person))\b/i.test(out), false, `Robotic prefix remained: ${out}`);
    assert.ok(out.length > 5);
  }
});
