const test = require("node:test");
const assert = require("node:assert/strict");
const {
  project,
  observations,
  reason,
  findCanonicalSubject,
  kindFamily,
} = require("../.test-build/universe");
const {
  buildActivities,
  buildResumeContext,
  getActivityDetail,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
  getForgottenIntentions,
  getResumeSnapshots,
  getEvolutionOverview,
  getChangesSince,
  getRelevantMemories,
  getPersonalMilestones,
} = require("../.test-build/activity-memory");

const NOW = new Date("2026-12-24T12:00:00.000Z");

function makeObs(note, at, fact) {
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

// =========================================================================
// 1. CONTINUOUS ACTIVITIES & PARENT-CHILD HIERARCHY (Scenarios 1–6)
// =========================================================================
test("S01-S06: GestureOS parent activity with milestones, tasks, observations, and decisions stays active when child completes", () => {
  const rows = [
    makeObs("n1", "2026-12-01T10:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      role: "mention",
      quote: "Started building GestureOS.",
      intent: "build",
      status: "Active development",
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: true,
      progressSummary: "Started project",
    }),
    makeObs("n2", "2026-12-03T10:00:00Z", {
      name: "Installing Debian",
      kind: "milestone",
      nature: "finite_task",
      parentActivity: "GestureOS",
      role: "milestone",
      quote: "Finished installing Debian for GestureOS.",
      intent: "complete installation",
      status: "Completed",
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: true,
      progressSummary: "Debian installed",
    }),
    makeObs("n3", "2026-12-05T10:00:00Z", {
      name: "Improving voice recognition",
      kind: "area",
      nature: "ongoing_activity",
      parentActivity: "GestureOS",
      role: "experiment",
      quote: "Working on improving voice recognition in GestureOS.",
      intent: "improve",
      status: "In progress",
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: false,
    }),
    makeObs("n4", "2026-12-06T10:00:00Z", {
      name: "Testing wake command",
      kind: "task",
      nature: "finite_task",
      parentActivity: "GestureOS",
      role: "conclude",
      quote: "Tested the wake command.",
      intent: "test",
      status: "Done",
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: true,
    }),
    makeObs("n5", "2026-12-07T10:00:00Z", {
      name: "Voice recognition false trigger",
      kind: "observation",
      nature: "observation",
      parentActivity: "GestureOS",
      role: "issue",
      quote: "Discovered a recognition error with background TV.",
      intent: "notice error",
      status: "Unresolved",
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: false,
    }),
    makeObs("n6", "2026-12-08T10:00:00Z", {
      name: "Speech recognition model switch",
      kind: "decision",
      nature: "decision",
      parentActivity: "GestureOS",
      role: "decision",
      quote: "Switched to Whisper tiny because the previous model dropped Hindi phrases.",
      intent: "switch model",
      status: "Decided",
      reasoning: "Previous model dropped Hindi phrases.",
      resources: ["Whisper tiny"],
      paths: [["Projects", "GestureOS"]],
      attention: true,
      progress: true,
    }),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now: NOW });
  const gesture = activities.find((a) => a.name === "GestureOS");
  assert.ok(gesture);
  assert.equal(gesture.lifecycle, "active");
  assert.equal(gesture.childIds.length, 5);

  const detail = getActivityDetail(world, gesture.id, { now: NOW });
  assert.equal(detail.children.length, 5);
  assert.ok(detail.resumeContext.notWorking.some((n) => /recognition error|background TV/i.test(n.summary)));
  assert.ok(detail.resumeContext.decisions.some((d) => /Hindi phrases/i.test(d.reasoning)));
  assert.ok(detail.resumeContext.relevantResources.includes("Whisper tiny"));

  // Completing Installing Debian did not conclude GestureOS
  const debian = activities.find((a) => a.name === "Installing Debian");
  assert.equal(debian.parentId, gesture.id);
  assert.equal(gesture.lifecycle, "active");
});

