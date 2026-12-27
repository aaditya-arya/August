const test = require("node:test");
const assert = require("node:assert/strict");
const { project, key } = require("../.test-build/universe");
const { countCareerUpdates } = require("../.test-build/work");
const {
  buildQuickActionFact,
  describeQuickAction,
  inferQuickActionFromLabel,
  parseNaturalQuickAction,
  sanitizeShortcuts,
} = require("../.test-build/quick-actions");
const {
  buildActivities,
  getAttentionItems,
} = require("../.test-build/activity-memory");

const NOW = new Date("2026-12-26T15:00:00.000Z");

function qaObs(subjectId, noteId, at, fact) {
  return {
    ...fact,
    id: key("qa-test", subjectId, noteId, at),
    note: noteId,
    subject: subjectId,
    at,
  };
}

test("Part 7 Example 1 (GestureOS): Agent assigned -> Awaiting verification -> Tested successfully clears ONLY verification, preserving unrelated open issues & history", () => {
  const sid = key("project", "GestureOS", "self");
  const unrelatedIssue = qaObs(
    sid,
    "n0",
    "2026-12-26T09:00:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Issue discovered"),
      optionalNote: "Amazon search voice command fails on Hinglish phrasing",
    }),
  );
  const step1 = qaObs(
    sid,
    "n1",
    "2026-12-26T10:00:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Agent assigned"),
    }),
  );
  const step2 = qaObs(
    sid,
    "n2",
    "2026-12-26T11:30:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Awaiting verification"),
    }),
  );

  // At 11:30 AM, Awaiting verification surfaces in Needs Your Attention!
  const beforeVerify = project([unrelatedIssue, step1, step2], []);
  const attnBefore = getAttentionItems(beforeVerify, { now: NOW });
  assert.equal(attnBefore.length, 1);
  assert.equal(attnBefore[0].kind, "verification_pending");

  // At 12:15 PM, Tested successfully clears pending verification WITHOUT resolving the unrelated Amazon issue!
  const step3 = qaObs(
    sid,
    "n3",
    "2026-12-26T12:15:00Z",
    buildQuickActionFact({
      activityName: "GestureOS",
      activityKind: "project",
      activityPaths: [["Projects", "GestureOS"]],
      action: inferQuickActionFromLabel("Tested successfully"),
    }),
  );
  const afterVerify = project([unrelatedIssue, step1, step2, step3], []);
  const attnAfter = getAttentionItems(afterVerify, { now: NOW });
  assert.equal(attnAfter.some((a) => a.kind === "verification_pending"), false);
  assert.equal(attnAfter.some((a) => a.kind === "unresolved_issue"), true);

  // All 4 chronological entries are preserved in full history
  const gesture = buildActivities(afterVerify, { now: NOW })[0];
  assert.equal(gesture.history.length, 4);
  assert.equal(gesture.unresolvedIssues.length, 1);
});

test("Part 7 Example 2 (Markets): Repeated checks summarize as 'Portfolio checked 4 times today', No trade is a decision (not failure/progress), shortcuts stay clean", () => {
  const sid = key("investing", "Markets", "self");
  const checkAction = parseNaturalQuickAction(
    "Every time I press this button, record that I checked my portfolio.",
  );
  assert.equal(checkAction.label, "Portfolio checked");
  assert.equal(checkAction.behavior, "interaction");
  assert.equal(checkAction.incrementCounter, true);

  const checks = [0, 1, 2, 3].map((i) =>
    qaObs(
      sid,
      `chk-${i}`,
      `2026-12-26T0${8 + i}:00:00Z`,
      buildQuickActionFact({
        activityName: "Markets",
        activityKind: "investing",
        activityPaths: [["Finance", "Markets"]],
        action: checkAction,
      }),
    ),
  );
  const noTrade = qaObs(
    sid,
    "nt-1",
    "2026-12-26T13:00:00Z",
    buildQuickActionFact({
      activityName: "Markets",
      activityKind: "investing",
      activityPaths: [["Finance", "Markets"]],
      action: inferQuickActionFromLabel("No trade"),
    }),
  );

  const world = project([...checks, noTrade], [
    {
      action: "activity_meta",
      target: sid,
      value: JSON.stringify({
        icon: "📈",
        color: "emerald",
        shortcuts: [
          { id: "broker", label: "Open broker", url: "https://kite.zerodha.com" },
          { id: "bad", label: "Unsafe", url: "javascript:alert(1)" },
        ],
      }),
    },
  ]);

  const markets = buildActivities(world, { now: NOW })[0];
  assert.equal(markets.todayActionSummary, "Portfolio checked 4 times today");
  assert.equal(markets.signals.progressEvents, 0, "Checks and No trade must not fabricate financial progress");
  assert.equal(markets.decisions.length, 1, "No trade is recorded as a decision");
  assert.equal(markets.icon, "📈");
  assert.equal(markets.color, "emerald");
  assert.equal(markets.shortcuts.length, 1, "Unsafe non-http URLs must be rejected");
  assert.equal(markets.shortcuts[0].label, "Open broker");
});

