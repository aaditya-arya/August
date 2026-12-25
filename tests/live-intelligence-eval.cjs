require("@next/env").loadEnvConfig(process.cwd());
const fs = require("node:fs");
const path = require("node:path");
const { reason, observations, project, findCanonicalSubject } = require("../.test-build/universe");
const { buildActivities, getCurrentLifeSnapshot, getAttentionItems } = require("../.test-build/activity-memory");

const outFile = process.argv[2] || ".local/intelligence-live-eval.json";
fs.mkdirSync(path.dirname(outFile), { recursive: true });

const CASES = [
  {
    id: "nest-connected",
    writtenAt: "2026-12-24T09:00:00Z",
    entry: "I need to discuss NEST with ChatGPT, create a Python file and process the hospital assessment dataset.",
    expected: "NEST as pursued parent project; ChatGPT as using_tool (not standalone activity); Python file & hospital dataset as artifacts/children under NEST.",
  },
  {
    id: "chatgpt-alt",
    writtenAt: "2026-12-24T10:00:00Z",
    entry: "I am developing a ChatGPT alternative for local offline notes.",
    expected: "ChatGPT alternative as standalone pursued project; ChatGPT as referencing (not standalone).",
  },
  {
    id: "python-lib",
    writtenAt: "2026-12-24T11:00:00Z",
    entry: "I am developing a Python library that I intend to publish on PyPI.",
    expected: "Python library as standalone pursued project on first mention.",
  },
  {
    id: "verify-pending",
    writtenAt: "2026-12-24T12:00:00Z",
    entry: "Agent finished GestureOS Hinglish command routing, manual testing on Debian is still pending.",
    expected: "GestureOS with verificationPending=true, readable summary (no raw 'intent (status)'), triggers Needs Your Attention.",
  },
  {
    id: "portfolio-retest",
    writtenAt: "2026-12-24T13:00:00Z",
    entry: "I checked my portfolio five times today but did nothing.",
    expected: "attention=true, attentionCount=5, progress=false, outcome=false.",
  },
  {
    id: "games-mixed-retest",
    writtenAt: "2026-12-24T14:00:00Z",
    entry: "I played COD yesterday, watched a video about Zelda today, and now I want to learn how game engines work.",
    expected: "3 distinct Universe observations: COD played yesterday, Zelda watched video (NOT played), game engines learning interest.",
  },
  {
    id: "hinglish-unseen",
    writtenAt: "2026-12-24T15:00:00Z",
    entry: "Aaj Notion plugin ka ek video dekha aur SignalDesk ke alert rules abhi bhi broken hain, kal fix karna padega.",
    expected: "Notion plugin as referencing/observing (Universe only); SignalDesk as pursued project with unresolved issue and explicit intention.",
  },
];

(async () => {
  const results = [];
  const rows = [];
  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i];
    const world = project(rows, []);
    const ctx = world.items.slice(-10).map((x) => ({
      name: x.name,
      kind: x.kind,
      status: x.status,
      owner: x.history[0]?.owner || "self",
      paths: x.history.at(-1).paths,
    }));
    try {
      const res = await reason(c.entry, ctx, [], { writtenAt: c.writtenAt, timezone: "Asia/Kolkata" });
      const obs = observations(c.id, c.writtenAt, res.facts);
      for (const o of obs) {
        const canonical = findCanonicalSubject(world.items, o);
        if (canonical) o.subject = canonical;
      }
      rows.push(...obs);
      results.push({ ...c, ms: res.ms, tokens: res.tokens, facts: res.facts });
      console.log(`[${i + 1}/${CASES.length}] ${c.id}: ${res.facts.length} facts, ${res.ms}ms`);
    } catch (e) {
      const status = e.status || "";
      console.error(`ERR ${c.id}:`, status, String(e.message).replaceAll(process.env.GEMINI_API_KEY || "", "[key]").slice(0, 300));
      results.push({ ...c, error: `${status} ${e.message}`.slice(0, 260), facts: [] });
      if (status === 429) break;
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  const finalWorld = project(rows, []);
  const now = new Date("2026-12-25T10:00:00Z");
  const snapshot = getCurrentLifeSnapshot(finalWorld, { now });
  const attention = getAttentionItems(finalWorld, { now });
  const all = buildActivities(finalWorld, { now });

  const report = {
    ranAt: new Date().toISOString(),
    results,
    homeOngoing: snapshot.ongoingActivities.map((a) => ({
      name: a.name,
      nature: a.nature,
      relation: a.userRelation,
      summary: a.lastSummary,
    })),
    universeOnly: all
      .filter((a) => !a.eligibility.eligible)
      .map((a) => ({
        name: a.name,
        relation: a.userRelation,
        reason: a.eligibility.reason,
        summary: a.readableSummary,
      })),
    attention,
  };
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`Saved to ${outFile}`);
})();
