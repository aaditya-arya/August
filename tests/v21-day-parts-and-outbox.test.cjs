const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  parseDayPartTiming,
  formatDayPartsList,
  clockSlotOverlapsDayPart,
  resolveDateKeyFromOffset,
} = require("../.test-build/day-parts");
const { evaluateDailyReminderState } = require("../.test-build/reminders");
const { noteIdForKey } = require("../.test-build/ingestion-core");

const IST = "Asia/Kolkata";

test("V2.1 Day Parts: English and Hinglish broad timing without invented clock times", () => {
  // 1. "Kal subah college form dekhna hai" -> tomorrow morning, preserves deadline, no clock time
  const kalSubah = parseDayPartTiming("Kal subah college form dekhna hai");
  assert.equal(kalSubah.action, "set_single_date");
  assert.deepEqual(kalSubah.parts, ["morning"]);
  assert.deepEqual(kalSubah.exactSlots, []);
  assert.equal(kalSubah.targetDateOffsetDays, 1);
  assert.equal(kalSubah.preservesExistingDeadline, true);
  assert.equal(resolveDateKeyFromOffset("2026-12-30", kalSubah.targetDateOffsetDays), "2026-12-31");

  // 2. "Exercise subah, dopahar aur raat ko" in established routine -> recurring 3 periods
  const routineParts = parseDayPartTiming("Exercise subah, dopahar aur raat ko", {
    isEstablishedRoutine: true,
  });
  assert.equal(routineParts.action, "set_recurring");
  assert.deepEqual(routineParts.parts, ["morning", "afternoon", "night"]);
  assert.deepEqual(routineParts.exactSlots, []);

  // Without recurring context -> NEVER invents a permanent daily schedule
  const oneOffParts = parseDayPartTiming("Exercise subah, dopahar aur raat ko", {
    isEstablishedRoutine: false,
  });
  assert.equal(oneOffParts.action, "set_single_date");

  // 3. "Din mein 3 baar" -> offer_only, does NOT assert user selected periods
  const freqOnly = parseDayPartTiming("Din mein 3 baar");
  assert.equal(freqOnly.action, "offer_only");
  assert.deepEqual(freqOnly.parts, []);
  assert.deepEqual(freqOnly.suggestedParts, ["morning", "afternoon", "night"]);
  assert.equal(freqOnly.timesPerDay, 3);

  // 4. "Aaj raat nahi" -> tonight only; "Ab se raat ko nahi" -> future recurrence removal
  const tonightOnly = parseDayPartTiming("Aaj raat nahi");
  assert.equal(tonightOnly.action, "skip_today");
  assert.deepEqual(tonightOnly.parts, ["night"]);

  const futureRemoval = parseDayPartTiming("Ab se raat ko nahi");
  assert.equal(futureRemoval.action, "remove_recurring");
  assert.deepEqual(futureRemoval.parts, ["night"]);

  // Vague edit must NOT wipe confirmed alerts
  const vague = parseDayPartTiming("Maybe skip night sometimes");
  assert.equal(vague.action, "none");

  // 5. Unseen-subject equivalent (proves generalized parsing, not keyword patching)
  const unseen = parseDayPartTiming("Kal subah passport papers check karne hain");
  assert.equal(unseen.action, "set_single_date");
  assert.deepEqual(unseen.parts, ["morning"]);
  assert.equal(unseen.targetDateOffsetDays, 1);
});

