// Real Chromium Playwright verification for all 5 refined experiences:
// 1. Home (ref_1_home.png)
// 2. My World (ref_2_my_world.png)
// 3. Freelancer Profile Setup Workspace (ref_3_freelancer_profile.png)
// 4. Vestibular Exercise Calm Workspace (ref_4_vestibular_exercise.png)
// 5. Yoga Noncompletion ("Not today" + optional reason chips) (ref_5_yoga_not_today.png)
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { build } = require("../.local/qa/node_modules/esbuild");
const { chromium } = require("../.local/qa/node_modules/playwright");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");

const { observations, project } = require("../.test-build/universe");
const { buildQuickActionFact, normalizeQuickAction } = require("../.test-build/quick-actions");
const {
  buildActivities,
  getActivityDetail,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
  getForgottenIntentions,
  getResumeSnapshots,
  getEvolutionOverview,
} = require("../.test-build/activity-memory");

const ARTIFACT_DIR =
  "C:/Users/AADITYA/.gemini/antigravity/brain/c0626bb1-9e41-4492-9f2f-c6a7863e1bd4/browser_evidence";
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

const baseSem = {
  durationMinutes: null,
  quantity: null,
  unit: "",
  recurrence: null,
  schedulingRequested: false,
  reminderRequested: false,
  scheduledFor: "",
  historical: false,
  certainty: "explicit",
};

function todayIso(hour = 8, minute = 0) {
  const d = new Date();
  d.setUTCHours(hour, minute, 0, 0);
  if (d.getTime() > Date.now()) d.setTime(Date.now() - 300_000);
  return d.toISOString();
}

function daysAgoIso(days, hour = 10) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString();
}