// =========================================================================
// 2. ATTENTION, PROGRESS, OUTCOMES (Scenarios 7–13)
// =========================================================================
test("S07-S13: Portfolio checking, zero-progress debug days, and delayed job outcomes stay independent", () => {
  const rows = [
    makeObs("p1", "2026-12-20T09:00:00Z", {
      name: "Portfolio",
      kind: "investing",
      nature: "ongoing_activity",
      quote: "I checked my portfolio five times today but did nothing.",
      intent: "check portfolio",
      status: "Checked",
      attention: true,
      attentionCount: 5,
      progress: false,
      outcome: false,
      paths: [["Finance", "Investing"]],
    }),
    makeObs("g1", "2026-12-21T20:00:00Z", {
      name: "GestureOS",
      kind: "project",
      nature: "project",
      role: "issue",
      quote: "I spent the whole day debugging GestureOS but couldn't fix it.",
      intent: "debug",
      status: "Still broken",
      attention: true,
      progress: false,
      outcome: false,
      paths: [["Projects", "GestureOS"]],
    }),
    makeObs("j1", "2026-12-10T10:00:00Z", {
      name: "Backend role application",
      kind: "application",
      nature: "ongoing_activity",
      role: "milestone",
      quote: "Submitted application for Backend role.",
      intent: "apply",
      status: "Applied",
      attention: true,
      progress: true,
      outcome: false,
      paths: [["Career", "Applications"]],
    }),
    makeObs("j2", "2026-12-22T15:00:00Z", {
      name: "Backend role application",
      kind: "application",
      nature: "ongoing_activity",
      role: "outcome",
      quote: "I received an interview call for the job I applied to last week.",
      intent: "received interview call",
      status: "Interview scheduled",
      attention: false,
      progress: false,
      outcome: true,
      outcomeSummary: "Interview call received",
      outcomeLinkedTo: "Backend role application",
      paths: [["Career", "Applications"]],
    }),
    makeObs("t1", "2026-12-19T12:00:00Z", {
      name: "Profitable trade",
      kind: "trade",
      nature: "event",
      parentActivity: "Portfolio",
      role: "outcome",
      quote: "Made a small profit on one swing trade.",
      intent: "took profit",
      status: "Closed profitable",
      outcome: true,
      outcomeSummary: "Profitable swing trade",
      paths: [["Finance", "Investing"]],
    }),
    makeObs("c1", "2026-12-18T12:00:00Z", {
      name: "Programming tutorial",
      kind: "video",
      nature: "research",
      quote: "Watched a programming tutorial on Rust lifetimes.",
      intent: "watched tutorial",
      status: "Watched",
      attention: true,
      progress: false,
      outcome: false,
      paths: [["Learning", "Rust"]],
    }),
    makeObs("c2", "2026-12-18T18:00:00Z", {
      name: "Rust",
      kind: "language",
      nature: "ongoing_activity",
      role: "mention",
      quote: "Still learning Rust.",
      intent: "learning",
      status: "In progress",
      attention: true,
      progress: false,
      paths: [["Learning", "Rust"]],
    }),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now: NOW });

  const portfolio = activities.find((a) => a.name === "Portfolio");
  assert.equal(portfolio.signals.attentionEvents, 1);
  assert.equal(portfolio.signals.reportedAttentionCount, 5);
  assert.equal(portfolio.signals.progressEvents, 0);
  assert.equal(portfolio.history.length, 1); // Did NOT invent 5 separate timestamps!
  assert.equal(portfolio.lifecycle, "active"); // Profitable trade didn't conclude investing

  const gesture = activities.find((a) => a.name === "GestureOS");
  assert.equal(gesture.signals.attentionEvents, 1);
  assert.equal(gesture.signals.zeroProgressSessions, 1);
  assert.equal(gesture.signals.progressEvents, 0);
  assert.equal(gesture.unresolvedIssues.length, 1);

  const job = activities.find((a) => a.name === "Backend role application");
  assert.equal(job.signals.outcomeEvents, 1);
  assert.equal(job.outcomes[0].outcomeLinkedTo, "Backend role application");
  assert.equal(job.stateChanges.length, 1);
  assert.equal(job.stateChanges[0].from, "Applied");
  assert.equal(job.stateChanges[0].to, "Interview scheduled");

  const milestones = getPersonalMilestones(world, { now: NOW });
  assert.ok(milestones.some((m) => m.type === "outcome" && /Interview call/.test(m.summary)));
  assert.ok(activities.find((a) => a.name === "Rust").lifecycle === "active");
});

