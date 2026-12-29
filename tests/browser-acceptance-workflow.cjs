// Part 11 — Real Chromium Playwright Acceptance Workflow
// Verifies the exact 4-item isolated account end-to-end against real React pages & domain modules:
// 1. Yoga (recurring habit, 0 sessions)
// 2. Vestibular exercise (health routine, 1 session today)
// 3. Freelancer Profile (setup checklist, 4 steps)
// 4. College project form (high-priority finite task due in 3 days, including legacy recurrence="once" reconciliation!)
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

function todayIso(hour = 6, minute = 0) {
  const d = new Date();
  d.setUTCHours(hour, minute, 0, 0);
  if (d.getTime() > Date.now()) d.setTime(Date.now() - 300_000);
  return d.toISOString();
}

function daysFromNowIso(days, hour = 16) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 30, 0, 0);
  return d.toISOString();
}

function daysAgoIso(days, hour = 8) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString();
}

(async () => {
  const dueIn3Days = daysFromNowIso(3, 16);
  const rows = [];
  const changes = [];
  const workItems = [];

  const tasks = [
    {
      id: "task-college-form",
      title: "College project form",
      content: "College project form to be filled within next 3 days - priority !",
      due_at: dueIn3Days,
      priority: "high",
      kind: "task",
      completed: false,
      completed_at: null,
      updated_at: todayIso(5, 30),
      created_at: todayIso(5, 30),
      tags: ["college", "priority"],
      subtasks: [],
    },
    {
      id: "task-fp-setup",
      title: "Set up Freelancer Profile",
      content: "Complete Freelancer account setup and prepare showcase video",
      due_at: null,
      kind: "task",
      completed: false,
      completed_at: null,
      updated_at: daysAgoIso(1, 9),
      created_at: daysAgoIso(1, 9),
      tags: ["freelancer"],
      subtasks: [
        { id: "st-1", title: "Fill in main profile details", completed: false },
        { id: "st-2", title: "Choose a professional title", completed: false },
        { id: "st-3", title: "Verify phone number", completed: false },
        { id: "st-4", title: "Create 3D showcase video", completed: false },
      ],
    },
  ];

  // 1. Yoga (0 sessions)
  const yogaObs = observations("note-yoga", daysAgoIso(1, 7), [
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
      objectiveHint: "recurring_practice",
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

  // 2. Vestibular exercise (1 session today)
  const vestObs = observations("note-vest", todayIso(6, 15), [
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
      objectiveHint: "health_routine",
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

  // 3. Freelancer Profile (setup checklist)
  const freeObs = observations("note-fp", daysAgoIso(1, 10), [
    {
      name: "Freelancer Profile",
      kind: "profile",
      alias: "Freelancer profile",
      quote: "Setting up my Freelancer profile — fill in main details, pick title, verify phone, create 3D showcase video.",
      owner: "self",
      intent: "setting up profile",
      status: "In progress",
      paths: [["Career"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      objectiveHint: "setup_onboarding",
      role: "mention",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Setting up Freelancer profile and showcase",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
      semantics: null,
    },
  ])[0];

  // 4. College project form — seeded with LEGACY recurrence.frequency="once" to prove safe live reconciliation!
  const collegeObs = observations("note-college", todayIso(5, 30), [
    {
      name: "College project form",
      kind: "task",
      alias: "College project form",
      quote: "College project form to be filled within next 3 days - priority !",
      owner: "self",
      intent: "fill out college project form",
      status: "Pending",
      paths: [["Education", "College"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "finite_task",
      priority: "high",
      objectiveHint: "finite_responsibility",
      role: "intention",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Filling out college project form within three days",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
      semantics: {
        ...baseSem,
        kind: "commitment",
        performed: false,
        recurrence: { frequency: "once", interval: 1, flexible: false, flexibilityNote: "" },
        scheduledFor: dueIn3Days,
      },
    },
  ])[0];

  rows.push(yogaObs, vestObs, freeObs, collegeObs);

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
        import SettingsPage from './src/app/settings/page';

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
          else if (route === '/settings') content = <SettingsPage />;
          else if (route.startsWith('/activities/')) {
            const id = decodeURIComponent(route.slice('/activities/'.length));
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
              // Exact Google initials case from production screenshot ("Nd")!
              return {
                resolveDir,
                contents: `export function useAccount() { return { id: 'u1', email: 'ndsolanki19121949@gmail.com', user_metadata: { given_name: 'Nd', full_name: 'Nd Solanki' } }; }`,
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

      if (url.pathname === "/api/auth/session") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: { email: "ndsolanki19121949@gmail.com" } }),
        });
      }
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
                preferredName: world.preferredName || "",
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
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(world) });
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

    // STEP 1: Initial Home load
    await page.goto("http://august.test/");
    await page.waitForSelector('h2:has-text("Needs your attention")');
    await page.waitForSelector('h2:has-text("Today\'s routines")');

    const greeting = await page.locator("h1").innerText();
    assert.ok(!greeting.includes("Nd"), `Greeting must NOT contain initials "Nd", got: ${greeting}`);

    const attentionSec = await page.locator('section[aria-labelledby="attention-heading"]').innerText();
    assert.ok(attentionSec.includes("College project form"), "College project form must appear in Needs your attention");
    assert.ok(attentionSec.includes("Priority"), "Priority badge must show");
    assert.ok(attentionSec.includes("3 days remaining"), "Exact remaining days must show");
    assert.ok(attentionSec.includes("Marked as a priority."), "Explicit priority line must show");

    const continueSec = await page.locator('section[aria-labelledby="continue-heading"]').innerText();
    assert.ok(continueSec.includes("Freelancer Profile"), "Freelancer Profile must appear in Continue");
    assert.ok(continueSec.includes("4 steps to finish"), "Freelancer Profile must show 4 steps to finish");

    const routinesSec = await page.locator('section[aria-labelledby="routines-heading"]').innerText();
    assert.ok(routinesSec.includes("Yoga"), "Yoga must appear in Today's routines");
    assert.ok(routinesSec.includes("Vestibular exercise"), "Vestibular exercise must appear in Today's routines");
    assert.ok(!routinesSec.includes("College project form"), "College project form must NEVER appear in Today's routines");
    assert.ok(!routinesSec.includes("Freelancer Profile"), "Freelancer Profile must NEVER appear in Today's routines");

    await page.screenshot({ path: path.join(ARTIFACT_DIR, "acc_1_home_initial.png"), fullPage: true });
    console.log("✔ Step 1 passed: Initial Home ranking, greeting guard, and section separation verified.");

    // STEP 2: Click "Not today" on Yoga -> inline reason picker appears inside Yoga row
    const yogaRow = page.locator(`[data-testid="routine-row-${yogaObs.subject}"]`);
    await yogaRow.getByRole("button", { name: "Not today" }).click();
    await page.waitForSelector(`[data-testid="inline-reason-picker-${yogaObs.subject}"]`);

    const yogaRowTextAfterNotToday = await yogaRow.innerText();
    assert.ok(!yogaRowTextAfterNotToday.includes("Did you practise today?"), "Question must disappear immediately after Not today");
    assert.ok(yogaRowTextAfterNotToday.includes("No practice today."), "Inline status must confirm No practice today");
    assert.ok(yogaRowTextAfterNotToday.includes("Busy"), "Inline reason chips must render inside Yoga row");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "acc_2_yoga_not_today_inline.png"), fullPage: true });
    console.log("✔ Step 2 passed: Inline reason picker inside Yoga row verified.");

    // STEP 3: Select "Busy", then HARD RELOAD -> question & chips gone, shows "Not practised today · Busy" + [Change]
    await yogaRow.getByRole("button", { name: "Busy" }).click();
    await page.waitForFunction(
      (id) => {
        const el = document.querySelector(`[data-testid="routine-status-${id}"]`);
        return el && el.textContent && el.textContent.includes("Not practised today · Busy");
      },
      yogaObs.subject,
    );

    await page.reload();
    await page.waitForSelector(`[data-testid="routine-row-${yogaObs.subject}"]`);
    const yogaTextAfterReload = await page.locator(`[data-testid="routine-row-${yogaObs.subject}"]`).innerText();
    assert.ok(yogaTextAfterReload.includes("Not practised today · Busy"), `Expected "Not practised today · Busy" after reload, got: ${yogaTextAfterReload}`);
    assert.ok(yogaTextAfterReload.includes("Change"), "Change button must appear after reload");
    assert.ok(!yogaTextAfterReload.includes("Did you practise today?"), "Prompt must NOT reappear after reload");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "acc_3_yoga_busy_after_reload.png"), fullPage: true });
    console.log("✔ Step 3 passed: Busy reason persists across hard reload with zero contradictory prompt.");

    // STEP 4: Open Yoga workspace -> verify consistent state ("Not practised today · Busy")
    await page.goto(`http://august.test/activities/${encodeURIComponent(yogaObs.subject)}`);
    await page.waitForSelector('h1:has-text("Yoga")');
    const yogaWorkspaceText = await page.locator("body").innerText();
    assert.ok(yogaWorkspaceText.includes("Not practised today · Busy"), "Yoga workspace must agree with Home state");
    assert.ok(!yogaWorkspaceText.includes("Did you practise today?"), "Yoga workspace must not re-ask today's question");
    console.log("✔ Step 4 passed: Yoga workspace matches Home daily state.");

    // STEP 5: Open College project form directly -> finite responsibility view (NO practice garden!)
    await page.goto(`http://august.test/activities/${encodeURIComponent(collegeObs.subject)}`);
    await page.waitForSelector('h1:has-text("College project form")');
    const colWorkspaceText = await page.locator("body").innerText();
    assert.ok(colWorkspaceText.includes("FINITE RESPONSIBILITY"), "College form must render as Finite responsibility");
    assert.ok(!colWorkspaceText.includes("I'd like to practise once"), "Must NEVER display 'I'd like to practise once'");
    assert.ok(!colWorkspaceText.includes("Did you practise today?"), "Must NEVER display practice prompt");
    assert.ok(!colWorkspaceText.includes("Rest day"), "Must NEVER display Rest day button");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "acc_4_college_form_responsibility.png"), fullPage: true });
    console.log("✔ Step 5 passed: Reconciled College project form workspace verified.");

    // STEP 6: Return to Home, Change Yoga -> Log a session, complete 1 Freelancer step, complete College form -> reload
    await page.goto("http://august.test/");
    await page.waitForSelector(`[data-testid="routine-row-${yogaObs.subject}"]`);

    // Change Yoga -> Log a session
    await page.locator(`[data-testid="routine-row-${yogaObs.subject}"]`).getByRole("button", { name: "Change" }).click();
    await page.waitForSelector(`[data-testid="change-panel-${yogaObs.subject}"]`);
    await page.locator(`[data-testid="change-panel-${yogaObs.subject}"]`).getByRole("button", { name: "Log a session" }).click();
    await page.waitForFunction(
      (id) => {
        const el = document.querySelector(`[data-testid="routine-status-${id}"]`);
        return el && el.textContent && el.textContent.includes("First session completed");
      },
      yogaObs.subject,
    );

    // Complete 1 Freelancer Profile step
    await page.locator(`[data-testid="continue-item-${freeObs.subject}"]`).getByRole("button", { name: /Done:/ }).click();
    await page.waitForFunction(
      (id) => {
        const el = document.querySelector(`[data-testid="continue-item-${id}"]`);
        return el && el.textContent && el.textContent.includes("3 of 4 steps pending");
      },
      freeObs.subject,
    );

    // Complete College project form
    await page.locator('section[aria-labelledby="attention-heading"]').getByRole("button", { name: "Mark complete" }).click();
    await page.waitForFunction(() => !document.querySelector('section[aria-labelledby="attention-heading"]'));

    // Reload to prove persistence
    await page.reload();
    await page.waitForSelector('h2:has-text("Today\'s routines")');
    const finalHomeText = await page.locator("body").innerText();
    assert.ok(!finalHomeText.includes("Needs your attention"), "Completed College form must be removed from Needs your attention");
    assert.ok(finalHomeText.includes("3 of 4 steps pending"), "Freelancer Profile must persist 3 of 4 steps pending");
    assert.ok(finalHomeText.includes("Today, you moved"), "Moved forward section must reflect completions");
    assert.ok(finalHomeText.includes("College project form"), "Completed College form must appear in What moved forward");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "acc_5_home_after_completions.png"), fullPage: true });
    console.log("✔ Step 6 passed: Yoga Change -> Log session, Freelancer step completion, and College form completion all persist across reload.");

    // STEP 7: Settings -> set Preferred display name -> return to Home
    await page.goto("http://august.test/settings");
    await page.waitForSelector("#preferred-name-input");
    await page.fill("#preferred-name-input", "Aaditya");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForSelector('text=Home will greet you as Aaditya.');

    await page.goto("http://august.test/");
    await page.waitForSelector("h1");
    const personalizedGreeting = await page.locator("h1").innerText();
    assert.ok(personalizedGreeting.includes("Aaditya"), `Expected personalized greeting with Aaditya, got: ${personalizedGreeting}`);
    console.log("✔ Step 7 passed: Preferred display name persists to Home greeting:", personalizedGreeting);
  } finally {
    await browser.close();
  }
})();
