const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extractItems, candidateModels, reviewModels } = require('../.test-build/gemini.js');

function configure(t) {
  for (const name of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODEL', 'GEMINI_REVIEW_MODEL']) {
    const previous = process.env[name];
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    delete process.env[name];
  }
  process.env.GEMINI_API_KEY = 'test-only-key';
  t.mock.method(console, 'warn', () => {});
}
const valid = () => Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify({ items: [
  { category: 'Task', title: 'Clean the kitchen', source_spans: [{ block_id: 'b1', start_quote: null, end_quote: null }], tags: [], event_timestamp: '2026-10-31T10:00:00Z', calendar_action: { is_actionable: false } },
] }) }] }, finishReason: 'STOP' }] });
const context = { currentTime: '2026-10-31T10:00:00Z', timezone: 'Asia/Kolkata' };

test('a merged two-task response is audited into independent checkboxes before storage', async t => {
  configure(t);
  const note = 'Finish my report and email Sam.';
  const row = (content, title, whole = false) => ({ category: 'Task', title, tags: [],
    task_action: { is_task: true, kind: 'task', title, due_at: null },
    source_spans: [{ block_id: 'b1', start_quote: whole ? null : content, end_quote: whole ? null : content }],
    event_timestamp: context.currentTime, calendar_action: { is_actionable: false } });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    if (calls === 2) assert.match(options.body, /TASK BOUNDARY AUDIT/);
    const items = calls === 1 ? [row(note, 'Finish report and email Sam', true)]
      : [row('Finish my report and', 'Finish my report'), row('email Sam.', 'Email Sam')];
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify({ items }) }] }, finishReason: 'STOP' }] });
  });
  const items = await extractItems(note, context);
  assert.equal(calls, 2);
  assert.equal(items.length, 2);
  assert.deepEqual(items.map(item => item.calendar_action.task.title), ['Finish my report', 'Email Sam']);
});

test('one main task with structured subtasks passes extraction in a single pass', async t => {
  configure(t);
  const note = 'Search for infinix customer care number call and ask about cost of hinge repair and laptop cleaning.';
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return Response.json({
      candidates: [{
        content: {
          role: 'model',
          parts: [{
            text: JSON.stringify({
              items: [{
                category: 'Reminder',
                category_description: 'Alerts and pending calls.',
                category_reason: 'Pending support call.',
                category_confidence: 1,
                title: 'Infinix Support Call — Hinge Repair & Cleaning',
                tags: ['infinix', 'laptop'],
                task_action: {
                  is_task: true,
                  kind: 'reminder',
                  title: 'Call Infinix Support — Hinge Repair & Cleaning',
                  subtasks: [
                    'Find Infinix customer care number',
                    'Ask hinge repair cost (other hinge repaired ~1 year ago)',
                    'Ask laptop cleaning cost',
                  ],
                  due_at: null,
                },
                source_spans: [{ block_id: 'b1', start_quote: null, end_quote: null }],
                event_timestamp: context.currentTime,
                calendar_action: { is_actionable: false, kind: 'none' },
              }],
            }),
          }],
        },
        finishReason: 'STOP',
      }],
    });
  });
  const items = await extractItems(note, context);
  assert.equal(calls, 1);
  assert.equal(items.length, 1);
  assert.equal(items[0].calendar_action.task.title, 'Call Infinix Support — Hinge Repair & Cleaning');
  assert.equal(items[0].calendar_action.task.subtasks.length, 3);
});

test('extraction prefers distinct Lite models and supports independent review overrides', t => {
  configure(t);
  assert.deepEqual(candidateModels(), ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash']);
  assert.equal(reviewModels()[0], 'gemini-3.5-flash-lite');
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
  process.env.GEMINI_REVIEW_MODEL = 'gemini-3.6-flash';
  assert.equal(candidateModels()[0], 'gemini-3.8-flash');
  assert.equal(candidateModels()[1], 'gemini-3.5-flash-lite');
  assert.equal(reviewModels()[0], 'gemini-3.6-flash');
  assert.equal(new Set(candidateModels()).size, candidateModels().length);
});

for (const status of [429, 503, 504]) test(`${status} moves immediately to a distinct fallback without SDK retries`, async t => {
  configure(t);
  const models = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const model = String(url).match(/models\/([^:]+):/)?.[1]; models.push(model);
    return models.length === 1 ? Response.json({ error: { code: status, message: 'provider failure' } }, { status }) : valid();
  });
  const items = await extractItems('Clean the kitchen', context);
  assert.equal(items[0].category, 'Task');
  assert.deepEqual(models, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
});

test('fallback Flash requests bound thinking while Lite requests omit unsupported settings', async t => {
  configure(t);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body); requests.push(body);
    return requests.length < 3 ? Response.json({ error: { code: 503, message: 'overloaded' } }, { status: 503 }) : valid();
  });
  await extractItems('Clean the kitchen', context);
  assert.equal(requests[0].generationConfig.thinkingConfig, undefined);
  assert.equal(requests[2].generationConfig.thinkingConfig.thinkingLevel, 'LOW');
});

test('exhausting the shared time budget stops the fallback chain with a retryable error', async t => {
  configure(t);
  let clock = 1_000, calls = 0;
  t.mock.method(Date, 'now', () => clock);
  t.mock.method(globalThis, 'fetch', async () => {
    calls++; clock += 181_000;
    return Response.json({ error: { code: 503, message: 'overloaded' } }, { status: 503 });
  });
  await assert.rejects(extractItems('Clean the kitchen', context), /took too long.*no new note was saved/);
  assert.equal(calls, 1);
});