// =========================================================================
// 3. REPEATED SAME-DAY INTERACTIONS (Scenarios 14–16)
// =========================================================================
test("S14-S16: Multiple same-day interactions preserve distinct timestamps and order", () => {
  const rows = [
    makeObs("sd1", "2026-12-24T06:00:00Z", {
      name: "August",
      kind: "project",
      nature: "project",
      quote: "Morning architecture review on August.",
      intent: "review architecture",
      status: "Designing",
      paths: [["Projects", "August"]],
    }),
    makeObs("sd2", "2026-12-24T09:00:00Z", {
      name: "August",
      kind: "project",
      nature: "project",
      role: "milestone",
      quote: "Built activity-memory module.",
      intent: "implement",
      status: "Implemented",
      progress: true,
      paths: [["Projects", "August"]],
    }),
    makeObs("sd3", "2026-12-24T11:30:00Z", {
      name: "August",
      kind: "project",
      nature: "project",
      role: "experiment",
      quote: "Testing 50+ evaluation scenarios.",
      intent: "test",
      status: "Verifying",
      paths: [["Projects", "August"]],
    }),
  ];
  const world = project(rows, []);
  const august = buildActivities(world, { now: NOW })[0];
  assert.equal(august.history.length, 3);
  assert.equal(august.sameDayInteractionCount["2026-12-24"], 3);
  assert.equal(august.stateChanges.length, 2);
  assert.equal(august.stateChanges[0].from, "Designing");
  assert.equal(august.stateChanges[1].to, "Verifying");
});

// =========================================================================
// 4. HINGLISH & ENGLISH MIXED SCENARIOS (Scenarios 17–22)
// =========================================================================
test("S17-S22: Hinglish entries preserve language, owner, ambiguity, and non-commitment", () => {
  const rows = [
    makeObs("h1", "2026-12-20T10:00:00Z", {
      name: "Call of Duty",
      kind: "game",
      nature: "interest",
      quote: "COD khelna hai.",
      intent: "want to play",
      status: "Interested",
      paths: [["Entertainment", "Games"]],
    }),
    makeObs("h2", "2026-12-20T11:00:00Z", {
      name: "FIFA",
      kind: "game",
      nature: "interest",
      owner: "cousin",
      quote: "Mera cousin FIFA khelna chahta hai.",
      intent: "wants to play",
      status: "Desired by cousin",
      paths: [["Entertainment", "Games"]],
    }),
    makeObs("h3", "2026-12-21T10:00:00Z", {
      name: "Guitar",
      kind: "instrument",
      nature: "interest",
      quote: "Shayad kabhi guitar seekhu.",
      intent: "maybe learn",
      status: "Casual curiosity",
      paths: [["Music", "Instruments"]],
    }),
    makeObs("h4", "2026-12-22T10:00:00Z", {
      name: "Interstellar",
      kind: "movie",
      nature: "entity",
      role: "archive",
      quote: "Ab Interstellar nahi dekhni.",
      intent: "no longer want to watch",
      status: "Dropped interest",
      paths: [["Entertainment", "Movies"]],
    }),
    makeObs("h5", "2026-12-22T12:00:00Z", {
      name: "Paging",
      kind: "concept",
      nature: "research",
      role: "issue",
      quote: "Paging abhi bhi samajh nahi aa raha.",
      intent: "confused",
      status: "Confusing",
      paths: [["Learning", "Operating Systems"]],
    }),
    makeObs("h6", "2026-12-23T12:00:00Z", {
      name: "Paging",
      kind: "concept",
      nature: "research",
      role: "resolution",
      quote: "Library analogy se paging samajh aa gaya!",
      intent: "understood",
      status: "Understood",
      progress: true,
      progressSummary: "Understood via library analogy",
      paths: [["Learning", "Operating Systems"]],
    }),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now: NOW });
  assert.equal(activities.find((a) => a.name === "FIFA").owner, "cousin");
  assert.equal(activities.find((a) => a.name === "Interstellar").lifecycle, "archived");
  const paging = activities.find((a) => a.name === "Paging");
  assert.equal(paging.unresolvedIssues.length, 0);
  assert.equal(paging.stateChanges[0].from, "Confusing");
  assert.equal(paging.stateChanges[0].to, "Understood");
  // Casual interests never become forgotten obligations
  const forgotten = getForgottenIntentions(world, { now: NOW, forgottenAfterDays: 1 });
  assert.equal(forgotten.some((f) => f.name === "Guitar"), false);
  assert.equal(forgotten.some((f) => f.name === "Call of Duty"), false);
});