test("V2.1 Day Parts: evaluateDailyReminderState keeps broad parts separate from exact Due now", () => {
  const now = new Date("2026-12-30T13:30:00.000Z"); // 7:00 PM IST

  // Broad periods with 2 logged -> "2 of 3 logged · Night remaining", dueOccurrence MUST be null!
  const broadTwoLogged = evaluateDailyReminderState({
    activityId: "act-balcony-plants",
    activityName: "Balcony watering",
    history: [
      {
        observationId: "o1",
        noteId: "n1",
        occurredAt: "2026-12-30T03:30:00.000Z",
        semantics: { kind: "practice_session", performed: true },
        source: { quote: "Watered plants in the morning", owner: "self" },
      },
      {
        observationId: "o2",
        noteId: "n2",
        occurredAt: "2026-12-30T08:30:00.000Z",
        semantics: { kind: "practice_session", performed: true },
        source: { quote: "Watered again in the afternoon", owner: "self" },
      },
    ],
    storedSchedule: {
      id: "sched:act-balcony-plants",
      activityId: "act-balcony-plants",
      activityName: "Balcony watering",
      status: "active",
      timesPerDay: 3,
      frequencyLabel: "3 times a day",
      slots: [],
      dayParts: ["morning", "afternoon", "night"],
      timezone: IST,
      channel: "in_app_only",
      lockScreenDetail: "minimal",
      quietHours: null,
      updatedAt: "2026-12-29T00:00:00.000Z",
    },
    now,
    timezone: IST,
  });

  assert.equal(broadTwoLogged.dueOccurrence, null, "Broad day parts must never invent a Due now alert");
  assert.equal(broadTwoLogged.hasTimedAlerts, false);
  assert.equal(broadTwoLogged.statusLine, "2 of 3 logged · Night remaining");
  assert.deepEqual(broadTwoLogged.remainingDayParts, ["night"]);
  assert.equal(broadTwoLogged.needsTimeSelection, false, "Broad preference is a complete save");

  // "Aaj raat nahi" skips tonight only -> resolves today cleanly without deleting recurrence
  const skippedTonight = evaluateDailyReminderState({
    activityId: "act-balcony-plants",
    activityName: "Balcony watering",
    history: [
      {
        observationId: "o1",
        noteId: "n1",
        occurredAt: "2026-12-30T03:30:00.000Z",
        semantics: { kind: "practice_session", performed: true },
        source: { quote: "Watered morning", owner: "self" },
      },
      {
        observationId: "o2",
        noteId: "n2",
        occurredAt: "2026-12-30T08:30:00.000Z",
        semantics: { kind: "practice_session", performed: true },
        source: { quote: "Watered afternoon", owner: "self" },
      },
      {
        observationId: "o3",
        noteId: "n3",
        occurredAt: "2026-12-30T12:00:00.000Z",
        semantics: { kind: "note", performed: false },
        source: { quote: "Aaj raat nahi", owner: "self" },
      },
    ],
    storedSchedule: {
      id: "sched:act-balcony-plants",
      activityId: "act-balcony-plants",
      activityName: "Balcony watering",
      status: "active",
      timesPerDay: 3,
      frequencyLabel: "3 times a day",
      slots: [],
      dayParts: ["morning", "afternoon", "night"],
      timezone: IST,
      channel: "in_app_only",
      lockScreenDetail: "minimal",
      quietHours: null,
      updatedAt: "2026-12-29T00:00:00.000Z",
    },
    now,
    timezone: IST,
  });
  assert.deepEqual(skippedTonight.remainingDayParts, []);
  assert.equal(skippedTonight.allResolvedToday, true);

  // Overlapping exact 19:00 + broad night -> deduplicated via covered_by_exact!
  assert.equal(clockSlotOverlapsDayPart("19:00"), "night");
  assert.equal(formatDayPartsList(["night", "morning"]), "Morning · Night");
  const overlapSummary = evaluateDailyReminderState({
    activityId: "act-overlap",
    activityName: "Evening walk",
    history: [],
    storedSchedule: {
      id: "sched:act-overlap",
      activityId: "act-overlap",
      activityName: "Evening walk",
      status: "active",
      timesPerDay: 1,
      frequencyLabel: "Daily",
      slots: ["19:00"],
      dayParts: ["night"],
      timezone: IST,
      channel: "in_app_only",
      lockScreenDetail: "minimal",
      quietHours: null,
      updatedAt: "2026-12-29T00:00:00.000Z",
    },
    now,
    timezone: IST,
  });
  assert.equal(overlapSummary.occurrences.length, 1);
  assert.equal(overlapSummary.dayPartStates[0].status, "covered_by_exact");
  assert.equal(overlapSummary.remainingDayParts.length, 0);
});

test("V2.1 Idempotency: (account, clientId) prevents duplicates while allowing repeated identical text", () => {
  const sameRetryA = noteIdForKey("user-1:capture", "cid-abc");
  const sameRetryB = noteIdForKey("user-1:capture", "cid-abc");
  assert.equal(sameRetryA, sameRetryB, "Lost-response retry with same clientId must map to identical noteId");

  const intentionalRepeat1 = noteIdForKey("user-1:capture", "cid-1");
  const intentionalRepeat2 = noteIdForKey("user-1:capture", "cid-2");
  assert.notEqual(
    intentionalRepeat1,
    intentionalRepeat2,
    "Two intentional identical notes with distinct clientIds must never deduplicate by text",
  );

  const otherAccount = noteIdForKey("user-2:capture", "cid-abc");
  assert.notEqual(sameRetryA, otherAccount, "Different accounts must never collide on clientId");
});

test("V2.1 Chrome MV3 Launcher: minimal permissions, locked local origin, and Ctrl+Shift+8 command", () => {
  const manifestPath = path.join(process.cwd(), "extensions", "august-quick-capture", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ["storage", "tabs", "windows"]);
  assert.equal(manifest.host_permissions, undefined, "Launcher must not request broad host_permissions");
  assert.equal(manifest.commands["quick-capture"].suggested_key.windows, "Ctrl+Shift+8");
  assert.equal(manifest.commands["quick-capture"].global, true);
  assert.deepEqual(manifest.content_scripts[0].matches, ["http://localhost:3000/capture*"]);
});
