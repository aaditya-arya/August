const test = require("node:test");
const assert = require("node:assert/strict");
const { project, observations } = require("../.test-build/universe");
const {
  buildReadableSummary,
  humanizeSummary,
  isBackgroundIntroduction,
  getMeaningfulProgress,
  getPersonalDiscoveries,
  getPersonalMilestones,
  getRecentDevelopments,
} = require("../.test-build/activity-memory");
const { toTask } = require("../.test-build/tasks");

const NOW = new Date("2026-12-26T09:00:00.000Z");

function obs(note, at, fact) {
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

test("Robotic third-person 'The writer...' summaries are humanized cleanly", () => {
  assert.doesNotMatch(humanizeSummary("The writer is developing GestureOS."), /the writer/i);
  assert.doesNotMatch(humanizeSummary("The writer is participating in NEST 3.0."), /the writer/i);
  assert.doesNotMatch(
    humanizeSummary("The writer is currently in their final year of B.Tech."),
    /the writer|their/i,
  );
  const summary = buildReadableSummary({
    summary: "The writer is developing GestureOS for Linux desktops.",
    source: {
      noteId: "n1",
      observationId: "o1",
      quote: "I am developing GestureOS for Linux desktops.",
      writtenAt: "2026-12-25T10:00:00Z",
      occurredAt: "2026-12-25T10:00:00Z",
      owner: "self",
      intent: "developing",
      status: "active",
    },
  });
  assert.equal(summary, "Developing GestureOS for Linux desktops.");
});

test("Discover never emits 3 triangle permutations from one note, and deduplicates cross-area links to 1 card", () => {
  // Failure case: 3 entities co-mentioned in ONE note -> ZERO meaningless connection cards
  const singleNoteRows = [
    obs("same-note", "2026-12-25T10:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      quote: "Worked on GestureOS using Antigravity and Codex.",
      related: ["Antigravity", "Codex"],
      paths: [["Projects", "GestureOS"]],
    }),
    obs("same-note", "2026-12-25T10:00:00Z", {
      name: "Antigravity",
      kind: "tool",
      nature: "entity",
      userRelation: "using_tool",
      quote: "Used Antigravity on GestureOS with Codex.",
      related: ["GestureOS", "Codex"],
      paths: [["Tools", "AI"]],
    }),
    obs("same-note", "2026-12-25T10:00:00Z", {
      name: "Codex",
      kind: "tool",
      nature: "entity",
      userRelation: "using_tool",
      quote: "Used Codex on GestureOS with Antigravity.",
      related: ["GestureOS", "Antigravity"],
      paths: [["Tools", "AI"]],
    }),
  ];
  const singleWorld = project(singleNoteRows, []);
  const singleDiscoveries = getPersonalDiscoveries(singleWorld, { now: NOW });
  assert.equal(
    singleDiscoveries.filter((d) => d.kind === "connection").length,
    0,
    "Co-mentioned tools in one note must not generate permutation discoveries",
  );

  // Genuine cross-area, cross-day connection between two real domains -> at most ONE canonical card
  const crossAreaRows = [
    obs("day-1", "2026-12-10T10:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      quote: "Building voice routing in GestureOS inspired by acoustic phonetics.",
      related: ["Acoustic Phonetics"],
      paths: [["Projects", "GestureOS"]],
    }),
    obs("day-2", "2026-12-20T10:00:00Z", {
      name: "Acoustic Phonetics",
      kind: "research",
      nature: "research",
      userRelation: "exploring",
      quote: "Studying acoustic phonetics to improve GestureOS Hinglish recognition.",
      related: ["GestureOS"],
      paths: [["Learning", "Linguistics"]],
    }),
  ];
  const crossWorld = project(crossAreaRows, []);
  const crossConns = getPersonalDiscoveries(crossWorld, { now: NOW }).filter(
    (d) => d.kind === "connection",
  );
  assert.equal(crossConns.length, 1, "Cross-area connection should appear once, never duplicated");
});

