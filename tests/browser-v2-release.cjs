"use strict";

// AUGUST V2 — Real Headless Chromium Release Verification & Screenshot Suite
// Serves the real V2 components + real Tailwind v4 CSS + real /public/art/*.webp assets + real /public/sw.js
// over a local 127.0.0.1 secure-context HTTP server on isolated synthetic test data.

const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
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
  summarizeNoteUpdates,
} = require("../.test-build/activity-memory");
const {
  localDateKeyInTz,
  buildOccurrenceKey,
  sanitizeClockSlots,
} = require("../.test-build/reminders");

const SCREENSHOT_DIR =
  process.env.AUGUST_V2_SCREENSHOT_DIR || path.join(os.tmpdir(), "august-v2-screenshots");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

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

function makeFact(overrides) {
  const name = overrides.name || "Item";
  return {
    name,
    kind: overrides.kind || "activity",
    alias: overrides.alias || name,
    quote: overrides.quote || name,
    owner: overrides.owner || "self",
    intent: overrides.intent || name,
    status: overrides.status || "Active",
    paths: overrides.paths || [["Personal", name]],
    options: [],
    publicTitle: "",
    related: [],
    style: "notes",
    nature: overrides.nature || "ongoing_activity",
    priority: overrides.priority || "normal",
    objectiveHint: overrides.objectiveHint || "general",
    role: overrides.role || "mention",
    userRelation: overrides.userRelation || "pursuing",
    isStandaloneActivity: overrides.isStandaloneActivity ?? true,
    summary: overrides.summary || overrides.quote || name,
    attention: overrides.attention ?? false,
    progress: overrides.progress ?? false,
    outcome: overrides.outcome ?? false,
    reasoningVersion: 3,
    semantics: overrides.semantics || { ...baseSem, kind: "observation", performed: false },
    ...overrides,
  };
}