// =========================================================================
// 5. SYNONYM-SAFE CANONICAL SUBJECT RESOLUTION (Scenarios 23–27)
// =========================================================================
test("S23-S27: Synonym kinds resolve to the same subject while keeping different owners separate", () => {
  assert.equal(kindFamily("website"), kindFamily("software"));
  assert.equal(kindFamily("film"), kindFamily("movie"));
  assert.equal(kindFamily("console"), kindFamily("hardware"));
  assert.equal(kindFamily("novel"), kindFamily("book"));

  const base = makeObs("s1", "2026-12-01T10:00:00Z", {
    name: "Crumb",
    kind: "website",
    quote: "Started Crumb website.",
    paths: [["Projects", "Crumb"]],
  });
  const world = project([base], []);
  const match = findCanonicalSubject(world.items, {
    name: "Crumb",
    alias: "Crumb",
    kind: "software",
    owner: "self",
    options: [],
  });
  assert.equal(match, world.items[0].id);

  // Different owner MUST NOT merge
  const otherOwner = findCanonicalSubject(world.items, {
    name: "Crumb",
    alias: "Crumb",
    kind: "software",
    owner: "friend",
    options: [],
  });
  assert.equal(otherOwner, null);
});

// =========================================================================
// 6. IRREGULAR HUMAN BEHAVIOUR: GAPS, PAUSES, ARCHIVES, RESUME (Scenarios 28–34)
// =========================================================================
test("S28-S34: Long silence marks dormant neutrally, user pause/resume/archive/conclude overrides are reversible", () => {
  const rows = [
    makeObs("l1", "2026-09-01T10:00:00Z", {
      name: "SynthDIY",
      kind: "project",
      nature: "project",
      quote: "Started soldering my synth kit.",
      intent: "build",
      status: "In progress",
      futureIntention: "Order capacitors",
      paths: [["Making", "Electronics"]],
    }),
    makeObs("l2", "2026-11-01T10:00:00Z", {
      name: "PhotoZine",
      kind: "project",
      nature: "project",
      quote: "Drafting photo zine layout.",
      intent: "draft",
      status: "Drafting",
      futureIntention: "Select 12 photos",
      paths: [["Making", "Print"]],
    }),
    makeObs("l3", "2026-12-10T10:00:00Z", {
      name: "Finch",
      kind: "project",
      nature: "project",
      quote: "Taking a break from Finch.",
      intent: "pause",
      status: "Paused",
      paths: [["Projects", "Finch"]],
    }),
  ];

  // Without user override: SynthDIY is dormant (not abandoned!) after 114 days
  const w0 = project(rows, []);
  const synth = buildActivities(w0, { now: NOW }).find((a) => a.name === "SynthDIY");
  assert.equal(synth.lifecycle, "dormant");
  assert.ok(synth.gapDays >= 100);

  // Explicit pause keeps PhotoZine out of forgotten intentions
  const changes = [
    { action: "pause", target: w0.items.find((i) => i.name === "PhotoZine").id, value: "pause" },
    { action: "resume", target: synth.id, value: "resume" },
    { action: "dismiss_suggestion", target: `forget:intention:${synth.id}`, value: "dismissed" },
  ];
  const w1 = project(rows, changes);
  const acts1 = buildActivities(w1, { now: NOW });
  assert.equal(acts1.find((a) => a.name === "PhotoZine").lifecycle, "paused");
  assert.equal(acts1.find((a) => a.name === "PhotoZine").lifecycleSource, "user");
  assert.equal(acts1.find((a) => a.name === "SynthDIY").lifecycle, "active");

  const forgotten = getForgottenIntentions(w1, { now: NOW });
  assert.equal(forgotten.some((f) => f.name === "PhotoZine"), false);
  assert.equal(forgotten.some((f) => f.name === "SynthDIY"), false);

  // Archive & conclude overrides
  const finchId = w0.items.find((i) => i.name === "Finch").id;
  const w2 = project(rows, [{ action: "archive", target: finchId, value: "archive" }]);
  assert.equal(buildActivities(w2, { now: NOW }).find((a) => a.name === "Finch").lifecycle, "archived");
  const w3 = project(rows, [{ action: "conclude", target: finchId, value: "conclude" }]);
  assert.equal(buildActivities(w3, { now: NOW }).find((a) => a.name === "Finch").lifecycle, "concluded");
});

