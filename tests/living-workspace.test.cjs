const test = require("node:test");
const assert = require("node:assert/strict");
const { observations, project, sanitizeWorkspaceSections } = require("../.test-build/universe");
const { buildActivities, getActivityDetail } = require("../.test-build/activity-memory");

function makeFact(overrides) {
  return {
    name: "GestureOS",
    kind: "project",
    alias: "",
    quote: "Developing GestureOS, an intelligent Linux desktop.",
    owner: "self",
    intent: "developing",
    status: "Active",
    paths: [["Projects", "GestureOS"]],
    options: [],
    publicTitle: "",
    related: [],
    style: "notes",
    nature: "project",
    userRelation: "pursuing",
    isStandaloneActivity: true,
    summary: "Developing GestureOS, an intelligent Linux desktop.",
    role: "mention",
    attention: true,
    progress: false,
    outcome: false,
    ...overrides,
  };
}

test("workspace_sections are sanitized, projected onto ActivityRecord, and survive subsequent updates", () => {
  const obs = observations("n1", "2026-12-25T12:00:00.000Z", [makeFact()]);
  const subjectId = obs[0].subject;

  const rawSections = [
    {
      id: "sec-decisions",
      title: "Decisions",
      kind: "decisions",
      items: [{ id: "d1", text: "Switched to a local language model.", done: false }],
    },
    {
      id: "sec-resources",
      title: "Resources",
      kind: "resources",
      resources: [
        { id: "r1", label: "GitHub Repo", url: "https://github.com/example/gestureos" },
        { id: "r2", label: "Bad Link", url: "javascript:alert(1)" },
      ],
    },
    {
      id: "custom-notes",
      title: "Architecture notes",
      kind: "notes",
      body: "Debian XFCE + offline voice routing.",
    },
    {
      id: "invalid",
      title: "Ignored",
      kind: "bogus",
    },
  ];

  const clean = sanitizeWorkspaceSections(rawSections);
  assert.equal(clean.length, 3);
  assert.equal(clean[1].resources[0].url, "https://github.com/example/gestureos");
  assert.equal(clean[1].resources[1].url, undefined, "Unsafe non-HTTP URLs must be stripped");

  const world = project(obs, [
    { action: "description", target: subjectId, value: "Your intelligent Linux desktop project." },
    { action: "workspace_sections", target: subjectId, value: JSON.stringify(clean) },
  ]);

  const detail = getActivityDetail(world, subjectId, { now: new Date("2026-12-27T12:00:00.000Z") });
  assert.ok(detail);
  assert.equal(detail.activity.description, "Your intelligent Linux desktop project.");
  assert.equal(detail.activity.workspaceSections.length, 3);
  assert.equal(detail.activity.workspaceSections[0].items[0].text, "Switched to a local language model.");
  assert.equal(detail.activity.workspaceSections[2].body, "Debian XFCE + offline voice routing.");
});

test("pure education background bio (B.Tech final year) stays in Universe instead of Active workspaces", () => {
  const obs = observations("n1", "2026-12-25T12:00:00.000Z", [
    makeFact({
      name: "B.Tech final year",
      kind: "education",
      quote: "I am currently in my final year of B.Tech.",
      summary: "Currently in your final year of B.Tech.",
      nature: "ongoing_activity",
      userRelation: "pursuing",
    }),
    makeFact({
      name: "GestureOS",
      kind: "project",
      quote: "Developing GestureOS, an intelligent Linux desktop.",
      summary: "Developing GestureOS, an intelligent Linux desktop.",
      nature: "project",
      userRelation: "pursuing",
    }),
  ]);

  const world = project(obs, []);
  const activities = buildActivities(world, { now: new Date("2026-12-27T12:00:00.000Z") });

  const btech = activities.find((a) => a.name === "B.Tech final year");
  const gesture = activities.find((a) => a.name === "GestureOS");
  assert.ok(btech);
  assert.ok(gesture);
  assert.equal(btech.eligibility.eligible, false, "Education bio should stay in Universe");
  assert.equal(btech.eligibility.tier, "universe_only");
  assert.equal(gesture.eligibility.eligible, true, "Real project stays eligible");

  // Explicit user pin still takes precedence!
  const pinnedWorld = project(obs, [{ action: "pin", target: btech.id, value: "pin" }]);
  const pinnedActivities = buildActivities(pinnedWorld, { now: new Date("2026-12-27T12:00:00.000Z") });
  const pinnedBtech = pinnedActivities.find((a) => a.name === "B.Tech final year");
  assert.equal(pinnedBtech.eligibility.eligible, true);
  assert.equal(pinnedBtech.eligibility.tier, "pinned");
});