(async () => {
  const rows = [];
  const changes = [];
  const tasks = [
    {
      id: "task-fp-setup",
      title: "Set up Freelancer Profile",
      content: "Complete Freelancer account setup and prepare showcase video",
      due_at: null,
      kind: "task",
      completed: false,
      completed_at: null,
      updated_at: todayIso(6, 30),
      created_at: daysAgoIso(1, 9),
      tags: ["freelancer"],
      subtasks: [
        { id: "st-1", title: "Fill in main profile details", completed: true },
        { id: "st-2", title: "Choose a professional title", completed: false },
        { id: "st-3", title: "Verify phone number", completed: false },
        { id: "st-4", title: "Create 3D showcase video", completed: false },
      ],
    },
  ];

  // Seed realistic isolated test world
  const yogaObs = observations("note-yoga", daysAgoIso(2, 7), [
    {
      name: "yoga",
      kind: "habit",
      alias: "yoga",
      quote: "Aaj maine decide kiya hai ki main daily yoga karunga, kabhi skip ho to ho but fir try yahi hai ki ye aadat me laana hai.",
      owner: "self",
      intent: "build daily yoga habit",
      status: "Starting",
      paths: [["Personal", "Health"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "timeline",
      nature: "ongoing_activity",
      role: "decision",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Decided to build a daily yoga habit",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
      semantics: {
        ...baseSem,
        kind: "commitment",
        performed: false,
        recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "kabhi skip ho to ho" },
      },
    },
  ])[0];

  const vestObs = observations("note-vest", todayIso(7, 45), [
    {
      name: "vestibular exercise",
      kind: "exercise",
      alias: "vestibular exercise",
      quote: "Completed my first vestibular exercise session today.",
      owner: "self",
      intent: "completed session",
      status: "First session completed",
      paths: [["Health", "Fitness"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "timeline",
      nature: "ongoing_activity",
      role: "experience",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Completed first vestibular exercise session",
      attention: true,
      progress: true,
      outcome: false,
      reasoningVersion: 2,
      semantics: {
        ...baseSem,
        kind: "practice_session",
        performed: true,
        quantity: 1,
        unit: "sessions",
      },
    },
  ])[0];

  const freeObs = observations("note-fp", daysAgoIso(1, 10), [
    {
      name: "Freelancer Profile",
      kind: "career",
      alias: "Freelancer profile",
      quote: "Started setting up my Freelancer profile — fill in main details, pick title, verify phone, make 3D showcase video.",
      owner: "self",
      intent: "setting up profile",
      status: "In progress",
      paths: [["Career"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      role: "mention",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Started setting up your Freelancer profile.",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
    },
  ])[0];

  const freeVideoObs = observations("note-fp-vid", todayIso(9, 10), [
    {
      name: "Freelancer Showcase 3D Video",
      kind: "deliverable",
      alias: "3D showcase video",
      quote: "Started editing the 3D showcase video for my Freelancer profile.",
      owner: "self",
      intent: "creating video",
      status: "In progress",
      paths: [["Career"]],
      parentActivity: "Freelancer Profile",
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      role: "milestone",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Started working on the 3D showcase video",
      attention: true,
      progress: true,
      outcome: false,
      reasoningVersion: 2,
    },
  ])[0];

  const gestureObs = observations("note-gesture", daysAgoIso(1, 11), [
    {
      name: "GestureOS",
      kind: "project",
      alias: "GestureOS",
      quote: "Debugging GestureOS voice commands on Linux desktop.",
      owner: "self",
      intent: "building",
      status: "Active",
      paths: [["Projects", "GestureOS"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      role: "mention",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Voice commands and hand gestures on Linux.",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
    },
    {
      name: "SignalDesk",
      kind: "project",
      alias: "SignalDesk",
      quote: "AWS installation completed for SignalDesk.",
      owner: "self",
      intent: "deployed",
      status: "Active",
      paths: [["Projects", "SignalDesk"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      role: "milestone",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "AWS installation completed",
      attention: true,
      progress: true,
      outcome: false,
      reasoningVersion: 2,
    },
  ]);

  rows.push(yogaObs, vestObs, freeObs, freeVideoObs, ...gestureObs);

  const workItems = [
    {
      id: "wk-g1",
      project: gestureObs[0].subject,
      title: "Maximize window voice command",
      kind: "Bug",
      state: "Blocked",
      owner: "",
      next: "",
      description: "",
      resource: "",
      deadline: "",
      evidence: "",
      parent: "",
      comment: "Still unreliable",
      operation: "Create",
      version: 1,
      at: daysAgoIso(2, 12),
      history: [],
    },
    {
      id: "wk-g2",
      project: gestureObs[0].subject,
      title: "Hinglish recognition latency",
      kind: "Bug",
      state: "Blocked",
      owner: "",
      next: "",
      description: "",
      resource: "",
      deadline: "",
      evidence: "",
      parent: "",
      comment: "High latency",
      operation: "Create",
      version: 1,
      at: daysAgoIso(1, 14),
      history: [],
    },
    {
      id: "wk-g3",
      project: gestureObs[0].subject,
      title: "Firefox tab switch fix",
      kind: "Feature",
      state: "Awaiting verification",
      owner: "Codex",
      next: "Test voice tab switching in Firefox",
      description: "",
      resource: "",
      deadline: "",
      evidence: "",
      parent: "",
      comment: "Ready for testing",
      operation: "Report",
      version: 1,
      at: todayIso(6, 10),
      history: [],
    },
  ];

  function currentWorld() {
    return { ...project(rows, changes), jobs: [], lookup: false };
  }

  const css = await postcss([tailwind()]).process(
    fs.readFileSync("src/app/globals.css", "utf8"),
    { from: path.resolve("src/app/globals.css") },
  );

  const bundle = await build({
    stdin: {
      contents: `
        import React, { useState, useEffect } from 'react';
        import { createRoot } from 'react-dom/client';
        import { Sidebar } from './src/components/Sidebar';
        import HomePage from './src/app/page';
        import ActivitiesPage from './src/app/activities/page';
        import ActivityDetailPage from './src/app/activities/[id]/page';

        const paramsCache = new Map();
        function getParams(id) {
          if (!paramsCache.has(id)) paramsCache.set(id, Promise.resolve({ id }));
          return paramsCache.get(id);
        }

        function App() {
          const [route, setRoute] = useState(location.pathname);
          useEffect(() => {
            const onNav = () => setRoute(location.pathname);
            window.addEventListener('popstate', onNav);
            window.addEventListener('august-nav', onNav);
            return () => {
              window.removeEventListener('popstate', onNav);
              window.removeEventListener('august-nav', onNav);
            };
          }, []);
          let content = <HomePage />;
          if (route === '/world' || route === '/activities') content = <ActivitiesPage />;
          else if (route.startsWith('/activities/')) {
            const id = route.slice('/activities/'.length);
            content = (
              <React.Suspense fallback={<div className="p-8 text-sm text-muted">Loading…</div>}>
                <ActivityDetailPage params={getParams(id)} />
              </React.Suspense>
            );
          }
          return (
            <div className="bg-background text-foreground min-h-screen flex flex-col md:flex-row">
              <Sidebar />
              <main className="flex-1 min-w-0 bg-background">{content}</main>
            </div>
          );
        }
        createRoot(document.querySelector('#root')).render(<App />);
      `,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    jsx: "automatic",
    plugins: [
      {
        name: "next-shims",
        setup(b) {
          b.onResolve({ filter: /^next\/link$/ }, () => ({ path: "next-link", namespace: "shim" }));
          b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "next-nav", namespace: "shim" }));
          b.onResolve({ filter: /AuthBoundary$/ }, () => ({ path: "auth-boundary", namespace: "shim" }));
          b.onResolve({ filter: /CalendarConnection$/ }, () => ({ path: "cal", namespace: "shim" }));
          b.onResolve({ filter: /AndroidDownload$/ }, () => ({ path: "and", namespace: "shim" }));
          b.onResolve({ filter: /FloatingCapture$/ }, () => ({ path: "fc", namespace: "shim" }));
          b.onResolve({ filter: /ThemeToggle$/ }, () => ({ path: "tt", namespace: "shim" }));
          b.onLoad({ filter: /.*/, namespace: "shim" }, ({ path: p }) => {
            const resolveDir = process.cwd();
            if (p === "next-link") {
              return {
                resolveDir,
                contents: `import React from 'react';
                  export default function Link({ href, children, onClick, ...rest }) {
                    return <a href={href} onClick={(e) => {
                      if (onClick) onClick(e);
                      if (!e.defaultPrevented && typeof href === 'string' && href.startsWith('/')) {
                        e.preventDefault();
                        history.pushState({}, '', href);
                        window.dispatchEvent(new Event('august-nav'));
                      }
                    }} {...rest}>{children}</a>;
                  }`,
                loader: "jsx",
              };
            }
            if (p === "next-nav") {
              return {
                resolveDir,
                contents: `import { useState, useEffect } from 'react';
                  export function usePathname() {
                    const [p, setP] = useState(location.pathname);
                    useEffect(() => {
                      const u = () => setP(location.pathname);
                      window.addEventListener('popstate', u);
                      window.addEventListener('august-nav', u);
                      return () => { window.removeEventListener('popstate', u); window.removeEventListener('august-nav', u); };
                    }, []);
                    return p;
                  }
                  export function useSearchParams() { return new URLSearchParams(location.search); }
                  export function useRouter() {
                    return {
                      push: (h) => { history.pushState({}, '', h); window.dispatchEvent(new Event('august-nav')); },
                      replace: (h) => { history.replaceState({}, '', h); window.dispatchEvent(new Event('august-nav')); },
                    };
                  }`,
                loader: "jsx",
              };
            }
            if (p === "auth-boundary") {
              return {
                resolveDir,
                contents: `export function useAccount() { return { id: 'u1', email: 'test@august.local', user_metadata: { given_name: 'Aaditya' } }; }`,
                loader: "js",
              };
            }
            if (p === "fc") {
              return { resolveDir, contents: `export function openGlobalCapture() {}`, loader: "js" };
            }
            return {
              resolveDir,
              contents: `export function CalendarControl(){return null} export function AndroidDownload(){return null} export function ThemeToggle(){return null}`,
              loader: "jsx",
            };
          });
        },
      },
    ],
  });

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      timezoneId: "Asia/Kolkata",
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => {
      console.error("PAGE ERROR:", err);
      process.exitCode = 1;
    });

    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());

      if (url.pathname === "/api/work") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ items: workItems, flows: {} }),
        });
      }
      if (url.pathname === "/api/tasks") {
        if (req.method() === "PATCH") {
          const patch = req.postDataJSON();
          const t = tasks.find((x) => x.id === patch.item_id);
          if (t) {
            if (patch.completed !== undefined) t.completed = patch.completed;
            if (Array.isArray(patch.subtasks)) t.subtasks = patch.subtasks;
            t.updated_at = new Date().toISOString();
          }
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ task: t }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ tasks }),
        });
      }
      if (url.pathname === "/api/notes" && req.method() === "DELETE") {
        const noteId = url.searchParams.get("id");
        const idx = rows.findIndex((r) => r.note === noteId);
        if (idx >= 0) rows.splice(idx, 1);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true }),
        });
      }
      if (url.pathname === "/api/universe") {
        const world = currentWorld();
        if (req.method() === "GET") {
          if (url.searchParams.get("badge") === "1") {
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ count: 0 }) });
          }
          const view = url.searchParams.get("view");
          if (view === "overview") {
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                snapshot: getCurrentLifeSnapshot(world, { recentDays: 14 }),
                developments: getRecentDevelopments(world, { recentDays: 14 }),
                forgotten: getForgottenIntentions(world),
                resume: getResumeSnapshots(world),
                evolution: getEvolutionOverview(world),
                changes: null,
                organization: { state: "organized", pendingCount: 0, failedCount: 0, hasContext: true },
              }),
            });
          }
          if (view === "activities") {
            const activities = buildActivities(world, { timezone: "Asia/Kolkata" }).map((a) => ({
              ...a,
              history: a.history.slice(-40),
              unresolvedIssueCount: a.unresolvedIssues.length,
            }));
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ activities }) });
          }
          if (view === "activity") {
            const id = url.searchParams.get("id") || "";
            const tz = url.searchParams.get("timezone") || "Asia/Kolkata";
            const detail = getActivityDetail(world, id, { timezone: tz });
            return route.fulfill({
              status: detail ? 200 : 404,
              contentType: "application/json",
              body: JSON.stringify(detail || { error: "Not found" }),
            });
          }
        }
        if (req.method() === "POST") {
          const body = req.postDataJSON() || {};
          if (body.action === "quick_action_log") {
            const item = world.items.find((i) => i.id === body.target);
            const payload = JSON.parse(body.value);
            const normalized = normalizeQuickAction({
              id: payload.actionId,
              label: payload.label,
              behavior: payload.behavior,
              incrementCounter: payload.incrementCounter,
            });
            const fact = buildQuickActionFact({
              activityName: item.name,
              activityKind: item.kind,
              activityPaths: item.history[0]?.paths || [["Personal"]],
              action: normalized,
              optionalNote: payload.note,
              count: payload.count || 1,
              checkInState: payload.checkInState,
              skipReason: payload.skipReason,
            });
            const obsId = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const noteId = `note-${obsId}`;
            rows.push({ ...fact, id: obsId, note: noteId, subject: item.id, at: payload.occurredAt || new Date().toISOString() });
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ok: true, observationId: obsId, noteId, activityId: item.id }),
            });
          }
          if (body.action === "update_quick_action") {
            const payload = JSON.parse(body.value);
            const existing = rows.find((r) => r.id === body.target);
            if (existing && existing.semantics) {
              if (payload.checkInState === "not_done") {
                existing.semantics.kind = "not_performed";
                existing.semantics.performed = false;
                existing.summary = `Not today${payload.skipReason ? ` — ${payload.skipReason}` : ""}`;
              } else if (payload.checkInState === "intentional_rest") {
                existing.semantics.kind = "skipped";
                existing.semantics.performed = false;
                existing.summary = "Rest day";
              }
            }
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
          }
          changes.push({ action: body.action, target: body.target, value: body.value });
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
        }
      }
      if (url.pathname === "/app.js") {
        return route.fulfill({ status: 200, contentType: "application/javascript", body: bundle.outputFiles[0].text });
      }
      if (url.pathname === "/app.css") {
        return route.fulfill({ status: 200, contentType: "text/css", body: css.css });
      }
      if (url.origin === "http://august.test") {
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><style>:root{--font-lora:Georgia,serif;--font-dm-sans:system-ui,-apple-system,sans-serif;}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`,
        });
      }
      return route.abort();
    });

    // 1. HOME (verify zero manual workspace creation, check-ins, Today moved forward!)
    await page.goto("http://august.test/");
    await page.waitForSelector('h2:has-text("Today\'s check-ins")');
    const homeText = await page.locator("body").innerText();
    assert.ok(!homeText.includes("New workspace"), "No manual New workspace button anywhere");
    assert.ok(!homeText.includes("Start a workspace"), "No Start a workspace link anywhere");
    assert.ok(homeText.includes("Today, you moved"), "Home shows real progress summary");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "ref_1_home.png"), fullPage: true });

    // 2. MY WORLD (verify rich activity-specific progress, zero New workspace button!)
    await page.goto("http://august.test/world");
    await page.waitForSelector('text=Vestibular exercise');
    const worldText = await page.locator("body").innerText();
    assert.ok(!worldText.includes("New workspace"), "My World must not contain New workspace");
    assert.ok(worldText.includes("First session completed") && worldText.includes("Today ✓"), "Vestibular exercise shows exact status");
    assert.ok(worldText.includes("2 unresolved issues · 1 implementation awaiting testing"), "GestureOS shows open issues + testing");
    assert.ok(worldText.includes("Profile setup · 1 of 4 steps done"), "Freelancer Profile shows step progress");
    assert.ok(worldText.includes("Last development · AWS installation completed"), "SignalDesk shows last development");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "ref_2_my_world.png"), fullPage: true });

    // 3. FREELANCER PROFILE SETUP WORKSPACE (zero Career job-search buttons!)
    await page.click('a:has-text("Freelancer Profile")');
    await page.waitForSelector('h1:has-text("Freelancer Profile")');
    await page.waitForSelector('text=1 of 4 steps completed');
    const fpText = await page.locator("main").innerText();
    assert.ok(!fpText.includes("Applied"), "Must NOT show Applied button on Freelancer Profile");
    assert.ok(!fpText.includes("Interview scheduled"), "Must NOT show Interview scheduled");
    assert.ok(!fpText.includes("Paste report"), "Must NOT show Paste report");
    assert.ok(fpText.includes("Verify phone number"), "Shows real setup checklist step");
    assert.ok(fpText.includes("Freelancer Showcase 3D Video"), "Shows linked creative deliverable");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "ref_3_freelancer_profile.png"), fullPage: true });

    // 4. VESTIBULAR EXERCISE CALM WORKSPACE (no fire emoji, no Yoga habit mantra, no milestones!)
    await page.click('#app-sidebar a:has-text("Vestibular exercise")');
    await page.waitForSelector('h1:has-text("Vestibular exercise")');
    const vestText = await page.locator("main").innerText();
    assert.ok(!vestText.includes("I'd like to practise daily, with room for days off."), "Must NOT blindly copy Yoga's habit sentence");
    assert.ok(!vestText.includes("You trained today"), "Must NOT use gym phrasing");
    assert.ok(!vestText.includes("Milestones earned"), "Must NOT gamify health routine");
    assert.ok(vestText.includes("You recorded your first session today."));
    assert.ok(vestText.includes("Record how I felt"));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "ref_4_vestibular_exercise.png"), fullPage: true });

    // 5. YOGA NONCOMPLETION ("Not today" -> NO invented rest day, optional reason chips!)
    await page.click('#app-sidebar a:has-text("Yoga")');
    await page.waitForSelector('h1:has-text("Yoga")');
    await page.click('button:has-text("Not today")');
    await page.waitForSelector('text=Anything you\'d like to remember?');
    await page.mouse.move(10, 10);
    await page.waitForTimeout(250);
    const yogaText = await page.locator("main").innerText();
    assert.ok(yogaText.includes("No practice recorded for today."), "Factual noncompletion copy");
    assert.ok(!yogaText.includes("Nothing resets"), "No artificial celebratory wording on noncompletion");
    assert.ok(!yogaText.includes("I practised anyway"), "No awkward phrasing");
    assert.ok(yogaText.includes("Forgot") && yogaText.includes("Busy") && yogaText.includes("Rest day"), "Optional reason chips visible");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "ref_5_yoga_not_today.png"), fullPage: true });

    console.log("ALL 5 REFINEMENT CHROMIUM ACCEPTANCE CHECKS PASSED!");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