async function main() {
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
        import JourneyPage from './src/app/journey/page';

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
          else if (route === '/journey') content = <JourneyPage />;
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
              <main id="journal-content" className="flex-1 min-w-0 bg-background pb-20 md:pb-0">{content}</main>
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
                contents: `
                  export function useAccount() { return { id: 'u-v2-test', email: 'aaditya@test.local', user_metadata: { given_name: 'Aaditya', full_name: 'Aaditya' } }; }
                  export function useSignOut() { return { signOut: async () => {}, busy: false }; }
                `,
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
  <html lang="en" data-theme="light">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
      <style>
        @font-face { font-family: 'Lora'; src: url('/fonts/lora-latin-variable.woff2') format('woff2'); font-weight: 400 700; font-style: normal; font-display: swap; }
        @font-face { font-family: 'Lora'; src: url('/fonts/lora-latin-variable-italic.woff2') format('woff2'); font-weight: 400 700; font-style: italic; font-display: swap; }
        @font-face { font-family: 'DM Sans'; src: url('/fonts/dm-sans-latin-variable.woff2') format('woff2'); font-weight: 100 900; font-style: normal; font-display: swap; }
        :root { --font-lora: 'Lora'; --font-dm-sans: 'DM Sans'; }
        ${css.css}
      </style>
    </head>
    <body>
      <div id="root"></div>
      <script src="/app.js"></script>
    </body>
  </html>`;

  const appJs = bundle.outputFiles[0].text;
  const swJs = fs.readFileSync("public/sw.js", "utf8");

  let currentNowIso = "2026-12-30T13:30:00.000Z"; // 30 Dec 2026 7:00 pm IST
  let rows = [];
  let changes = [];
  let tasks = [];
  let workItems = [];
  let orgOverride = null;
  let changeSeq = 1;
  let noteSeq = 1;

  function loadV2Fixture() {
    orgOverride = null;
    rows = [
      // 1. College project form (28 Dec + 29 Dec)
      ...observations("note-form-1", "2026-12-28T06:00:00.000Z", [
        makeFact({
          name: "College project form",
          kind: "form",
          nature: "finite_task",
          role: "intention",
          objectiveHint: "finite_responsibility",
          priority: "high",
          quote: "College project form to be filled within next 3 days - priority !",
          paths: [["Education", "College"]],
          semantics: { ...baseSem, kind: "commitment", scheduledFor: "2026-12-31T16:30:00.000Z" },
          semanticContract: makeContract({
            actionRequirement: "explicit_finite_responsibility",
            continuity: "bounded_activity",
            activityIdentity: "standalone_workspace",
            followUp: "contextually_relevant_later",
          }),
        }),
      ]),
      ...observations("note-form-2", "2026-12-29T06:00:00.000Z", [
        makeFact({
          name: "College project form",
          kind: "form",
          nature: "finite_task",
          role: "decision",
          objectiveHint: "finite_responsibility",
          quote: "the college form is too long I will need a proper 1 hour of timing and will need to decide project title before it",
          paths: [["Education", "College"]],
          semantics: { ...baseSem, kind: "observation", durationMinutes: 60 },
          semanticContract: makeContract({
            actionRequirement: "existing_responsibility_update",
            continuity: "bounded_activity",
            activityIdentity: "existing_activity_update",
            effortEstimateMinutes: 60,
            prerequisiteLabel: "Project title",
            prerequisiteKind: "decision",
            prerequisiteStatus: "open",
          }),
        }),
      ]),
      // 2. Vestibular exercises (3x daily, 2 logged today, 7 pm due!)
      ...observations("note-vest-0", "2026-12-28T03:00:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "decision",
          objectiveHint: "health_routine",
          quote: "Mujhe vestibular exercise din mein 3 baar karni hai.",
          paths: [["Health", "Vestibular exercises"]],
          semantics: {
            ...baseSem,
            kind: "decision",
            recurrence: { frequency: "din mein 3 baar", interval: null, flexible: true, flexibilityNote: "" },
          },
          semanticContract: makeContract({
            actionRequirement: "ongoing_practice",
            continuity: "intentional_recurring_practice",
            activityIdentity: "standalone_workspace",
          }),
        }),
      ]),
      ...observations("note-vest-1", "2026-12-30T03:40:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "outcome",
          objectiveHint: "health_routine",
          quote: "Morning vestibular exercises done",
          paths: [["Health", "Vestibular exercises"]],
          semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
        }),
      ]),
      ...observations("note-vest-2", "2026-12-30T08:45:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "outcome",
          objectiveHint: "health_routine",
          quote: "Afternoon vestibular session done",
          paths: [["Health", "Vestibular exercises"]],
          semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
        }),
      ]),
      // 3. Yoga (resting today!)
      ...observations("note-yoga-0", "2026-12-25T03:00:00.000Z", [
        makeFact({
          name: "Yoga",
          kind: "activity",
          nature: "ongoing_activity",
          role: "decision",
          objectiveHint: "recurring_practice",
          quote: "Want to practise yoga daily with room for rest days",
          paths: [["Health", "Yoga"]],
          semantics: {
            ...baseSem,
            kind: "decision",
            recurrence: { frequency: "daily", interval: null, flexible: true, flexibilityNote: "Rest days ok" },
          },
          semanticContract: makeContract({
            actionRequirement: "ongoing_practice",
            continuity: "intentional_recurring_practice",
            activityIdentity: "standalone_workspace",
          }),
        }),
      ]),
      ...observations("note-yoga-rest", "2026-12-30T04:00:00.000Z", [
        makeFact({
          name: "Yoga",
          kind: "activity",
          nature: "ongoing_activity",
          role: "observation",
          objectiveHint: "recurring_practice",
          quote: "Taking today off from yoga — intentional rest day",
          paths: [["Health", "Yoga"]],
          semantics: { ...baseSem, kind: "skipped", performed: false },
        }),
      ]),
      // 4. Freelancer Profile (setup) + Linked 3D showcase video idea
      ...observations("note-fp", "2026-12-27T06:00:00.000Z", [
        makeFact({
          name: "Freelancer Profile",
          kind: "project",
          nature: "project",
          role: "intention",
          objectiveHint: "setup_onboarding",
          quote: "Set up Freelancer Profile — fill main details, verify phone number, create 3D showcase video.",
          paths: [["Career", "Freelancer Profile"]],
          semantics: { ...baseSem, kind: "commitment" },
          semanticContract: makeContract({
            actionRequirement: "setup_or_onboarding",
            continuity: "bounded_activity",
            activityIdentity: "standalone_workspace",
          }),
        }),
        makeFact({
          name: "Showcase video idea",
          kind: "interest",
          nature: "interest",
          role: "observation",
          objectiveHint: "creative_project",
          quote: "Idea to build a 3D showcase video for my Freelancer Profile portfolio.",
          paths: [["Career", "Freelancer Profile", "Showcase video idea"]],
          semantics: { ...baseSem, kind: "tentative_intention", performed: false },
          semanticContract: makeContract({
            actionRequirement: "optional_possibility",
            continuity: "memory_only",
            activityIdentity: "no_workspace",
          }),
        }),
      ]),
      // 5. Silver Palace gameplay wish (25 Dec -> resurfaces cleanly!)
      ...observations("note-sp", "2026-12-25T15:00:00.000Z", [
        makeFact({
          name: "Silver Palace gameplay",
          kind: "interest",
          nature: "interest",
          role: "observation",
          objectiveHint: "experience_or_purchase",
          quote: "Silver Palace ka gameplay dekhna hai kabhi free time mein.",
          paths: [["Wishlist", "Silver Palace gameplay"]],
          semantics: { ...baseSem, kind: "aspiration", performed: false },
          semanticContract: makeContract({
            actionRequirement: "none",
            continuity: "memory_only",
            activityIdentity: "no_workspace",
          }),
        }),
      ]),
      // 6. Personal moment today (balcony coffee)
      ...observations("note-coffee", "2026-12-30T05:00:00.000Z", [
        makeFact({
          name: "Balcony filter coffee with dad",
          kind: "experience",
          nature: "observation",
          role: "experience",
          quote: "Had filter coffee with dad on the balcony while it rained.",
          paths: [["Personal", "Balcony filter coffee with dad"]],
          semantics: { ...baseSem, kind: "experience", performed: false },
          semanticContract: makeContract({ continuity: "memory_only", valence: "positive" }),
        }),
      ]),
    ];

    const vestId = rows.find((r) => r.name === "Vestibular exercises").subject;
    const fpId = rows.find((r) => r.name === "Freelancer Profile").subject;
    const vidId = rows.find((r) => r.name === "Showcase video idea").subject;
    changes = [
      {
        id: "chg-parent-vid",
        action: "parent",
        target: vidId,
        value: fpId,
      },
      {
        id: "chg-vest-sched",
        action: "reminder_schedule",
        target: vestId,
        value: JSON.stringify({
          id: "sched-vest",
          activityId: vestId,
          activityName: "Vestibular exercises",
          status: "active",
          timesPerDay: 3,
          frequencyLabel: "3 times a day",
          slots: ["09:00", "14:00", "19:00"],
          timezone: IST,
          channel: "in_app_only",
          lockScreenDetail: "minimal",
          quietHours: { start: "22:00", end: "07:00" },
          pausedOnDay: null,
          updatedAt: "2026-12-28T03:05:00.000Z",
        }),
      },
    ];

    tasks = [
      {
        id: "task-form-1",
        title: "College project form",
        content: "College project form to be filled within next 3 days - priority !",
        due_at: "2026-12-31T16:30:00.000Z",
        priority: "high",
        kind: "task",
        completed: false,
        completed_at: null,
        updated_at: "2026-12-28T06:00:00.000Z",
        created_at: "2026-12-28T06:00:00.000Z",
        tags: ["college"],
        subtasks: [],
      },
      {
        id: "task-fp-setup",
        title: "Set up Freelancer Profile",
        content: "Fill main profile details, verify phone number, create 3D showcase video",
        due_at: null,
        priority: "normal",
        kind: "task",
        completed: false,
        completed_at: null,
        updated_at: "2026-12-27T06:00:00.000Z",
        created_at: "2026-12-27T06:00:00.000Z",
        tags: ["freelancer"],
        subtasks: [
          { id: "st-1", title: "Fill in main profile details", completed: true, completed_at: "2026-12-27T09:00:00.000Z" },
          { id: "st-2", title: "Verify phone number", completed: false, completed_at: null },
        ],
      },
    ];
    workItems = [];
  }

  function readBody(req) {
    return new Promise((resolve) => {
      let data = "";
      req.on("data", (chunk) => (data += chunk));
      req.on("end", () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch {
          resolve({});
        }
      });
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const nowDate = new Date(currentNowIso);

    if (url.pathname === "/app.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      return res.end(appJs);
    }
    if (url.pathname === "/sw.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(swJs);
    }
    if (url.pathname.startsWith("/art/") && url.pathname.endsWith(".webp")) {
      const filePath = path.join(process.cwd(), "public", url.pathname);
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=3600" });
        return res.end(fs.readFileSync(filePath));
      }
    }
    if (url.pathname.startsWith("/fonts/") && url.pathname.endsWith(".woff2")) {
      const filePath = path.join(process.cwd(), "src", "app", url.pathname);
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { "Content-Type": "font/woff2", "Cache-Control": "public, max-age=3600" });
        return res.end(fs.readFileSync(filePath));
      }
    }
    if (url.pathname === "/api/auth/session") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ user: { id: "u-v2-test", email: "aaditya@test.local" } }));
    }
    if (url.pathname === "/api/work") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ items: workItems, flows: {} }));
    }
    if (url.pathname === "/api/tasks") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ tasks, items: tasks }));
    }
    if (url.pathname === "/api/push/subscribe") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ vapidConfigured: false, vapidPublicKey: null, subscriptions: [], available: true }));
    }
    if (url.pathname === "/api/reminders") {
      if (req.method === "POST") {
        const body = await readBody(req);
        const actId = body.activityId;
        const world = project(rows, changes, [], workItems);
        const acts = buildActivities(world, { now: nowDate, timezone: IST });
        const act = acts.find((a) => a.id === actId);
        const prev = act?.reminderSchedule || null;
        if (body.action === "upsert_schedule") {
          const sched = {
            id: prev?.id || `sched:${actId}`,
            activityId: actId,
            activityName: body.activityName || act?.name || "Activity",
            status: "active",
            timesPerDay: body.timesPerDay ?? (body.slots?.length || null),
            frequencyLabel: body.frequencyLabel || prev?.frequencyLabel || null,
            slots: sanitizeClockSlots(body.slots || []),
            timezone: body.timezone || IST,
            channel: body.channel || "in_app_only",
            lockScreenDetail: body.lockScreenDetail || "minimal",
            quietHours: body.quietHours ?? null,
            pausedOnDay: null,
            updatedAt: currentNowIso,
          };
          changes.push({ id: `chg-${changeSeq++}`, action: "reminder_schedule", target: actId, value: JSON.stringify(sched) });
        } else if (body.action === "snooze" || body.action === "skip") {
          const ov = {
            occurrenceKey: body.occurrenceKey || buildOccurrenceKey(actId, localDateKeyInTz(currentNowIso, IST), body.slot || "19:00"),
            activityId: actId,
            dateKey: localDateKeyInTz(currentNowIso, IST),
            slot: body.slot || "19:00",
            action: body.action,
            snoozeUntilIso: body.snoozeUntilIso || new Date(nowDate.getTime() + 30 * 60_000).toISOString(),
            at: currentNowIso,
          };
          changes.push({ id: `chg-${changeSeq++}`, action: "reminder_occurrence", target: actId, value: JSON.stringify(ov) });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ summaries: [] }));
    }
    if (url.pathname === "/api/notes") {
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        rows = rows.filter((r) => r.note !== id);
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const text = String(body.content || "").trim();
        const noteId = `note-live-${noteSeq++}`;
        const newFacts = [];
        if (/title\s+final|campus\s+connect/i.test(text)) {
          const match = /[-—:]\s*(.+)$/.exec(text);
          const choice = match ? match[1].trim() : "Campus Connect";
          newFacts.push(
            makeFact({
              name: "College project form",
              kind: "form",
              nature: "finite_task",
              role: "decision",
              objectiveHint: "finite_responsibility",
              quote: text,
              paths: [["Education", "College"]],
              semantics: { ...baseSem, kind: "decision", performed: false },
              semanticContract: makeContract({
                actionRequirement: "existing_responsibility_update",
                continuity: "bounded_activity",
                activityIdentity: "existing_activity_update",
                prerequisiteLabel: "Project title",
                prerequisiteKind: "decision",
                prerequisiteStatus: "confirmed",
                prerequisiteChoice: choice,
              }),
            }),
          );
        } else {
          newFacts.push(
            makeFact({
              name: text.slice(0, 48),
              kind: "observation",
              nature: "observation",
              role: "observation",
              quote: text,
              paths: [["Personal", "Notes"]],
              semantics: { ...baseSem, kind: "observation", performed: false },
              semanticContract: makeContract({ continuity: "memory_only" }),
            }),
          );
        }
        rows.push(...observations(noteId, currentNowIso, newFacts));
        const world = project(rows, changes, [], workItems);
        const updates = summarizeNoteUpdates(world, noteId);
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            id: noteId,
            note: { id: noteId, content: text, created_at: currentNowIso },
            organizationStatus: "organized",
            organizedUpdates: updates,
            tasks: [],
            events: [],
          }),
        );
      }
    }
    if (url.pathname === "/api/universe") {
      const world = project(rows, changes, [], workItems);
      if (req.method === "GET") {
        const view = url.searchParams.get("view") || "activities";
        const tz = url.searchParams.get("tz") || IST;
        if (view === "activities") {
          const activities = buildActivities(world, { now: nowDate, timezone: tz });
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ activities }));
        }
        if (view === "activity") {
          const id = url.searchParams.get("id") || "";
          const detail = getActivityDetail(world, id, { now: nowDate, timezone: tz });
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify(detail || { error: "Not found" }));
        }
        if (view === "overview" || view === "reopen") {
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(
            JSON.stringify({
              snapshot: getCurrentLifeSnapshot(world, { now: nowDate, timezone: tz }),
              developments: getRecentDevelopments(world, { now: nowDate, timezone: tz }),
              forgotten: getForgottenIntentions(world, { now: nowDate, timezone: tz }),
              resume: getResumeSnapshots(world, { now: nowDate, timezone: tz }),
              evolution: getEvolutionOverview(world, { now: nowDate, timezone: tz }),
              organization: orgOverride || { state: "organized", pendingCount: 0, failedCount: 0, hasContext: true },
              attention: [],
              milestones: [],
            }),
          );
        }
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const { action, target, value } = body;
        if (action === "retry_pending") {
          orgOverride = { state: "organized", pendingCount: 0, failedCount: 0, hasContext: true };
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        if (action === "undo") {
          changes = changes.filter((c) => c.id !== target);
          rows = rows.filter((r) => r.id !== target && r.note !== target);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        if (action === "quick_action_log") {
          const parsed = JSON.parse(value);
          const act = buildActivities(world, { now: nowDate, timezone: IST }).find((a) => a.id === target);
          const fact = buildQuickActionFact({
            activityName: act?.name || "Activity",
            activityKind: act?.kind || "activity",
            activityPaths: act?.paths || [["Personal"]],
            action: normalizeQuickAction({
              id: parsed.actionId,
              label: parsed.label || "Session recorded",
              behavior: parsed.behavior || "interaction",
              incrementCounter: parsed.incrementCounter,
            }),
            optionalNote: parsed.note || "",
            count: parsed.count || 1,
            checkInState: parsed.checkInState,
          });
          const nId = `qa-${changeSeq++}`;
          const obs = observations(nId, currentNowIso, [fact])[0];
          obs.subject = target;
          rows.push(obs);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true, observationId: obs.id, noteId: nId }));
        }
        const changeId = `chg-${changeSeq++}`;
        changes.push({ id: changeId, action, target, value: String(value ?? "") });
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, changeId }));
      }
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  async function freezeClock(page, ms) {
    await page.addInitScript(`
      (() => {
        window.__MOCK_NOW_MS = ${ms};
        const OrigDate = Date;
        class MockDate extends OrigDate {
          constructor(...args) {
            if (args.length === 0) super(window.__MOCK_NOW_MS);
            else super(...args);
          }
          static now() { return window.__MOCK_NOW_MS; }
        }
        window.Date = MockDate;
      })();
    `);
  }

  try {
    loadV2Fixture();
    const pageErrors = [];

    // 1. Desktop 1440×900 & 1920×1080 Gutter Symmetry Check (Sidebar open & closed)
    const deskCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: IST });
    const deskPage = await deskCtx.newPage();
    deskPage.on("pageerror", (e) => pageErrors.push(e.message));
    await freezeClock(deskPage, Date.parse(currentNowIso));

    await deskPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await deskPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    // Verify real WebP panorama loaded with exact natural dimensions!
    const heroCheck = await deskPage.evaluate(() => {
      const img = document.querySelector('[data-testid="illustrated-day-scene"] img');
      const main = document.querySelector("main");
      const content = main?.firstElementChild;
      const mRect = main?.getBoundingClientRect();
      const cRect = content?.getBoundingClientRect();
      return {
        naturalWidth: img?.naturalWidth || 0,
        naturalHeight: img?.naturalHeight || 0,
        leftGutter: mRect && cRect ? Math.round(cRect.left - mRect.left) : -1,
        rightGutter: mRect && cRect ? Math.round(mRect.right - cRect.right) : -1,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    console.log("  1440×900 Desktop check:", JSON.stringify(heroCheck));
    assert.equal(heroCheck.naturalWidth, 1536, "Real 1536×338 evening.webp must load");
    assert.equal(heroCheck.naturalHeight, 338);
    assert.equal(heroCheck.overflowX, false);
    assert.ok(Math.abs(heroCheck.leftGutter - heroCheck.rightGutter) <= 2, "Desktop content must center symmetrically in remaining space");
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "01-v2-home-desktop-1440.png") });
    console.log("✓ 01-v2-home-desktop-1440.png");

    // Check 1920×1080 gutter symmetry too (sidebar open AND closed!)
    await deskPage.setViewportSize({ width: 1920, height: 1080 });
    const check1920Open = await deskPage.evaluate(() => {
      const main = document.querySelector("main");
      const c = main?.firstElementChild;
      const m = main?.getBoundingClientRect();
      const r = c?.getBoundingClientRect();
      return { left: Math.round(r.left - m.left), right: Math.round(m.right - r.right) };
    });
    assert.ok(Math.abs(check1920Open.left - check1920Open.right) <= 2, "1920px open sidebar must center symmetrically");
    await deskPage.keyboard.press("Control+b");
    await deskPage.waitForTimeout(260);
    const check1920Closed = await deskPage.evaluate(() => {
      const main = document.querySelector("main");
      const c = main?.firstElementChild;
      const m = main?.getBoundingClientRect();
      const r = c?.getBoundingClientRect();
      return { left: Math.round(r.left - m.left), right: Math.round(m.right - r.right) };
    });
    assert.ok(Math.abs(check1920Closed.left - check1920Closed.right) <= 2, "1920px closed sidebar must center symmetrically");
    console.log("  1920×1080 gutters (open / closed):", JSON.stringify({ check1920Open, check1920Closed }));
    await deskPage.keyboard.press("Control+b");
    await deskPage.setViewportSize({ width: 1440, height: 900 });

    // 2. Capture one line ("title final kar diya — Campus Connect") -> Star lights up + Start focus + Copy title!
    await deskPage.click("textarea");
    await deskPage.fill("textarea", "title final kar diya — Campus Connect");
    await deskPage.click('button:has-text("Save")');
    await deskPage.waitForSelector("text=Project title chosen — Campus Connect");
    await deskPage.locator('main button:has-text("Start focus")').waitFor({ state: "visible" });
    await deskPage.locator('main button:has-text("Copy title")').waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "02-v2-home-after-capture-desktop.png") });
    console.log("✓ 02-v2-home-after-capture-desktop.png");

    // Verify Undo restores across reload!
    await deskPage.click('button:has-text("Undo")');
    await deskPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    await deskPage.reload({ waitUntil: "networkidle" });
    await deskPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    console.log("✓ Undo verified across reload");

    // 3. Mobile 390×844 Home (plus 360×800, 430×932, 768×1024 zero-overflow checks)
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: IST });
    const mobPage = await mobCtx.newPage();
    mobPage.on("pageerror", (e) => pageErrors.push(e.message));
    await freezeClock(mobPage, Date.parse(currentNowIso));

    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    await mobPage.locator('main button:has-text("Log session")').waitFor({ state: "visible" });

    const mobMetrics = await mobPage.evaluate(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      const focusRect = document.querySelector('[data-testid="primary-focus-card"]')?.getBoundingClientRect();
      const remRect = document.querySelector('[data-testid="due-reminder-card"]')?.getBoundingClientRect();
      const h1 = document.querySelector("h1");
      const h1Font = h1 ? getComputedStyle(h1).fontFamily : null;
      const htmlClass = document.documentElement.className;
      const loraVar = getComputedStyle(document.documentElement).getPropertyValue("--font-lora");
      const mobileNav = document.querySelector('nav[aria-label="Mobile navigation"]');
      const navLabels = mobileNav ? [...mobileNav.querySelectorAll("a")].map((a) => a.textContent?.trim()) : [];
      return {
        overflowX,
        focusTop: focusRect ? Math.round(focusRect.top) : null,
        remTop: remRect ? Math.round(remRect.top) : null,
        h1Font,
        htmlClass,
        loraVar,
        navLabels,
      };
    });
    console.log("  390×844 Mobile metrics:", JSON.stringify(mobMetrics));
    assert.equal(mobMetrics.overflowX, false);
    assert.deepEqual(mobMetrics.navLabels, ["Home", "Journal", "My World", "Journey"]);
    assert.ok(mobMetrics.focusTop < 844 && mobMetrics.remTop < 844, "Primary obligation and first reminder must both start above the fold at 390×844");
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "03-v2-home-mobile-390.png") });
    console.log("✓ 03-v2-home-mobile-390.png");

    // Verify 360, 430, 768 zero horizontal overflow!
    for (const vp of [
      { width: 360, height: 800 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
    ]) {
      await mobPage.setViewportSize(vp);
      const ov = await mobPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(ov, false, `Zero horizontal overflow required at ${vp.width}px`);
    }
    await mobPage.setViewportSize({ width: 390, height: 844 });

    // 4. Scoped Organizing Banner Recovery Check
    orgOverride = { state: "failed", pendingCount: 0, failedCount: 1, staleCount: 1, failedNoteIds: ["n-stale"], hasContext: true };
    await mobPage.reload({ waitUntil: "networkidle" });
    await mobPage.waitForSelector('[data-testid="scoped-organizing-banner"]');
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "04-v2-organizing-recovery-mobile.png") });
    await mobPage.click('button:has-text("Retry organizing")');
    await mobPage.waitForSelector('[data-testid="scoped-organizing-banner"]', { state: "detached" });
    console.log("✓ 04-v2-organizing-recovery-mobile.png (scoped retry cleared banner)");

    // 5. My World V2 — Gallery & Compact List (Mobile + Desktop)
    await mobPage.goto(`${origin}/world`, { waitUntil: "networkidle" });
    await mobPage.locator("main").getByText("Vestibular exercises").first().waitFor({ state: "visible" });
    await mobPage.locator("main").getByText("Freelancer Profile").first().waitFor({ state: "visible" });
    await mobPage.locator("main").getByText("Showcase video idea").first().waitFor({ state: "visible" });
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "05-v2-my-world-gallery-mobile.png") });
    console.log("✓ 05-v2-my-world-gallery-mobile.png");

    await deskPage.goto(`${origin}/world`, { waitUntil: "networkidle" });
    await deskPage.locator("main").getByText("Freelancer Profile").first().waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "06-v2-my-world-gallery-desktop.png") });
    console.log("✓ 06-v2-my-world-gallery-desktop.png");

    // Switch to Compact List view and verify persistence across reload
    await deskPage.click('button[aria-label="Compact list view"]');
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "07-v2-my-world-compact-desktop.png") });
    await deskPage.reload({ waitUntil: "networkidle" });
    const listPressed = await deskPage.getAttribute('button[aria-label="Compact list view"]', "aria-pressed");
    assert.equal(listPressed, "true", "Compact list view preference must persist across reload");
    console.log("✓ 07-v2-my-world-compact-desktop.png (persisted)");

    // 6. Three+ Distinct V2 Detail Workspaces (Responsibility, Practice, Setup, MemoryOnly)
    const worldNow = project(rows, changes, [], workItems);
    const actsNow = buildActivities(worldNow, { now: new Date(currentNowIso), timezone: IST });
    const formAct = actsNow.find((a) => /college project form/i.test(a.name));
    const vestAct = actsNow.find((a) => /vestibular/i.test(a.name));
    const fpAct = actsNow.find((a) => /freelancer profile/i.test(a.name));
    const spAct = actsNow.find((a) => /silver palace/i.test(a.name));

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(formAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.locator("main").getByText("College project form").first().waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "08-v2-detail-responsibility.png") });
    console.log("✓ 08-v2-detail-responsibility.png");

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(vestAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.waitForSelector('button:has-text("Edit / Pause / Stop")');
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "09-v2-detail-practice.png") });
    console.log("✓ 09-v2-detail-practice.png");

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(fpAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.locator("main").getByText("Freelancer Profile").first().waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "10-v2-detail-setup.png") });
    console.log("✓ 10-v2-detail-setup.png");

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(spAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.locator("main").getByText("Silver Palace gameplay").first().waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "11-v2-detail-memory.png") });
    console.log("✓ 11-v2-detail-memory.png");

    // 7. Revisit a Moment sheet + Dark mode + Reduced Motion (Mobile 390×844)
    const darkCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      timezoneId: IST,
      colorScheme: "dark",
      reducedMotion: "reduce",
    });
    const darkPage = await darkCtx.newPage();
    darkPage.on("pageerror", (e) => pageErrors.push(e.message));
    await freezeClock(darkPage, Date.parse(currentNowIso));
    await darkPage.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.setAttribute("data-theme", "dark");
      });
    });
    await darkPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await darkPage.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await darkPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    await darkPage.waitForTimeout(50);
    await darkPage.screenshot({ path: path.join(SCREENSHOT_DIR, "12-v2-home-dark-mobile.png") });
    console.log("✓ 12-v2-home-dark-mobile.png");

    // Open "Revisit a moment" sheet from panorama
    await darkPage.click('button:has-text("Revisit a moment")');
    await darkPage.waitForSelector('[data-testid="day-landmark-sheet"]');
    await darkPage.screenshot({ path: path.join(SCREENSHOT_DIR, "13-v2-revisit-moment-sheet.png") });
    console.log("✓ 13-v2-revisit-moment-sheet.png");

    // 8. Real Service Worker Registration check
    const swStatus = await deskPage.evaluate(async () => {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      return { scope: reg.scope, active: reg.active?.scriptURL || null };
    });
    assert.ok(swStatus.active && swStatus.active.endsWith("/sw.js"));
    console.log("✓ Service Worker active:", JSON.stringify(swStatus));

    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join("; ")}`);
    console.log("\nALL AUGUST V2 BROWSER CHECKS PASSED!");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("V2 BROWSER VERIFICATION FAILED:", err);
  process.exit(1);
});
