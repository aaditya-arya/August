const { test } = require('node:test');
const assert = require('node:assert/strict');
const { hasIndependentActions, hasCombinedTask } = require('../.test-build/task-boundaries.js');

test('independent action clauses need separate task checkboxes', () => {
  for (const text of ['I need to finish my report and email Sam.', 'Finish Report & Email Sam', 'Call Mum, send the invoice.',
    '1. Clean the kitchen\n2. Submit the report', 'Finish the report. I also need to pay rent.',
    'Dashboard complete karna hai aur presentation banana hai.']) {
    assert.equal(hasIndependentActions(text), true, text);
  }
});

test('object lists, shared-verb workflows, and non-action conjunctions stay intact', () => {
  for (const text of ['Buy bread and milk.', 'Call Mum and Dad.', 'Call Infinix Support — Hinge Repair & Cleaning',
    'Clean and organize my room.', 'Research and development.', 'I felt calm and grateful.', 'Try and finish the report.']) {
    assert.equal(hasIndependentActions(text), false, text);
  }
});

test('hasCombinedTask allows one structured main task with subtasks while flagging flat combined tasks', () => {
  const infinixContent = 'Call Infinix customer care to inquire about hinge repair and laptop cleaning costs. Search for infinix customer care number call and ask about, cost of hinge repair and say that already did repaired the hinge almost 1 year ago while it was another one but this time another one is broken, cost of laptop cleaning as well';
  assert.equal(hasCombinedTask([{
    content: infinixContent,
    calendar_action: {
      task: {
        title: 'Call Infinix Support — Hinge Repair & Cleaning',
        subtasks: [
          { title: 'Find Infinix customer care number' },
          { title: 'Ask hinge repair cost (mention other hinge repaired ~1 yr ago)' },
          { title: 'Ask laptop cleaning cost' },
        ],
      },
    },
  }]), false);

  assert.equal(hasCombinedTask([{
    content: 'Finish my report and email Sam.',
    calendar_action: { task: { title: 'Finish my report and email Sam' } },
  }]), true);

  assert.equal(hasCombinedTask([{
    content: infinixContent,
    calendar_action: {
      task: {
        title: 'Finish my report and email Sam',
        subtasks: [{ title: 'Step 1' }],
      },
    },
  }]), true);
});
