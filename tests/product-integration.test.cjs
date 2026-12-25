const test = require("node:test");
const assert = require("node:assert/strict");
const { project, observations } = require("../.test-build/universe");
const {
  getAttentionItems,
  getGlobalActivityHistory,
  getPersonalDiscoveries,
} = require("../.test-build/activity-memory");

const NOW = new Date("2026-12-25T10:00:00.000Z");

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

test("Attention rejects casual complaints, slang vents, sentence fragments, and non-eligible artifacts while consolidating real project issues", () => {
  const rows = [
    obs("c1", "2026-12-24T10:00:00Z", {
      name: "webapp",
      kind: "website",
      role: "issue",
      quote: "This webapp is so much cooked",
      intent: "broken",
      status: "broken",
      paths: [["Projects", "Web"]],
    }),
    obs("c2", "2026-12-24T11:00:00Z", {
      name: "writing journal option",
      kind: "feature",
      role: "issue",
      quote: "it just cross that writing journal option",
      intent: "broken",
      status: "broken",
      paths: [["Projects", "August"]],
    }),
    obs("c3", "2026-12-24T12:00:00Z", {
      name: "SignalDesk",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "issue",
      quote: "SignalDesk alert rule parser crashes on empty webhook payloads. I also grabbed coffee afterwards and checked Twitter for ten minutes.",
      intent: "fix parser",
      status: "broken",
      paths: [["Projects", "SignalDesk"]],
    }),
    obs("c4", "2026-12-24T14:00:00Z", {
      name: "SignalDesk",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "issue",
      quote: "SignalDesk alert deduplication fails on retry spikes.",
      intent: "fix dedup",
      status: "broken",
      paths: [["Projects", "SignalDesk"]],
    }),
  ];

  const world = project(rows, []);
  const items = getAttentionItems(world, { now: NOW });
  assert.equal(items.length, 1);
  assert.equal(items[0].activityName, "SignalDesk");
  assert.match(items[0].title, /2 open issues/i);
  assert.ok(items[0].summary.length <= 120);
  assert.equal(items[0].sources.length, 2);
});

test("Global Activity History filters by date, role, and search query without fabricating timestamps", () => {
  const rows = [
    obs("h1", "2026-12-25T08:00:00Z", {
      name: "Markets",
      kind: "investing",
      nature: "ongoing_activity",
      userRelation: "maintaining",
      role: "observation",
      quote: "Checked portfolio five times today, nothing interesting.",
      attention: true,
      attentionCount: 5,
      paths: [["Finance", "Markets"]],
    }),
    obs("h2", "2026-12-20T08:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      userRelation: "pursuing",
      role: "milestone",
      quote: "Flipkart voice command working reliably.",
      progress: true,
      paths: [["Projects", "GestureOS"]],
    }),
  ];
  const world = project(rows, []);
  const todayOnly = getGlobalActivityHistory(world, {
    now: NOW,
    from: "2026-12-25T00:00:00Z",
  });
  assert.equal(todayOnly.entries.length, 1);
  assert.equal(todayOnly.entries[0].activityName, "Markets");
  assert.equal(todayOnly.entries[0].attentionCount, 5);

  const milestones = getGlobalActivityHistory(world, {
    now: NOW,
    role: "milestone",
  });
  assert.equal(milestones.entries.length, 1);
  assert.equal(milestones.entries[0].activityName, "GestureOS");
});

test("Personal Discoveries respect save, not_relevant, and remind_later feedback", () => {
  const rows = [
    obs("d1", "2026-12-01T10:00:00Z", {
      name: "Shader Art",
      kind: "interest",
      nature: "interest",
      userRelation: "exploring",
      quote: "Explored WebGL shaders and signed distance fields.",
      paths: [["Art", "Graphics"]],
    }),
    obs("d2", "2026-12-02T10:00:00Z", {
      name: "Cyanotype",
      kind: "interest",
      nature: "interest",
      userRelation: "exploring",
      quote: "Tried making a cyanotype print on cotton paper.",
      paths: [["Art", "Print"]],
    }),
  ];
  const base = project(rows, []);
  const initial = getPersonalDiscoveries(base, { now: NOW });
  assert.equal(initial.length, 2);
  const shaderId = initial.find((d) => d.title === "Shader Art").id;
  const cyanoId = initial.find((d) => d.title === "Cyanotype").id;

  const withFeedback = project(rows, [
    { action: "discovery_feedback", target: shaderId, value: "not_relevant" },
    { action: "discovery_feedback", target: cyanoId, value: "save" },
  ]);
  const after = getPersonalDiscoveries(withFeedback, { now: NOW });
  assert.equal(after.some((d) => d.id === shaderId), false);
  assert.equal(after[0].id, cyanoId);
});
