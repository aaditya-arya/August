const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  blank,
  projectWork,
  transition,
  parseReport,
  counts,
} = require("../.test-build/work");
const { classifyEventCategory } = require("../.test-build/activity-memory");
function stream() {
  const rows = [];
  const read = () => projectWork(rows);
  function write(change) {
    const event = transition(read(), change);
    rows.push({
      created: new Date(1760000000000 + rows.length).toISOString(),
      value: JSON.stringify(event),
    });
    return read().items.find((i) => i.id === change.id);
  }
  return { read, write };
}
const feature = { ...blank, id: "a", project: "p", title: "Voice recognition" };
test("Reports are contextual and are never a human test result", () => {
  const { write, read } = stream();
  const first = write({ ...feature, owner: "Agent", state: "Delegated" });
  const sibling = write({ ...feature, id: "b", title: "Window management" });
  assert.throws(() =>
    write({ ...first, state: "Completed", operation: "Update" }),
  );
  const preview = parseReport(
    "Implemented Voice recognition\nWindow management is still broken\nTests passed in CI\nCommit aaff123",
    read().items,
  );
  assert.equal(preview.find((p) => p.id === "a").ready, true);
  assert.equal(preview.find((p) => p.id === "b").ready, false);
  assert.equal(
    parseReport(
      "Implemented Voice recognition and Window management",
      read().items,
    ).some((p) => p.ready),
    false,
  );
  assert.equal(
    parseReport("Implemented an unrelated item", read().items)[0].id,
    "",
  );
  const report = write({
    ...first,
    operation: "Report",
    comment: "Tests passed in CI",
  });
  assert.equal(report.state, "Awaiting verification");
  assert.throws(() => write({ ...first, operation: "Update" }));
  assert.throws(() =>
    write({ ...report, operation: "Update", state: "Completed" }),
  );
  const done = write({
    ...report,
    operation: "Verified",
    evidence: "Recorded demo",
  });
  const reopened = write({ ...done, operation: "Reopen" });
  assert.equal(reopened.history.length, 4);
  assert.equal(reopened.history[2].evidence, "Recorded demo");
  assert.deepEqual(
    read().items.find((w) => w.id === "b"),
    sibling,
  );
});
test("No circular or cross-account activity parent references", () => {
  const { write } = stream();
  const parent = write(feature);
  write({ ...feature, id: "b", parent: "a" });
  assert.throws(() => write({ ...parent, parent: "b", operation: "Update" }));
  assert.throws(() =>
    write({ ...feature, id: "c", parent: "a", project: "another" }),
  );
  assert.throws(() =>
    write({ ...feature, id: "c", resource: "javascript:alert(0)" }),
  );
});
test("Checks and applications count separately, edits preserve the original day", () => {
  const { read, write } = stream();
  const check = write({
    ...feature,
    operation: "Log",
    kind: "Portfolio check",
    state: "Completed",
  });
  write({ ...check, operation: "Update", comment: "Review later" });
  write({ ...feature, id: "b", kind: "Application", state: "Applied" });
  assert.deepEqual(
    [...counts(read().items, new Date(0))].map((x) => x[1]),
    [1, 1],
  );
  assert.equal(counts(read().items, new Date(1760000000003)).length, 0);
});
test("Everyday actions and reported work resist exaggerated achievement labels", () => {
  const classify = (quote) =>
    classifyEventCategory({ quote }, "milestone", {
      attention: true,
      progress: true,
      outcome: true,
    });
  assert.equal(classify("I booked an Uber."), "attention");
  assert.equal(classify("I used Codex."), "attention");
  assert.equal(classify("Agent completed the patch."), "effort");
  assert.equal(classify("Uber rejected my application."), "outcome");
});