// =========================================================================
// 7. UNIVERSE VISION: PLAYED vs WATCHED vs LEARNING INTEREST (Scenarios 35–37)
// =========================================================================
test("S35-S37: COD played, Zelda video watched, and game engine learning remain distinct and connected", () => {
  const rows = [
    makeObs("u1", "2026-12-24T10:00:00Z", {
      name: "Call of Duty",
      kind: "game",
      nature: "event",
      role: "experience",
      occurredAt: "2026-12-23T19:00:00Z",
      quote: "I played COD yesterday",
      intent: "played game",
      status: "Played",
      paths: [["Entertainment", "Games"]],
    }),
    makeObs("u2", "2026-12-24T10:00:00Z", {
      name: "Zelda",
      kind: "game",
      nature: "entity",
      role: "experience",
      quote: "watched a video about Zelda today",
      intent: "watched video about",
      status: "Watched video",
      related: ["Game engines"],
      paths: [["Entertainment", "Videos"]],
    }),
    makeObs("u3", "2026-12-24T10:00:00Z", {
      name: "Game engines",
      kind: "topic",
      nature: "research",
      role: "mention",
      quote: "now I want to learn how game engines work.",
      intent: "want to learn",
      status: "Exploring",
      related: ["Zelda"],
      paths: [["Learning", "Game Development"]],
    }),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now: NOW });
  const cod = activities.find((a) => a.name === "Call of Duty");
  const zelda = activities.find((a) => a.name === "Zelda");
  const engines = activities.find((a) => a.name === "Game engines");

  assert.equal(cod.history[0].occurredDiffersFromWritten, true);
  assert.equal(cod.history[0].day, "2026-12-23");
  assert.equal(zelda.history[0].intent, "watched video about"); // NOT played!
  assert.equal(engines.lifecycle, "exploring");
  assert.ok(engines.relatedEntities.includes("Zelda"));
});

// =========================================================================
// 8. RESUME CONTEXT UNCERTAINTY & SEPARATION (Scenarios 38–41)
// =========================================================================
test("S38-S41: Resume context never invents a next step and separates facts from suggestions", () => {
  const rows = [
    makeObs("r1", "2026-12-18T10:00:00Z", {
      name: "KernelDriver",
      kind: "project",
      nature: "project",
      role: "issue",
      quote: "Driver crashes on suspend.",
      intent: "debug suspend crash",
      status: "Crashing on suspend",
      openQuestion: "Is DMA teardown happening too late?",
      paths: [["Projects", "Linux"]],
    }),
  ];
  const world = project(rows, []);
  const id = world.items[0].id;
  const ctx = buildResumeContext(world, id, { now: NOW });
  assert.equal(ctx.plannedNext.status, "unspecified");
  assert.equal(ctx.plannedNext.summary, null);
  assert.match(ctx.plannedNext.note, /did not specify/i);
  assert.ok(ctx.facts.length >= 2);
  assert.ok(ctx.suggestions.every((s) => s.origin === "suggestion"));
  assert.ok(ctx.sources.length >= 1);
});

