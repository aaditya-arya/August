const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  project,
  observations,
  reason,
  key,
  normalizeSemanticDetails,
} = require("../.test-build/universe");
const { contextFor, research } = require("../.test-build/universe-store");
function row(note, name = "Shibori", overrides = {}) {
  return observations(note, "2026-11-0" + note, [
    {
      name,
      alias: name,
      kind: "craft",
      quote: "I tried " + name,
      status: "Tried",
      owner: "self",
      intent: "explore",
      paths: [["Textiles", "Techniques"]],
      style: "notes",
      options: [],
      publicTitle: "",
      related: [],
      ...overrides,
    },
  ])[0];
}
test("semantic details preserve recurrence flexibility and never promote intention to performance", () => {
  const commitment = normalizeSemanticDetails({
    kind: "commitment",
    performed: true,
    durationMinutes: null,
    quantity: null,
    unit: "",
    recurrence: { frequency: "daily", interval: null, flexible: true, flexibilityNote: "An occasional miss is okay." },
    schedulingRequested: false,
    reminderRequested: false,
    scheduledFor: "",
    historical: false,
    certainty: "explicit",
  });
  assert.equal(commitment.performed, false);
  assert.deepEqual(commitment.recurrence, {
    frequency: "daily",
    interval: null,
    flexible: true,
    flexibilityNote: "An occasional miss is okay.",
  });
  assert.equal(normalizeSemanticDetails({
    kind: "skipped",
    performed: true,
    durationMinutes: null,
    quantity: null,
    unit: "",
    recurrence: null,
    schedulingRequested: false,
    reminderRequested: false,
    scheduledFor: "",
    historical: false,
    certainty: "explicit",
  }).performed, false);
  assert.equal(normalizeSemanticDetails({ kind: "not-a-supported-event" }), null);
});
test("A status transition keeps source history and multiple memberships without duplicating a subject", () => {
  const first = row("1"),
    second = row("2", "Shibori", {
      status: "Learning",
      paths: [["Learning", "Workshops"]],
    });
  const w = project([first, second], []);
  assert.equal(w.items.length, 1);
  assert.equal(w.groups.length, 2);
  assert.equal(w.items[0].status, "Learning");
  assert.equal(w.items[0].history.length, 2);
  assert.equal(project([first], []).items[0].status, "Tried");
  assert.equal(project([], []).groups.length, 0);
});
test("A renamed route absorbs both old and new labels, overrides survive automation and undo", () => {
  const a = row("1"),
    b = row("2", "Batik", { paths: [["Textiles", "Experiments"]] });
  const gid = key(...a.paths[0]);
  const changes = [
    { action: "rename", target: gid, value: "Experiments" },
    { action: "status", target: a.subject, value: "Paused" },
  ];
  const w = project([a, b], changes);
  assert.equal(w.groups.length, 1);
  assert.equal(w.groups[0].id, gid);
  assert.equal(w.items[0].status, "Paused");
  assert.equal(project([a, b], changes.slice(0, 1)).items[0].status, "Tried");
});
test("Later is unresolved, ignore is hidden, answers preserve the exact quote and become context", () => {
  const a = row("1", "Loom", {
    options: ["Loom|tool|Textiles/Tools", "Loom|software|Software/Recording"],
  });
  const view = (value) =>
    project([a], [{ action: "answer", target: a.id, value }]);
  assert.equal(view("later").pending.length, 1);
  assert.equal(view("later").items.length, 0);
  assert.equal(view("ignore").items.length, 0);
  const w = view("Loom | tool | Textiles/Tools");
  assert.equal(w.items[0].kind, "tool");
  assert.equal(w.items[0].history[0].quote, a.quote);
  assert.deepEqual(contextFor(w, "loom", new Set())[0].paths, [
    ["Textiles", "Tools"],
  ]);
});
test("Other owners stay separate. Move, merge, identify and relationship corrections are reversible", () => {
  const a = row("1"),
    b = row("2", "Shibori", {
      owner: "sister",
      related: ["Dye"],
      paths: [["Studio", "Ideas"]],
    });
  const w = project([a, b], []);
  assert.equal(w.items.length, 2);
  const changes = [
    {
      action: "merge",
      target: key("Studio", "Ideas"),
      value: "Textiles/Techniques",
    },
    { action: "link", target: w.links[0].id, value: "reject" },
    { action: "identify", target: a.subject, value: "Itajime" },
  ];
  const merged = project([a, b], changes);
  assert.equal(merged.groups.length, 1);
  assert.equal(merged.links.length, 0);
  assert.equal(merged.items[0].name, "Itajime");
  assert.equal(
    project(
      [a, b],
      [
        ...changes,
        { action: "split", target: b.subject, value: "Family/Interests" },
      ],
    ).groups.length,
    2,
  );
});
test("Day story validation rejects unsupported quotes and disables humour for sensitive material", () => {
  const { groundedStories } = require("../.test-build/review");
  const story = {
    id: "a",
    quote: "lost a friend",
    sensitive: true,
    playful: "joke",
    gentle: "gentle",
    factual: "fact",
  };
  const result = groundedStories(
    [story, { ...story, id: "unknown" }, { ...story, quote: "invented" }],
    [{ id: "a", content: "I lost a friend." }],
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].playful, "gentle");
});
test("Mocked provider rejects a fabricated quote", async (t) => {
  const gemini = require("../.test-build/gemini");
  t.mock.method(gemini, "getClient", () => ({
    models: {
      generateContent: async () => ({ text: JSON.stringify([row("1")]) }),
    },
  }));
  await assert.rejects(reason("Unrelated passage", []), /ungrounded/);
});
test("Mocked lookup refuses sentences and reuses cached public title evidence", async () => {
  const query = {
    select() {
      return this;
    },
    eq() {
      return this;
    },
    gt() {
      return this;
    },
    maybeSingle: () => ({ data: { evidence: [["X", "description"]] } }),
  };
  const db = { from: () => query };
  await assert.rejects(
    research(db, "user", "I wrote a journal entry!"),
    /Invalid title/,
  );
  assert.equal((await research(db, "user", "Example"))[0][1], "description");
});
