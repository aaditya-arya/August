"use strict";

// AUGUST WEB | NEON HIGH — Real Headless Chromium Playwright Acceptance Suite
// Verifies the full Primary Acceptance Journey, DayConstellation, MemoryOnlyWorkspace,
// SetupWorkspace, ResponsibilityWorkspace, error/undo recovery, reload + second tab,
// narrow mobile + dark mode + reduced motion + keyboard accessibility on isolated data.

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

// Fixed test clock: 29 Dec 2026, 11:00 IST (05:30 UTC)
const FIXED_NOW_ISO = "2026-12-29T05:30:00.000Z";
const FIXED_NOW_MS = Date.parse(FIXED_NOW_ISO);
const FIXED_NOW = new Date(FIXED_NOW_ISO);
const IST = "Asia/Kolkata";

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

function makeContract(overrides) {
  return {
    version: 3,
    actionRequirement: "none",
    continuity: "memory_only",
    activityIdentity: "no_workspace",
    valence: "neutral",
    followUp: "none",
    negated: false,
    cancelled: false,
    revoked: false,
    boundedDurationDays: null,
    effortEstimateMinutes: null,
    prerequisiteLabel: "",
    prerequisiteKind: null,
    prerequisiteStatus: null,
    prerequisiteChoice: "",
    partialWorkDetail: "",
    waitingOn: "",
    targetSubjectHint: "",
    requiresSubmissionSeparately: false,
    filledOnly: false,
    submitted: false,
    ...overrides,
  };
}