test("Introducing an existing project or interest is NOT a milestone and NOT an event that happened today", () => {
  assert.equal(
    isBackgroundIntroduction({
      quote: "I am developing GestureOS, an intelligent Linux desktop.",
    }),
    true,
  );
  assert.equal(
    isBackgroundIntroduction({
      quote: "Installed Debian and got the GestureOS compositor booting cleanly.",
    }),
    false,
  );

  const rows = [
    obs("intro-1", "2026-12-26T08:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "milestone", // even if model wrongly tagged intro as milestone!
      quote: "I am developing GestureOS, an intelligent Linux desktop.",
      summary: "The writer is developing GestureOS, an intelligent Linux desktop.",
      paths: [["Projects", "GestureOS"]],
    }),
    obs("intro-2", "2026-12-26T08:05:00Z", {
      name: "Rust",
      kind: "interest",
      nature: "interest",
      userRelation: "exploring",
      role: "mention",
      quote: "I'm interested in learning Rust someday.",
      paths: [["Learning", "Languages"]],
    }),
    obs("real-win", "2026-12-25T16:00:00Z", {
      name: "NEST 3.0",
      kind: "competition",
      nature: "project",
      userRelation: "pursuing",
      role: "milestone",
      progress: true,
      quote: "Shortlisted for NEST 3.0 Problem Statement 3.",
      summary: "Shortlisted for NEST 3.0 Problem Statement 3.",
      paths: [["Projects", "Competitions"]],
    }),
  ];

  const world = project(rows, []);
  const milestones = getPersonalMilestones(world, { now: NOW });
  assert.equal(milestones.length, 1);
  assert.equal(milestones[0].activityName, "NEST 3.0");

  const devs = getRecentDevelopments(world, { now: NOW, recentDays: 7 });
  assert.equal(devs.items.some((i) => i.activityName === "Rust"), false);
  assert.equal(devs.items.some((i) => i.activityName === "GestureOS"), false);
  assert.equal(devs.items.some((i) => i.activityName === "NEST 3.0"), true);
});

test("Ongoing projects, ambitions, and roles are NOT converted into finite tasks without a concrete deliverable", () => {
  const base = {
    id: "11111111-1111-4111-8111-111111111111",
    category: "Task",
    tags: [],
    created_at: NOW.toISOString(),
    event_timestamp: NOW.toISOString(),
    calendar_action: { is_actionable: false, kind: "none" },
  };

  assert.equal(
    toTask({ ...base, content: "I am developing GestureOS, an intelligent Linux desktop." }),
    null,
  );
  assert.equal(
    toTask({ ...base, content: "I am currently in my final year of B.Tech." }),
    null,
  );
  assert.equal(
    toTask({ ...base, content: "I do swing trading and monitor investments." }),
    null,
  );
  assert.equal(
    toTask({ ...base, content: "Participating in NEST 3.0." }),
    null,
  );

  // Genuine finite tasks MUST still pass through
  assert.ok(toTask({ ...base, content: "I want to build a portfolio website." }));
  assert.ok(toTask({ ...base, content: "Submit the NEST 3.0 clinical schema proposal." }));
  assert.ok(toTask({ ...base, content: "Apply to 3 companies today." }));
});

test("Meaningful Progress builds grounded before/after comparisons and never manufactures wins", () => {
  const rows = [
    obs("g1", "2026-12-18T10:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "milestone",
      progress: true,
      quote: "Installing Debian for GestureOS base.",
      summary: "Installing Debian for GestureOS base.",
      paths: [["Projects", "GestureOS"]],
    }),
    obs("g2", "2026-12-26T08:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "resolution",
      progress: true,
      quote: "Firefox finally opened through voice commands.",
      summary: "Firefox finally opened through voice commands.",
      paths: [["Projects", "GestureOS"]],
    }),
    obs("m1", "2026-12-26T08:30:00Z", {
      name: "Markets",
      kind: "investing",
      nature: "ongoing_activity",
      userRelation: "maintaining",
      role: "observation",
      attention: true,
      progress: false,
      quote: "Checked portfolio, nothing interesting.",
      summary: "Checked portfolio, nothing interesting.",
      paths: [["Finance", "Markets"]],
    }),
  ];

  const world = project(rows, []);
  const progress = getMeaningfulProgress(world, { now: NOW, recentDays: 14 });
  assert.equal(progress.length, 1);
  assert.equal(progress[0].activityName, "GestureOS");
  assert.equal(progress[0].kind, "comparison");
  assert.equal(progress[0].comparison.earlierLabel, "Last week");
  assert.equal(progress[0].comparison.nowLabel, "Today");
  assert.match(progress[0].comparison.nowText, /Firefox finally opened/i);

  // Attention-only world never manufactures fake accomplishments
  const emptyProg = getMeaningfulProgress(project([rows[2]], []), { now: NOW });
  assert.equal(emptyProg.length, 0);
});
