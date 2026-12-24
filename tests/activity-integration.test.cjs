const test = require("node:test");
const assert = require("node:assert/strict");
const { project, observations } = require("../.test-build/universe");
const {
  buildActivities,
  buildResumeContext,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
  getForgottenIntentions,
  getEvolutionOverview,
  getChangesSince,
} = require("../.test-build/activity-memory");

const NOW = new Date("2026-12-24T13:00:00.000Z");

function obs(note, at, fact) {
  return observations(note, at, [
    {
      name: "Item",
      kind: "note",
      alias: "",
      quote: "source quote",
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

test("Phase 3: Older observations never overwrite newer states, and deleting a source updates derived memory", () => {
  const newer = obs("n-new", "2026-12-20T10:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    role: "resolution",
    quote: "Fixed crash on boot.",
    intent: "fixed crash",
    status: "Booting cleanly",
    progress: true,
    paths: [["Projects", "GestureOS"]],
  });
  const older = obs("n-old", "2026-12-01T10:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    role: "issue",
    quote: "Crashes on boot.",
    intent: "boot crash",
    status: "Crashing",
    paths: [["Projects", "GestureOS"]],
  });

  // Intentionally pass older AFTER newer to verify chronological protection
  const world = project([newer, older], []);
  const gesture = buildActivities(world, { now: NOW })[0];
  assert.equal(gesture.history[0].status, "Crashing");
  assert.equal(gesture.history[1].status, "Booting cleanly");
  assert.equal(gesture.unresolvedIssues.length, 0);

  // Simulate deleting n-new source note
  const afterDelete = project([older], []);
  const gestureAfter = buildActivities(afterDelete, { now: NOW })[0];
  assert.equal(gestureAfter.unresolvedIssues.length, 1);
  assert.equal(gestureAfter.currentState, "Crashing");
});

test("Phase 3: Legacy observations without new optional fields remain useful", () => {
  const legacyRow = {
    id: "legacy-1",
    subject: "legacy-sub-1",
    note: "note-legacy",
    at: "2026-12-15T10:00:00Z",
    name: "Finch",
    kind: "project",
    alias: "Finch",
    quote: "Implemented offline mode in Finch.",
    owner: "self",
    intent: "implemented offline mode",
    status: "In progress",
    paths: [["Projects", "Finch"]],
    options: [],
    publicTitle: "",
    related: [],
    style: "notes",
  };
  const world = project([legacyRow], []);
  const acts = buildActivities(world, { now: NOW });
  assert.equal(acts.length, 1);
  assert.equal(acts[0].name, "Finch");
  assert.equal(acts[0].nature, "project");
  assert.equal(acts[0].signals.progressEvents, 1);
  const resume = buildResumeContext(world, acts[0].id, { now: NOW });
  assert.equal(resume.plannedNext.status, "unspecified");
  assert.ok(resume.sources.length === 1);
});

test("Phase 4: 90-day synthetic history reopen views stay fast, accurate, and resist portfolio spam", () => {
  const rows = [];
  // 60 daily portfolio checks (attention only, zero progress)
  for (let d = 1; d <= 60; d++) {
    const dt = new Date(NOW.getTime() - d * 86400000).toISOString();
    rows.push(
      obs(`port-${d}`, dt, {
        name: "Portfolio",
        kind: "investing",
        nature: "ongoing_activity",
        quote: "Checked my portfolio again.",
        intent: "check",
        status: "Checked",
        attention: true,
        progress: false,
        paths: [["Finance", "Investing"]],
      }),
    );
  }
  // Important commitment untouched for 15 days
  rows.push(
    obs("commit-1", new Date(NOW.getTime() - 15 * 86400000).toISOString(), {
      name: "Submit tax documents",
      kind: "task",
      nature: "finite_task",
      quote: "Need to submit tax documents soon.",
      intent: "submit docs",
      status: "Open",
      futureIntention: "Upload PDFs to portal",
      paths: [["Finance", "Taxes"]],
    }),
  );
  // Deliberately paused project
  rows.push(
    obs("paused-1", new Date(NOW.getTime() - 20 * 86400000).toISOString(), {
      name: "PodcastIdea",
      kind: "project",
      nature: "project",
      quote: "Pausing podcast idea until next quarter.",
      intent: "pause",
      status: "Paused",
      futureIntention: "Buy mic",
      paths: [["Projects", "Audio"]],
    }),
  );
  // Recent real milestone
  rows.push(
    obs("mile-1", new Date(NOW.getTime() - 2 * 86400000).toISOString(), {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      role: "milestone",
      quote: "Flipkart voice command working reliably.",
      intent: "shipped command",
      status: "Working",
      progress: true,
      progressSummary: "Flipkart command working",
      paths: [["Projects", "GestureOS"]],
    }),
  );

  const world0 = project(rows, []);
  const pausedId = world0.items.find((i) => i.name === "PodcastIdea").id;
  const changes = [{ action: "pause", target: pausedId, value: "pause" }];
  const world = project(rows, changes);

  const t0 = performance.now();
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  const devs = getRecentDevelopments(world, { now: NOW, recentDays: 14 });
  const forgotten = getForgottenIntentions(world, { now: NOW, forgottenAfterDays: 7 });
  const evo = getEvolutionOverview(world, { now: NOW });
  const since = getChangesSince(world, new Date(NOW.getTime() - 5 * 86400000).toISOString(), { now: NOW });
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 250, `Expected reopen retrieval <250ms, got ${elapsedMs.toFixed(1)}ms`);
  // Important milestone and commitment are discoverable
  assert.ok(snap.activeActivities.some((a) => a.name === "GestureOS"));
  assert.ok(snap.activeActivities.some((a) => a.name === "Submit tax documents"));
  // Repeated portfolio checks do not create milestones or dominate developments
  assert.equal(devs.counts.milestones, 1);
  assert.ok(devs.counts.zeroProgressAttempts >= 1);
  // Paused project stays out of forgotten intentions
  assert.equal(forgotten.some((f) => f.name === "PodcastIdea"), false);
  assert.ok(forgotten.some((f) => f.name === "Submit tax documents"));
  // Dismissing removes it cleanly
  const taxForgotten = forgotten.find((f) => f.name === "Submit tax documents");
  const worldDismissed = project(rows, [
    ...changes,
    { action: "dismiss_suggestion", target: taxForgotten.id, value: "dismissed" },
  ]);
  assert.equal(
    getForgottenIntentions(worldDismissed, { now: NOW, forgottenAfterDays: 7 }).some(
      (f) => f.name === "Submit tax documents",
    ),
    false,
  );
  // Since timestamp captures recent milestone + recent portfolio checks
  assert.ok(since.updatedActivities.some((u) => u.name === "GestureOS" && u.newMilestones === 1));
  assert.ok(evo.totalTracked >= 4);
});

test("Phase 5: Save -> retrieve -> correct -> undo -> resume cycle stays reversible", () => {
  const row = obs("cyc-1", "2026-12-10T10:00:00Z", {
    name: "GestureOS",
    kind: "project",
    nature: "project",
    quote: "Started GestureOS prototype.",
    intent: "start",
    status: "Prototype",
    paths: [["Projects", "GestureOS"]],
  });
  const base = project([row], []);
  const id = base.items[0].id;
  const applied = [
    { id: "c1", action: "status", target: id, value: "Paused by user" },
    { id: "c2", action: "pause", target: id, value: "pause" },
  ];
  const corrected = project([row], applied);
  assert.equal(buildActivities(corrected, { now: NOW })[0].lifecycle, "paused");
  assert.equal(buildActivities(corrected, { now: NOW })[0].currentState, "Paused by user");

  // Undo last change (c2) restores active lifecycle while keeping c1 status correction
  const undone = project([row], applied.slice(0, -1));
  assert.equal(buildActivities(undone, { now: NOW })[0].lifecycle, "active");
  assert.equal(buildActivities(undone, { now: NOW })[0].currentState, "Paused by user");
});
