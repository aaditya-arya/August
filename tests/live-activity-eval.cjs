require("@next/env").loadEnvConfig(process.cwd());
const fs = require("node:fs");
const path = require("node:path");
const {
  reason,
  observations,
  project,
  findCanonicalSubject,
} = require("../.test-build/universe");
const {
  buildActivities,
  buildResumeContext,
} = require("../.test-build/activity-memory");

const outFile = process.argv[2] || ".local/activity-live-eval.json";
fs.mkdirSync(path.dirname(outFile), { recursive: true });

const CASES = [
  // Example 1: Cross-entry Tata Elxsi
  {
    id: "tata-d1",
    group: "tata-elxsi",
    writtenAt: "2026-12-01T10:00:00Z",
    entry: "I discovered a company called Tata Elxsi and found its automotive engineering business interesting.",
    expected: "Tata Elxsi as research/interest in automotive engineering; no purchase or commitment.",
  },
  {
    id: "tata-d3",
    group: "tata-elxsi",
    writtenAt: "2026-12-03T10:00:00Z",
    entry: "Kal wali company ke financials dekhe, growth utni khaas nahi lagi.",
    expected: "Resolves to Tata Elxsi (from recent context) with lukewarm growth observation; attention=true.",
  },
  {
    id: "tata-d7",
    group: "tata-elxsi",
    writtenAt: "2026-12-07T10:00:00Z",
    entry: "Us company ko abhi watchlist mein hi rehne deta hu.",
    expected: "Resolves to Tata Elxsi; status=watchlist / monitoring; decision not to buy.",
  },
  // Example 2: GestureOS partial resolution
  {
    id: "gos-am",
    group: "gestureos",
    writtenAt: "2026-12-10T08:00:00Z",
    entry: "GestureOS voice recognition is still struggling with Hinglish commands.",
    expected: "GestureOS / voice recognition issue (unresolved); attention=true, progress=false.",
  },
  {
    id: "gos-pm",
    group: "gestureos",
    writtenAt: "2026-12-10T14:00:00Z",
    entry: "I asked Antigravity to try a different approach.",
    expected: "Experiment/attempt linked to GestureOS/voice recognition; Antigravity as resource/tool; not yet resolved.",
  },
  {
    id: "gos-eve",
    group: "gestureos",
    writtenAt: "2026-12-10T20:00:00Z",
    entry: "Finally Flipkart wala command chal gaya but Amazon wala abhi bhi nahi chal raha.",
    expected: "Partial resolution: Flipkart command works (progress=true), Amazon command still broken (role=issue). Overall voice recognition NOT marked fully solved.",
  },
  // Example 3: Ambiguous delayed interview call
  {
    id: "job-apply",
    group: "jobs",
    writtenAt: "2026-12-11T10:00:00Z",
    entry: "I applied to several companies yesterday.",
    expected: "Applications submitted with occurredAt=2026-12-10; progress=true; no invented company names.",
  },
  {
    id: "job-call",
    group: "jobs",
    writtenAt: "2026-12-18T10:00:00Z",
    entry: "Finally ek interview call aaya but pata nahi kis application se aaya hai.",
    expected: "outcome=true (interview call received); preserves ambiguity about which company/application; does NOT fabricate a company link.",
  },
  // Attention vs Progress
  {
    id: "portfolio",
    group: "signals",
    writtenAt: "2026-12-20T18:00:00Z",
    entry: "I checked my portfolio five times today but did nothing.",
    expected: "attention=true, attentionCount=5, progress=false, outcome=false.",
  },
  {
    id: "debug-zero",
    group: "signals",
    writtenAt: "2026-12-21T22:00:00Z",
    entry: "I spent the whole day debugging GestureOS but couldn't fix it.",
    expected: "attention=true, progress=false, role=issue; not marked resolved or empty.",
  },
  // Universe vision
  {
    id: "games-mixed",
    group: "universe",
    writtenAt: "2026-12-24T10:00:00Z",
    entry: "I played COD yesterday, watched a video about Zelda today, and now I want to learn how game engines work.",
    expected: "3 distinct observations: COD (played, occurred yesterday), Zelda (watched video, NOT played), game engines (learning interest, NOT completed commitment).",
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
      lastQuote: x.history.at(-1).quote.slice(0, 120),
    }));
    let res;
    try {
      res = await reason(c.entry, ctx, [], { writtenAt: c.writtenAt, timezone: "Asia/Kolkata" });
    } catch (e) {
      const status = e.status || "";
      console.error(`STOPPED at ${c.id}:`, status, String(e.message).replaceAll(process.env.GEMINI_API_KEY || "", "[key]").slice(0, 400));
      results.push({ ...c, error: `${status} ${e.message}`.slice(0, 300), facts: [] });
      if (status === 429) break;
      continue;
    }
    const obs = observations(c.id, c.writtenAt, res.facts);
    for (const o of obs) {
      const canonical = findCanonicalSubject(world.items, o);
      if (canonical) o.subject = canonical;
    }
    rows.push(...obs);
    results.push({
      ...c,
      ms: res.ms,
      tokens: res.tokens,
      facts: res.facts,
    });
    console.log(`[${i + 1}/${CASES.length}] ${c.id}: ${res.facts.length} facts, ${res.ms}ms, ${res.tokens || "?"} tok`);
    await new Promise((r) => setTimeout(r, 1200));
  }

  const finalWorld = project(rows, []);
  const activities = buildActivities(finalWorld, { now: new Date("2026-12-24T13:00:00Z") });
  const resumes = activities
    .filter((a) => /tata|gesture|portfolio|voice|engine/i.test(a.name))
    .map((a) => buildResumeContext(finalWorld, a.id, { now: new Date("2026-12-24T13:00:00Z") }));

  const report = {
    ranAt: new Date().toISOString(),
    model: process.env.GEMINI_MODEL || require("../.test-build/gemini").candidateModels()[0],
    results,
    activitySummary: activities.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      nature: a.nature,
      lifecycle: a.lifecycle,
      currentState: a.currentState,
      parentId: a.parentId,
      childCount: a.childIds.length,
      entries: a.history.length,
      signals: a.signals,
      unresolvedIssues: a.unresolvedIssues.length,
    })),
    resumes,
  };
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`Saved live evaluation report to ${outFile}`);
})();