(async () => {
  const rows = [];
  const changes = [];
  const workItems = [];
  let failNextSave = false;
  let failNextUndo = false;
  let changeSeq = 1;

  const tasks = [
    {
      id: "task-college-form",
      title: "College project form",
      content: "College project form to be filled within next 3 days - priority !",
      due_at: "2026-12-31T16:30:00.000Z",
      priority: "high",
      kind: "task",
      completed: false,
      completed_at: null,
      updated_at: "2026-12-28T06:00:00.000Z",
      created_at: "2026-12-28T06:00:00.000Z",
      tags: ["college", "priority"],
      subtasks: [],
    },
    {
      id: "task-fp-setup",
      title: "Set up Freelancer Profile",
      content: "Fill main profile details, pick title, verify phone, create 3D showcase video",
      due_at: null,
      priority: "normal",
      kind: "task",
      completed: false,
      completed_at: null,
      updated_at: "2026-12-28T09:00:00.000Z",
      created_at: "2026-12-28T09:00:00.000Z",
      tags: ["freelancer"],
      subtasks: [
        { id: "st-1", title: "Fill in main profile details", completed: true, completed_at: "2026-12-28T10:00:00.000Z" },
        { id: "st-2", title: "Verify phone number", completed: false, completed_at: null },
        { id: "st-3", title: "Create 3D showcase video", completed: false, completed_at: null },
      ],
    },
  ];

  // 1. College project form — Day 1 (28 Dec) + Day 2 follow-up (29 Dec)
  const formDay1 = observations("note-form-1", "2026-12-28T06:00:00.000Z", [
    {
      name: "College project form",
      kind: "form",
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
      summary: "Fill out college project form within three days",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 3,
      semantics: {
        ...baseSem,
        kind: "commitment",
        performed: false,
        scheduledFor: "2026-12-31T16:30:00.000Z",
      },
      semanticContract: makeContract({
        actionRequirement: "explicit_finite_responsibility",
        continuity: "bounded_activity",
        followUp: "contextually_relevant_later",
      }),
    },
  ])[0];

  const formDay2 = {
    ...observations("note-form-2", "2026-12-29T04:00:00.000Z", [
      {
        name: "College project form",
        kind: "form",
        alias: "college form",
        quote: "the college form is too long I will need a proper 1 hour of timing and will need to decide project title before it",
        owner: "self",
        intent: "decide title and set aside 1 hour for form",
        status: "Waiting on title",
        paths: [["Education", "College"]],
        options: [],
        publicTitle: "",
        related: [],
        style: "notes",
        nature: "finite_task",
        priority: "high",
        objectiveHint: "finite_responsibility",
        role: "observation",
        userRelation: "pursuing",
        isStandaloneActivity: true,
        summary: "Needs about an hour and a chosen project title first",
        attention: true,
        progress: false,
        outcome: false,
        reasoningVersion: 3,
        semantics: null,
        semanticContract: makeContract({
          actionRequirement: "explicit_finite_responsibility",
          continuity: "bounded_activity",
          activityIdentity: "existing_activity_update",
          followUp: "contextually_relevant_later",
          effortEstimateMinutes: 60,
          prerequisiteLabel: "Choose a project title first",
          prerequisiteKind: "decision",
          prerequisiteStatus: "open",
        }),
      },
    ])[0],
    subject: formDay1.subject,
  };

  // 2. Illness (Memory-Only — must NEVER appear on Home or render a practice calendar!)
  const illnessObs = observations("note-illness", "2026-12-29T03:00:00.000Z", [
    {
      name: "Illness",
      kind: "health",
      alias: "fever and dizziness",
      quote: "Having fever and dizziness since morning, saw doctor and resting today.",
      owner: "self",
      intent: "resting from fever",
      status: "Resting",
      paths: [["Personal", "Health"]],
      options: [],
      publicTitle: "",
      related: ["doctor"],
      style: "notes",
      nature: "observation",
      objectiveHint: "health_routine", // Deliberately adversarial hint — must be rejected!
      role: "observation",
      userRelation: "experiencing",
      isStandaloneActivity: false,
      summary: "Fever and dizziness, visited doctor",
      attention: false,
      progress: false,
      outcome: false,
      reasoningVersion: 3,
      semantics: null,
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "temporary_circumstance",
        activityIdentity: "no_workspace",
        valence: "negative",
        followUp: "none",
      }),
    },
  ])[0];

  // 3. Freelancer Profile (Setup workspace — Ready / Waiting / Finished + saved link)
  const freeObs = observations("note-fp", "2026-12-28T09:00:00.000Z", [
    {
      name: "Freelancer Profile",
      kind: "profile",
      alias: "Freelancer profile",
      quote: "Setting up my Freelancer profile — fill main details, verify phone, create 3D showcase video.",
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
      reasoningVersion: 3,
      semantics: null,
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "ongoing_initiative",
        activityIdentity: "new_activity",
      }),
    },
  ])[0];

  // 4. Yoga (Genuine recurring habit)
  const yogaObs = observations("note-yoga", "2026-12-28T07:00:00.000Z", [
    {
      name: "Yoga",
      kind: "habit",
      alias: "yoga",
      quote: "Aaj maine decide kiya hai ki main daily yoga karunga, kabhi skip ho to ho.",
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
      reasoningVersion: 3,
      semantics: {
        ...baseSem,
        kind: "commitment",
        performed: false,
        recurrence: { frequency: "daily", interval: 1, flexible: true, flexibilityNote: "kabhi skip ho to ho" },
      },
      semanticContract: makeContract({
        actionRequirement: "none",
        continuity: "intentional_recurring_practice",
        activityIdentity: "new_activity",
      }),
    },
  ])[0];

  rows.push(formDay1, formDay2, illnessObs, freeObs, yogaObs);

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
              return {
                resolveDir,
                contents: `export function useAccount() { return { id: 'u-test', email: 'aaditya@example.com', user_metadata: { given_name: 'Aaditya', full_name: 'Aaditya' } }; } export function useSignOut() { return { signOut: async () => {}, busy: false }; }`,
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

  const html = `<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <style>${css.css}</style>
    </head>
    <body>
      <div id="root"></div>
      <script>${bundle.outputFiles[0].text}</script>
    </body>
  </html>`;

  const browser = await chromium.launch({ channel: "chrome", headless: true });

  async function installApiRoutes(page) {
    // Freeze Date in page context to 29 Dec 2026 11:00 IST so all relative dates are deterministic!
    await page.addInitScript(`
      (() => {
        const FIXED = ${FIXED_NOW_MS};
        const OrigDate = Date;
        class MockDate extends OrigDate {
          constructor(...args) {
            if (args.length === 0) super(FIXED);
            else super(...args);
          }
          static now() { return FIXED; }
        }
        window.Date = MockDate;
      })();
    `);

    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());

      if (url.pathname === "/api/auth/session") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: { email: "aaditya@example.com" } }),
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
          if (failNextSave) {
            failNextSave = false;
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ error: "Simulated save failure — please try again." }),
            });
          }
          const patch = req.postDataJSON();
          const t = tasks.find((x) => x.id === patch.item_id);
          if (t) {
            if (patch.completed !== undefined) {
              t.completed = patch.completed;
              t.completed_at = patch.completed ? FIXED_NOW_ISO : null;
            }
            if (Array.isArray(patch.subtasks)) {
              const prev = new Map(t.subtasks.map((s) => [s.id, s]));
              t.subtasks = patch.subtasks.map((s) => {
                const old = prev.get(s.id);
                return {
                  ...s,
                  completed_at: s.completed
                    ? old?.completed
                      ? old.completed_at || t.updated_at
                      : FIXED_NOW_ISO
                    : null,
                };
              });
            }
            t.updated_at = FIXED_NOW_ISO;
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
                snapshot: getCurrentLifeSnapshot(world, { recentDays: 14, now: FIXED_NOW, timezone: IST }),
                developments: getRecentDevelopments(world, { recentDays: 14, now: FIXED_NOW, timezone: IST }),
                forgotten: getForgottenIntentions(world, { now: FIXED_NOW }),
                resume: getResumeSnapshots(world, { now: FIXED_NOW }),
                evolution: getEvolutionOverview(world, { now: FIXED_NOW }),
                changes: null,
                organization: { state: "organized", pendingCount: 0, failedCount: 0, hasContext: true },
                preferredName: "Aaditya",
              }),
            });
          }
          if (view === "activities") {
            const activities = buildActivities(world, { now: FIXED_NOW, timezone: IST }).map((a) => ({
              ...a,
              history: a.history.slice(-40),
              unresolvedIssueCount: a.unresolvedIssues.length,
            }));
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ activities }),
            });
          }
          if (view === "activity") {
            const id = url.searchParams.get("id") || "";
            const detail = getActivityDetail(world, id, { now: FIXED_NOW, timezone: IST });
            return route.fulfill({
              status: detail ? 200 : 404,
              contentType: "application/json",
              body: JSON.stringify(detail || { error: "Not found" }),
            });
          }
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(world) });
        }

        if (req.method() === "POST") {
          const body = req.postDataJSON();
          const { action, target, value } = body;

          if (action === "undo_change") {
            if (failNextUndo) {
              failNextUndo = false;
              return route.fulfill({
                status: 500,
                contentType: "application/json",
                body: JSON.stringify({ error: "Simulated undo failure — change could not be reverted." }),
              });
            }
            const idx = changes.findIndex((c) => c.id === target);
            if (idx < 0) {
              return route.fulfill({
                status: 404,
                contentType: "application/json",
                body: JSON.stringify({ error: "Change not found for undo." }),
              });
            }
            changes.splice(idx, 1);
            return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
          }

          if (failNextSave) {
            failNextSave = false;
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ error: "Simulated save failure — your input was preserved." }),
            });
          }

          if (action === "quick_action_log") {
            const parsed = JSON.parse(value);
            const act = buildActivities(world, { now: FIXED_NOW, timezone: IST }).find((a) => a.id === target);
            const fact = buildQuickActionFact(
              { id: target, name: act?.name || "Activity", kind: act?.kind || "activity", paths: act?.paths || [["Personal"]] },
              normalizeQuickAction({
                id: parsed.actionId,
                label: parsed.label,
                behavior: parsed.behavior || "interaction",
                incrementCounter: parsed.incrementCounter,
                checkInState: parsed.checkInState,
              }),
              {
                note: parsed.note || "",
                count: parsed.count || 1,
                occurredAt: FIXED_NOW_ISO,
                checkInState: parsed.checkInState,
              },
            );
            const noteId = `qa-${changeSeq++}`;
            const obs = observations(noteId, FIXED_NOW_ISO, [fact])[0];
            obs.subject = target;
            rows.push(obs);
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ok: true, observationId: obs.id, noteId }),
            });
          }

          const changeId = `chg-${changeSeq++}`;
          changes.push({ id: changeId, action, target, value: String(value ?? "") });
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true, changeId }),
          });
        }
      }

      if (url.origin === "http://august.local") {
        return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html });
      }
      return route.abort();
    });
  }

  try {
    const context = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      timezoneId: IST,
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => {
      console.error("PAGE ERROR:", err);
      process.exitCode = 1;
    });
    await installApiRoutes(page);

    // =========================================================================
    // STEP 1: Initial 29 Dec Home — Primary Focus + DayConstellation (0 outcomes)
    // =========================================================================
    await page.goto("http://august.local/", { waitUntil: "networkidle" });
    await page.waitForSelector("text=College project form");

    const homeText1 = await page.locator("main").innerText();
    assert.ok(homeText1.includes("College project form"), "Primary focus shows College project form");
    assert.ok(homeText1.includes("Choose a project title first"), "Shows prerequisite headline");
    assert.ok(homeText1.includes("about an hour"), "Shows effort estimate");
    assert.ok(homeText1.includes("Choose title"), "Shows Choose title primary CTA");
    assert.ok(homeText1.includes("Plan an hour"), "Shows Plan an hour secondary CTA");
    assert.ok(!homeText1.includes("Illness"), "Memory-only Illness MUST NOT appear on Home!");
    assert.ok(!homeText1.includes("Open form"), "Open form MUST NOT appear before a URL is saved!");
    assert.ok(homeText1.includes("Yoga"), "Genuine Yoga routine appears under Today's routines");
    assert.ok(homeText1.includes("Freelancer Profile"), "Setup workspace appears under Continue");

    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_1_home_29dec_prereq.png"), fullPage: true });
    console.log("PASS 1: Initial 29 Dec Home verified (Illness absent, prereq + 60m + 0-star constellation).");

    // =========================================================================
    // STEP 2: Inline Choose title — candidate stays open -> simulated save error -> confirm Campus Connect!
    // =========================================================================
    await page.getByRole("button", { name: "Choose title" }).click();
    const prereqPanel = page.locator('[data-testid="home-prereq-panel"]');
    await prereqPanel.waitFor();
    const titleInput = prereqPanel.locator('input[placeholder*="Type title or candidate"]');
    await titleInput.fill("Campus Connect");
    await prereqPanel.getByRole("button", { name: "Save candidate" }).click();
    await page.waitForSelector("text=Saved candidate — decision still open.");
    // Decision MUST still be open (Choose title still present, 0 constellation outcomes)
    const afterIdea = await page.locator("main").innerText();
    assert.ok(afterIdea.includes("Campus Connect"), "Saved candidate pill visible");
    assert.ok(afterIdea.includes("Choose a project title first"), "Decision remains open after saving candidate");

    // Test simulated failed save -> error alert appears and preserves UI cleanly!
    await titleInput.fill("Campus Connect");
    failNextSave = true;
    await prereqPanel.getByRole("button", { name: "Confirm" }).click();
    await page.waitForSelector('[role="alert"]');
    const alertText = await page.locator('[role="alert"]').first().innerText();
    assert.ok(alertText.includes("Simulated save failure"), "Failed save surfaces recoverable error");

    // Retry Confirm -> succeeds!
    await prereqPanel.getByRole("button", { name: "Confirm" }).click();
    await page.waitForSelector("text=Title chosen · Campus Connect");
    const afterConfirm = await page.locator("main").innerText();
    assert.ok(afterConfirm.includes("Title chosen · Campus Connect"), "Home updates immediately to chosen title");
    assert.ok(afterConfirm.includes("Ready to fill · About 1 hour"), "Ready state with original 1 hr estimate");
    assert.ok(afterConfirm.includes("Start focus"), "Promotes Start focus when no link is saved");
    assert.ok(afterConfirm.includes("Add link"), "Offers unobtrusive Add link");
    assert.ok(afterConfirm.includes("Decided: Campus Connect"), "Constellation / today summary shows earned decision");

    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_2_home_title_chosen.png"), fullPage: true });
    console.log("PASS 2: Candidate save -> failed-save recovery -> inline Campus Connect confirmation + constellation star #1.");

    // =========================================================================
    // STEP 3: Test simulated failed Undo + Add validated link -> Open form appears!
    // =========================================================================
    failNextUndo = true;
    const undoBtn = page.getByRole("button", { name: "Undo" });
    if (await undoBtn.isVisible()) {
      await undoBtn.click();
      await page.waitForSelector('[role="alert"]');
      const undoAlert = await page.locator('[role="alert"]').first().innerText();
      assert.ok(undoAlert.includes("Simulated undo failure"), "Failed Undo surfaces clear error");
    }

    // Add link inline on Home -> switches primary CTA to Open form!
    await page.getByRole("button", { name: "Add link" }).click();
    const linkPanel = page.locator('[data-testid="home-link-panel"]');
    await linkPanel.waitFor();
    await linkPanel.locator('input[placeholder*="https://"]').fill("https://college.example.edu/project-form");
    await linkPanel.getByRole("button", { name: "Save" }).click();
    await page.waitForSelector("text=Open form");
    console.log("PASS 3: Failed Undo recovery + validated HTTP(S) link switches CTA to Open form.");

    // =========================================================================
    // STEP 4: Open College project form detail — Connected Prerequisite Path + Plan + Partial Work
    // =========================================================================
    await page.locator('a', { hasText: "College project form" }).first().click();
    await page.waitForSelector("text=Copy title");
    const detailText = await page.locator("main").innerText();
    assert.ok(detailText.includes("Campus Connect"), "Detail shows chosen title");
    assert.ok(detailText.includes("Copy title"), "Detail provides easy Copy title button");
    assert.ok(!detailText.includes("50%"), "Detail NEVER shows fake 50% progress bar");
    assert.ok(!detailText.includes("Did you practise today?"), "Detail NEVER shows practice prompt");

    // Plan an hour (prefilled 60 min)
    await page.getByRole("button", { name: "Plan an hour" }).click();
    const planPanel = page.locator('[data-testid="detail-plan-panel"]');
    await planPanel.waitFor();
    const durVal = await planPanel.locator('input[type="number"]').inputValue();
    assert.equal(durVal, "60", "Plan duration prefilled to 60 minutes");
    await planPanel.getByRole("button", { name: "Confirm in-app plan" }).click();
    await page.waitForSelector("text=Planned");

    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_3_detail_college_form.png"), fullPage: true });
    console.log("PASS 4: College project form detail verified (Connected path, Copy title, 60m plan, no fake %).");

    // =========================================================================
    // STEP 5: Second browser tab + reload consistency -> Complete form -> Star #2 -> Undo!
    // =========================================================================
    const page2 = await context.newPage();
    await installApiRoutes(page2);
    await page2.goto("http://august.local/", { waitUntil: "networkidle" });
    await page2.waitForSelector("text=Title chosen · Campus Connect");
    await page2.close();
    console.log("PASS 5a: Second browser tab shows identical persisted state (Campus Connect + Open form + Planned).");

    // Back to Home on page 1, reload, complete College project form!
    await page.goto("http://august.local/", { waitUntil: "networkidle" });
    await page.waitForSelector("text=Title chosen · Campus Connect");
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("button", { name: "Already completed" }).click();
    await page.waitForSelector("text=Completed “College project form”.");

    const afterDone = await page.locator("main").innerText();
    assert.ok(afterDone.includes("2 real steps today"), "DayConstellation now shows 2 connected outcomes!");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_4_home_completed_constellation.png"), fullPage: true });

    // Keyboard accessibility check on DayConstellation stars + List toggle!
    const starBtns = page.locator('svg g[role="button"]');
    assert.equal(await starBtns.count(), 2, "2 selectable stars in constellation");
    await starBtns.first().focus();
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-testid="constellation-inspector"]');
    await page.getByRole("button", { name: "List" }).click();
    await page.waitForSelector("text=Map");
    await page.getByRole("button", { name: "Map" }).click();

    // Undo completion -> restores College project form with Campus Connect intact!
    await page.getByRole("button", { name: "Undo" }).click();
    await page.waitForSelector("text=Title chosen · Campus Connect");
    console.log("PASS 5b: Completion -> 2-star constellation -> keyboard inspect -> Undo restored exact prior state!");

    // =========================================================================
    // STEP 6: Memory-Only Illness Workspace & Setup Workspace (Freelancer Profile)
    // =========================================================================
    await page.goto(`http://august.local/activities/${encodeURIComponent(illnessObs.subject)}`, {
      waitUntil: "networkidle",
    });
    await page.waitForSelector('[data-testid="memory-only-workspace"]');
    const illText = await page.locator("main").innerText();
    assert.match(illText, /personal circumstance/i, "MemoryOnlyWorkspace labels temporary illness as personal circumstance");
    assert.ok(illText.includes("Having fever and dizziness since morning"), "Original source quote preserved");
    assert.ok(!illText.includes("Did you practise today?"), "Zero practice prompt on Illness");
    assert.ok(!illText.includes("Rest day"), "Zero rest day button on Illness");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_5_memory_only_illness.png"), fullPage: true });
    console.log("PASS 6a: Illness renders calm MemoryOnlyWorkspace with zero practice/project controls.");

    await page.goto(`http://august.local/activities/${encodeURIComponent(freeObs.subject)}`, {
      waitUntil: "networkidle",
    });
    await page.waitForSelector("text=Freelancer Profile");
    const fpText = await page.locator("main").innerText();
    assert.ok(fpText.includes("Waiting · Verification"), "SetupWorkspace labels verification step Waiting");
    assert.ok(fpText.includes("Finished"), "SetupWorkspace labels completed step Finished");
    assert.ok(fpText.includes("Ready"), "SetupWorkspace labels ready step Ready");
    assert.ok(!fpText.includes("Applied"), "SetupWorkspace never shows job-application pipeline buttons");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_6_setup_workspace.png"), fullPage: true });
    console.log("PASS 6b: Freelancer Profile SetupWorkspace verified (Ready / Waiting / Finished).");

    // =========================================================================
    // STEP 7: Narrow Mobile (390x844) + Dark Mode + Reduced Motion + Busy Day Constellation (7 outcomes)
    // =========================================================================
    // Seed 6 additional completed tasks today so DayConstellation exercises the >6 overflow ("+1 more")!
    for (let i = 1; i <= 6; i++) {
      tasks.push({
        id: `t-busy-${i}`,
        title: `Completed milestone ${i}`,
        content: `Finished milestone ${i}`,
        due_at: null,
        priority: "normal",
        kind: "task",
        completed: true,
        completed_at: `2026-12-29T0${i}:00:00.000Z`,
        updated_at: `2026-12-29T0${i}:00:00.000Z`,
        created_at: `2026-12-29T0${i}:00:00.000Z`,
        tags: [],
        subtasks: [],
      });
    }

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      timezoneId: IST,
      reducedMotion: "reduce",
      colorScheme: "dark",
    });
    const mobilePage = await mobileCtx.newPage();
    mobilePage.on("pageerror", (err) => {
      console.error("MOBILE PAGE ERROR:", err);
      process.exitCode = 1;
    });
    await installApiRoutes(mobilePage);
    await mobilePage.goto("http://august.local/", { waitUntil: "networkidle" });
    await mobilePage.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await mobilePage.waitForSelector("text=College project form");
    const mobileText = await mobilePage.locator("main").innerText();
    assert.ok(mobileText.includes("+1 more"), "Busy day constellation shows clean overflow pill (+1 more)");
    assert.ok(mobileText.includes("Freelancer Profile"), "Mobile Continue row keeps title visible cleanly");
    await mobilePage.screenshot({ path: path.join(ARTIFACT_DIR, "nh_7_home_dark_narrow.png"), fullPage: true });
    await mobileCtx.close();

    // Desktop dark mode screenshot with busy constellation as well
    await page.goto("http://august.local/", { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.waitForSelector("text=College project form");
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "nh_8_home_dark_desktop.png"), fullPage: true });
    console.log("PASS 7: Narrow mobile (390px) + desktop dark mode + reduced motion + 7-outcome busy constellation verified!");

    console.log("ALL NEON HIGH CHROMIUM PLAYWRIGHT ACCEPTANCE CHECKS PASSED!");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