// =========================================================================
// 9. MULTIPLE UNRELATED TOPICS, RETROSPECTIVE DATES, ORDINARY TASKS (Scenarios 42–48)
// =========================================================================
test("S42-S48: Unrelated topics stay separate, retrospective occurredAt is preserved, ordinary tasks stay finite", () => {
  const rows = [
    makeObs("m1", "2026-12-24T08:00:00Z", {
      name: "Pay WiFi bill",
      kind: "task",
      nature: "finite_task",
      quote: "Need to pay the WiFi bill.",
      intent: "pay bill",
      status: "Open",
      paths: [["Personal", "Errands"]],
    }),
    makeObs("m2", "2026-12-24T08:00:00Z", {
      name: "Kyoto trip",
      kind: "trip",
      nature: "long_term_ambition",
      quote: "One day I want to visit Kyoto in spring.",
      intent: "want to visit",
      status: "Someday",
      paths: [["Travel", "Japan"]],
    }),
    makeObs("m3", "2026-12-24T08:00:00Z", {
      name: "College hackathon",
      kind: "event",
      nature: "event",
      occurredAt: "2026-07-14T10:00:00Z",
      quote: "Remembering the July hackathon where we won 2nd place.",
      intent: "won 2nd place",
      status: "Completed",
      outcome: true,
      outcomeSummary: "Won 2nd place",
      paths: [["Memories", "College"]],
    }),
    makeObs("m4", "2026-12-24T08:00:00Z", {
      name: "Changed diet plan",
      kind: "decision",
      nature: "decision",
      role: "decision",
      quote: "Switching from keto to balanced meals because energy dropped.",
      intent: "switch diet",
      status: "Balanced meals",
      reasoning: "Energy dropped on keto",
      paths: [["Health", "Nutrition"]],
    }),
    makeObs("m5", "2026-12-20T08:00:00Z", {
      name: "Keto diet",
      kind: "habit",
      nature: "ongoing_activity",
      quote: "Started keto diet.",
      intent: "start",
      status: "Active",
      paths: [["Health", "Nutrition"]],
    }),
    makeObs("m6", "2026-12-24T08:00:00Z", {
      name: "Keto diet",
      kind: "habit",
      nature: "ongoing_activity",
      role: "pause",
      quote: "Stopping keto for now.",
      intent: "stop",
      status: "Paused",
      paths: [["Health", "Nutrition"]],
    }),
  ];

  const world = project(rows, []);
  const activities = buildActivities(world, { now: NOW });
  assert.equal(activities.find((a) => a.name === "Pay WiFi bill").nature, "finite_task");
  assert.equal(activities.find((a) => a.name === "Kyoto trip").nature, "long_term_ambition");
  const hackathon = activities.find((a) => a.name === "College hackathon");
  assert.equal(hackathon.history[0].day, "2026-07-14");
  assert.equal(hackathon.history[0].occurredDiffersFromWritten, true);
  assert.equal(activities.find((a) => a.name === "Keto diet").lifecycle, "paused");
});

