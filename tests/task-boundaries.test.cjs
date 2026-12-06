const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hasIndependentActions } = require('../.test-build/task-boundaries.js');

test('independent action clauses need separate task checkboxes', () => {
  for (const text of ['I need to finish my report and email Sam.', 'Call Mum, send the invoice.',
    '1. Clean the kitchen\n2. Submit the report', 'Finish the report. I also need to pay rent.',
    'Dashboard complete karna hai aur presentation banana hai.']) {
    assert.equal(hasIndependentActions(text), true, text);
  }
});

test('object lists, shared-verb workflows, and non-action conjunctions stay intact', () => {
  for (const text of ['Buy bread and milk.', 'Call Mum and Dad.', 'Clean and organize my room.',
    'Research and development.', 'I felt calm and grateful.', 'Try and finish the report.']) {
    assert.equal(hasIndependentActions(text), false, text);
  }
});