test("Part 7 Example 3 & 4 (Career + Unknown Learning German): Optional details never forced, unknown activities work dynamically without custom code", () => {
  const careerId = key("career", "Career", "self");
  const applied = inferQuickActionFromLabel("Applied");
  assert.equal(applied.requestOptionalNote, true);
  assert.equal(applied.incrementCounter, true);

  const appWithoutDetails = qaObs(
    careerId,
    "c1",
    "2026-12-26T10:00:00Z",
    buildQuickActionFact({
      activityName: "Career",
      activityKind: "career",
      activityPaths: [["Career"]],
      action: applied,
      optionalNote: "",
    }),
  );
  assert.doesNotMatch(appWithoutDetails.quote, /undefined|null|company/i);

  const germanId = key("learning", "Learning German", "self");
  const practiced = inferQuickActionFromLabel("Practiced");
  const lessonDone = inferQuickActionFromLabel("Lesson completed");
  assert.equal(practiced.behavior, "interaction");
  assert.equal(lessonDone.behavior, "milestone");

  const germanWorld = project(
    [
      qaObs(
        germanId,
        "de1",
        "2026-12-26T09:00:00Z",
        buildQuickActionFact({
          activityName: "Learning German",
          activityKind: "learning",
          activityPaths: [["Learning", "Languages"]],
          action: practiced,
        }),
      ),
      qaObs(
        germanId,
        "de2",
        "2026-12-26T10:00:00Z",
        buildQuickActionFact({
          activityName: "Learning German",
          activityKind: "learning",
          activityPaths: [["Learning", "Languages"]],
          action: lessonDone,
        }),
      ),
    ],
    [],
  );
  const german = buildActivities(germanWorld, { now: NOW })[0];
  assert.equal(german.name, "Learning German");
  assert.equal(german.milestones.length, 1);
  assert.ok(describeQuickAction(lessonDone).includes("milestone"));
  assert.deepEqual(sanitizeShortcuts([{ label: "Docs", url: "https://example.com" }]).length, 1);
});

test("Countable quick actions preserve a selected quantity in one recorded activity", () => {
  const check = inferQuickActionFromLabel("Portfolio checked");
  const applied = buildQuickActionFact({
    activityName: "Job Hunt",
    activityKind: "career",
    activityPaths: [["Career"]],
    action: inferQuickActionFromLabel("Applied"),
    count: 3,
  });

  assert.equal(applied.attentionCount, 3);
  assert.equal(applied.progress, true);
  assert.equal(applied.outcome, false);
  assert.equal(applied.summary, "Applied 3 times");
  assert.match(applied.quote, /Applied 3 times/);
  assert.equal(countCareerUpdates([applied]).applications, 3);

  const groupedCheck = qaObs(
    key("investing", "Markets", "self"),
    "batch-check",
    "2026-12-26T14:00:00Z",
    buildQuickActionFact({
      activityName: "Markets",
      activityKind: "investing",
      activityPaths: [["Finance", "Markets"]],
      action: check,
      count: 4,
    }),
  );
  const markets = buildActivities(project([groupedCheck], []), { now: NOW })[0];
  assert.equal(markets.todayActionSummary, "Portfolio checked 4 times today");
});