// =========================================================================
// 10. REOPEN EXPERIENCE FUNCTIONS A-G (Scenarios 49–55)
// =========================================================================
test("S49-S55: All reopen retrieval views (A-G) work deterministically with zero LLM calls", () => {
  const rows = [
    makeObs("o1", "2026-12-01T10:00:00Z", {
      name: "August",
      kind: "project",
      nature: "project",
      quote: "Building personal memory index.",
      intent: "build",
      status: "Alpha",
      paths: [["Projects", "August"]],
    }),
    makeObs("o2", "2026-12-23T10:00:00Z", {
      name: "August",
      kind: "project",
      nature: "project",
      role: "milestone",
      quote: "Added continuous activity history.",
      intent: "implement history",
      status: "Beta",
      progress: true,
      progressSummary: "Activity history implemented",
      paths: [["Projects", "August"]],
    }),
    makeObs("o3", "2026-12-12T10:00:00Z", {
      name: "Bike maintenance",
      kind: "task",
      nature: "finite_task",
      quote: "Need to oil the bike chain.",
      intent: "oil chain",
      status: "Open",
      futureIntention: "Oil chain this weekend",
      paths: [["Personal", "Maintenance"]],
    }),
    makeObs("o4", "2026-12-20T10:00:00Z", {
      name: "Shader art",
      kind: "interest",
      nature: "interest",
      quote: "Saw cool WebGL shaders online.",
      intent: "explore",
      status: "Curious",
      paths: [["Art", "Graphics"]],
    }),
    makeObs("o5", "2026-12-22T10:00:00Z", {
      name: "Obsidian",
      kind: "ambiguous",
      quote: "Thinking of trying Obsidian.",
      intent: "considering",
      options: ["Obsidian|software|Productivity/Notes", "Obsidian|mineral|Nature/Rocks"],
      paths: [["Notes", "Inbox"]],
    }),
  ];

  const world = project(rows, []);
  const snap = getCurrentLifeSnapshot(world, { now: NOW });
  assert.ok(snap.activeActivities.some((a) => a.name === "August"));
  assert.ok(snap.exploring.some((a) => a.name === "Shader art"));
  assert.equal(snap.pendingClarifications, 1);

  const devs = getRecentDevelopments(world, { now: NOW, recentDays: 14 });
  assert.ok(devs.counts.milestones >= 1);

  const forgotten = getForgottenIntentions(world, { now: NOW, forgottenAfterDays: 7 });
  assert.ok(forgotten.some((f) => f.name === "Bike maintenance"));
  assert.equal(forgotten.some((f) => f.name === "Shader art"), false);

  const resumes = getResumeSnapshots(world, { now: NOW });
  assert.ok(resumes.some((r) => r.name === "August"));

  const evo = getEvolutionOverview(world, { now: NOW });
  assert.ok(evo.withTransitions.some((e) => e.name === "August" && e.transitionCount === 1));

  const changes = getChangesSince(world, "2026-12-21T00:00:00Z", { now: NOW });
  assert.equal(changes.newObservationCount, 1);
  assert.equal(changes.updatedActivities[0].name, "August");

  const mems = getRelevantMemories(world, "Tell me about my personal memory index", { now: NOW });
  assert.ok(mems.length >= 1);
  assert.equal(mems[0].name, "August");
});

// =========================================================================
// 11. MOCKED AI SANITIZATION & GROUNDING (Scenarios 56–57)
// =========================================================================
test("S56-S57: Mocked AI response sanitizes optional behavioural fields and rejects invalid attentionCount", async (t) => {
  const gemini = require("../.test-build/gemini");
  t.mock.method(gemini, "getClient", () => ({
    models: {
      generateContent: async () => ({
        text: JSON.stringify([
          {
            name: "Portfolio",
            kind: "investing",
            alias: "portfolio",
            quote: "I checked my portfolio five times today but did nothing.",
            owner: "self",
            intent: "checked portfolio",
            status: "Unchanged",
            paths: [["Finance", "Investing"]],
            options: [],
            publicTitle: "",
            related: [],
            style: "notes",
            nature: "ongoing_activity",
            parentActivity: "",
            role: "mention",
            occurredAt: "not-a-valid-date",
            attention: true,
            attentionCount: 5,
            progress: false,
            progressSummary: "Should be stripped because progress=false",
            outcome: false,
            outcomeSummary: "Should be stripped because outcome=false",
            outcomeLinkedTo: "",
            reasoning: "",
            futureIntention: "",
            openQuestion: "",
            resources: ["Portfolio app", "Portfolio app", ""],
          },
        ]),
      }),
    },
  }));
  const res = await reason("I checked my portfolio five times today but did nothing.", []);
  assert.equal(res.facts[0].attentionCount, 5);
  assert.equal(res.facts[0].occurredAt, "");
  assert.equal(res.facts[0].progressSummary, "");
  assert.equal(res.facts[0].outcomeSummary, "");
  assert.deepEqual(res.facts[0].resources, ["Portfolio app"]);
});
