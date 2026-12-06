// Synthetic Gemini requests only; never writes notes or changes the user's data.
const assert = require('node:assert/strict');
require('@next/env').loadEnvConfig(process.cwd());
const { extractItems } = require('../.test-build/gemini.js');
const context = { currentTime: '2026-12-06T10:00:00.000Z', timezone: 'Asia/Kolkata' };
const cases = [
  ['Finish my report and email Sam.', 2],
  ['I need to call the bank tomorrow at 9am and submit my assignment on December 10 at 6pm.', 2],
  ['1. Clean the kitchen\n2. Pay the electricity bill', 2],
  ['Mujhe report finish karni hai aur Sam ko email bhejna hai.', 2],
  ['Buy bread and milk tomorrow.', 1],
];
(async () => {
  for (const [note, count] of cases) {
    const items = await extractItems(note, context);
    const tasks = items.map(item => item.calendar_action.task).filter(Boolean);
    assert.equal(tasks.length, count, `${note}: ${tasks.map(task => task.title).join(' | ')}`);
    if (note.includes('assignment')) assert.deepEqual(tasks.map(task => task.due_at).sort(), ['2026-12-07T03:30:00.000Z', '2026-12-10T12:30:00.000Z']);
    console.log(JSON.stringify({ note, tasks: tasks.map(task => ({ title: task.title, due_at: task.due_at })), passed: true }));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
