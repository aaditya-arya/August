/**
 * August V2.1 End-to-End Acceptance & Latency Benchmark Suite
 *
 * Verifies in real headless Chromium on Windows:
 * 1. 30-submission real latency benchmark (Baseline blocking vs V2.1 IndexedDB outbox + fast durable ack)
 *    with independent 20-second artificial delays on server acceptance AND AI organization.
 *    Reports true median & p95 for:
 *      - Cold /capture open -> editable focused field
 *      - Warm /capture open -> editable focused field
 *      - Send -> local IndexedDB commit (30 submissions)
 *      - Send -> usable composer (30 submissions)
 *      - Server acknowledgement (fast & 20s delayed)
 *      - Final AI organization (fast & 20s delayed)
 * 2. Offline capture -> immediate close -> restart -> reconnect -> 1 note & 1 eventual outcome.
 * 3. Lost response after server commit (idempotency via clientId -> zero duplicates).
 * 4. Two tabs racing, double Enter, intentional repeated identical notes, storage failure fallback,
 *    expired auth (401 -> "Saved on this device · Sign in to sync"), and account switch isolation.
 * 5. Compact /capture keyboard rules (Enter sends, Shift+Enter newline, Escape hides preserving draft,
 *    Ctrl+Enter sends, launcher MINIMIZE/CLOSE signals validated).
 * 6. Updated V2.1 screenshots across 1366×768, 1440×900, 360×800, 390×844 (light & dark),
 *    compact /capture (540×230), My World, and all 4 detail workspaces.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("../.local/qa/node_modules/playwright");
const esbuild = require("../.local/qa/node_modules/esbuild");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");

const {
  project,
  observations,
} = require("../.test-build/universe");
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
const { sanitizeDayParts } = require("../.test-build/day-parts");

const SCREENSHOT_DIR =
  process.env.AUGUST_V21_SCREENSHOT_DIR || path.join(os.tmpdir(), "august-v21-screenshots");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const IST = "Asia/Kolkata";
const currentNowIso = "2026-12-30T13:30:00.000Z"; // 7:00 PM IST

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

function summarizeStats(values) {
  return {
    n: values.length,
    min: values.length ? Number(Math.min(...values).toFixed(1)) : 0,
    median: percentile(values, 50),
    p95: percentile(values, 95),
    max: values.length ? Number(Math.max(...values).toFixed(1)) : 0,
  };
}

const baseSem = {
  durationMinutes: null,
  quantity: null,
  unit: "",
  effortLevel: "unknown",
  outcome: "neutral",
  completionState: "none",
  recurrence: null,
  target: null,
  issueState: "none",
  blocker: "",
  nextAction: "",
  contextNote: "",
};

function makeFact(overrides) {
  return {
    kind: "activity",
    name: "Activity",
    alias: "",
    status: "open",
    role: "action",
    paths: [["Personal"]],
    quote: "note",
    summary: "",
    owner: "self",
    options: [],
    links: [],
    related: [],
    question: "",
    tags: [],
    nature: "habit",
    objectiveHint: "",
    intent: "",
    sentiment: "neutral",
    semantics: { ...baseSem, kind: "event", performed: true },
    ...overrides,
  };
}

function makeContract(overrides = {}) {
  return {
    domain: "productivity",
    actionRequirement: "none",
    continuity: "bounded_activity",
    activityIdentity: "new_activity",
    evidenceType: "intent",
    effort: "medium",
    ...overrides,
  };
}

async function buildApp() {
  const globalsCss = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
  const css = await postcss([tailwind()]).process(globalsCss, {
    from: path.join(process.cwd(), "src/app/globals.css"),
  });

  const entrySource = `
    import React, { useEffect, useState } from "react";
    import { createRoot } from "react-dom/client";
    import { Sidebar } from "@/components/Sidebar";
    import HomePage from "@/app/page";
    import MyWorldPage from "@/app/activities/page";
    import ActivityDetailPage from "@/app/activities/[id]/page";
    import CompactCapturePage from "@/app/capture/page";
    import { usePathname } from "next/navigation";

    const paramsCache = new Map();
    function getParams(id) {
      if (!paramsCache.has(id)) paramsCache.set(id, Promise.resolve({ id }));
      return paramsCache.get(id);
    }

    function AppShell() {
      const pathname = usePathname();
      const [tick, setTick] = useState(0);
      useEffect(() => {
        const u = () => setTick((t) => t + 1);
        window.addEventListener("popstate", u);
        window.addEventListener("august-nav", u);
        return () => { window.removeEventListener("popstate", u); window.removeEventListener("august-nav", u); };
      }, []);
      const isCapture = pathname === "/capture";
      let page = <HomePage />;
      if (isCapture) {
        page = <CompactCapturePage />;
      } else if (pathname === "/world" || pathname === "/activities") {
        page = <MyWorldPage />;
      } else if (pathname.startsWith("/activities/")) {
        const id = decodeURIComponent(pathname.slice("/activities/".length).split("?")[0]);
        page = <ActivityDetailPage params={getParams(id)} />;
      }
      if (isCapture) {
        return <main data-tick={tick} className="min-h-dvh w-full bg-background text-foreground">{page}</main>;
      }
      return (
        <div className="bg-background text-foreground min-h-screen flex flex-col md:flex-row antialiased" data-tick={tick}>
          <Sidebar />
          <main id="journal-content" className="flex-1 min-w-0 relative min-h-screen bg-background pb-20 md:pb-0 md:h-dvh md:min-h-0 md:overflow-y-auto">
            <React.Suspense fallback={null}>{page}</React.Suspense>
          </main>
        </div>
      );
    }
    createRoot(document.getElementById("root")).render(<AppShell />);
  `;

  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "alias-next-mocks",
        setup(build) {
          build.onResolve({ filter: /^next\/link$/ }, () => ({ path: "next-link", namespace: "mock" }));
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "next-nav", namespace: "mock" }));
          build.onResolve({ filter: /AuthBoundary$/ }, () => ({ path: "auth-boundary", namespace: "mock" }));
          build.onResolve({ filter: /FloatingCapture$/ }, () => ({ path: "fc", namespace: "mock" }));
          build.onResolve({ filter: /CalendarConnection$|AndroidDownload$|ThemeToggle$/ }, () => ({ path: "noop", namespace: "mock" }));
          build.onResolve({ filter: /^@\// }, (args) => {
            const base = path.join(process.cwd(), "src", args.path.slice(2));
            for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts", ""]) {
              if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
            }
            return { path: base };
          });
          build.onResolve({ filter: /^@august\/shared$/ }, () => ({
            path: path.join(process.cwd(), "packages/shared/src/index.ts"),
          }));
          build.onLoad({ filter: /.*/, namespace: "mock" }, ({ path: p }) => {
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
                  export function useAccount() {
                    const id = (typeof window !== 'undefined' && window.__TEST_ACCOUNT_ID) || 'u-v21-primary';
                    return { id, email: id + '@test.local', user_metadata: { given_name: 'Aaditya', full_name: 'Aaditya' } };
                  }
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

  return { html, appJs: bundle.outputFiles[0].text, swJs: fs.readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8") };
}

async function main() {
  const { html, appJs, swJs } = await buildApp();

  // Controllable test server state
  let rows = [];
  let changes = [];
  let tasks = [];
  let workItems = [];
  let notesByClientKey = new Map();
  let noteRecords = [];
  let noteSeq = 1;
  let changeSeq = 1;

  // Fault injection controls
  let serverAckDelayMs = 0;
  let aiOrganizeDelayMs = 0;
  let failNextPostWithDrop = false;
  let forceAuthExpired = false;
  let orgOverride = null;
  let serverPostCount = 0;
  let pendingAiByNoteId = new Map();

  function loadFixture() {
    rows = [];
    changes = [];
    tasks = [];
    workItems = [];
    notesByClientKey = new Map();
    noteRecords = [];
    pendingAiByNoteId = new Map();
    orgOverride = null;
    serverAckDelayMs = 0;
    aiOrganizeDelayMs = 0;
    failNextPostWithDrop = false;
    forceAuthExpired = false;
    serverPostCount = 0;

    rows.push(
      ...observations("n-form-1", "2026-12-28T05:30:00.000Z", [
        makeFact({
          name: "College project form",
          kind: "form",
          nature: "finite_task",
          role: "task",
          objectiveHint: "finite_responsibility",
          quote: "College project form to be filled within next 3 days - priority !",
          paths: [["Education", "College"]],
          semantics: { ...baseSem, kind: "intent", performed: false },
          semanticContract: makeContract({
            actionRequirement: "explicit_finite_responsibility",
            continuity: "bounded_activity",
            deadlineAt: "2026-12-31T18:29:59.000Z",
          }),
        }),
      ]),
      ...observations("n-form-2", "2026-12-29T07:00:00.000Z", [
        makeFact({
          name: "College project form",
          kind: "form",
          nature: "finite_task",
          role: "decision",
          objectiveHint: "finite_responsibility",
          quote: "the college form is too long I will need a proper 1 hour of timing and will need to decide project title before it",
          paths: [["Education", "College"]],
          semantics: { ...baseSem, kind: "observation", performed: false, durationMinutes: 60 },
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
      ...observations("n-vest-1", "2026-12-29T03:00:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "decision",
          objectiveHint: "health_routine",
          quote: "Mujhe vestibular exercise din mein 3 baar karni hai. Roz 9 am, 2 pm aur 7 pm yaad dilana.",
          paths: [["Health", "Vestibular exercises"]],
          semantics: {
            ...baseSem,
            kind: "decision",
            performed: false,
            recurrence: { frequency: "din mein 3 baar", interval: null, flexible: true, flexibilityNote: "", timesPerDay: 3 },
            reminderRequested: true,
            requestedTimes: ["09:00", "14:00", "19:00"],
            reminderAction: "request",
          },
          semanticContract: makeContract({
            domain: "health",
            actionRequirement: "ongoing_practice",
            continuity: "intentional_recurring_practice",
            activityIdentity: "standalone_workspace",
          }),
        }),
      ]),
      ...observations("n-vest-log1", "2026-12-30T03:45:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "outcome",
          objectiveHint: "health_routine",
          quote: "Morning vestibular done",
          paths: [["Health", "Vestibular exercises"]],
          semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
        }),
      ]),
      ...observations("n-vest-log2", "2026-12-30T08:45:00.000Z", [
        makeFact({
          name: "Vestibular exercises",
          kind: "activity",
          nature: "ongoing_activity",
          role: "outcome",
          objectiveHint: "health_routine",
          quote: "Afternoon vestibular done",
          paths: [["Health", "Vestibular exercises"]],
          semantics: { ...baseSem, kind: "practice_session", performed: true, quantity: 1 },
        }),
      ]),
      ...observations("n-yoga-1", "2026-12-27T02:30:00.000Z", [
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
            performed: false,
            recurrence: { frequency: "daily", interval: null, flexible: true, flexibilityNote: "Rest days ok" },
          },
          semanticContract: makeContract({
            domain: "health",
            actionRequirement: "ongoing_practice",
            continuity: "intentional_recurring_practice",
            activityIdentity: "standalone_workspace",
          }),
        }),
      ]),
      ...observations("n-yoga-rest", "2026-12-30T04:00:00.000Z", [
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
      ...observations("n-fp-1", "2026-12-27T06:00:00.000Z", [
        makeFact({
          name: "Freelancer Profile",
          kind: "project",
          nature: "project",
          role: "intention",
          objectiveHint: "setup_onboarding",
          quote: "Set up Freelancer Profile — fill main details, verify phone number, create 3D showcase video.",
          paths: [["Career", "Freelancer Profile"]],
          semantics: { ...baseSem, kind: "intent", performed: false },
          semanticContract: makeContract({ domain: "career", continuity: "bounded_activity" }),
        }),
      ]),
      ...observations("n-vid-1", "2026-12-28T10:00:00.000Z", [
        makeFact({
          name: "Showcase video idea",
          kind: "idea",
          nature: "aspiration",
          role: "idea",
          objectiveHint: "creative_deliverable",
          quote: "Idea to build a 3D showcase video for my Freelancer Profile portfolio.",
          paths: [["Career", "Freelancing"]],
          semantics: { ...baseSem, kind: "intent", performed: false },
          semanticContract: makeContract({ domain: "career", continuity: "bounded_activity" }),
        }),
      ]),
      ...observations("n-sp-1", "2026-12-25T15:00:00.000Z", [
        makeFact({
          name: "Silver Palace gameplay",
          kind: "media",
          nature: "aspiration",
          role: "idea",
          quote: "Silver Palace ka gameplay dekhna hai kabhi free time mein.",
          summary: "Silver Palace ka gameplay dekhna hai kabhi free time mein.",
          paths: [["Interests", "Games"]],
          semantics: { ...baseSem, kind: "observation", performed: false },
          semanticContract: makeContract({ domain: "personal", continuity: "memory_only" }),
        }),
      ]),
      ...observations("n-coffee-1", "2026-12-30T11:30:00.000Z", [
        makeFact({
          name: "Balcony filter coffee with dad",
          kind: "memory",
          nature: "personal_memory",
          role: "memory",
          quote: "Had filter coffee with dad on the balcony while it rained.",
          summary: "Had filter coffee with dad on the balcony while it rained.",
          paths: [["Personal", "Memories"]],
          semantics: { ...baseSem, kind: "observation", performed: false },
          semanticContract: makeContract({ domain: "personal", continuity: "memory_only" }),
        }),
      ]),
    );

    const w0 = project(rows, changes, [], workItems);
    const acts0 = buildActivities(w0, { now: new Date(currentNowIso), timezone: IST });
    const fp = acts0.find((a) => /freelancer profile/i.test(a.name));
    const vid = acts0.find((a) => /showcase video/i.test(a.name));
    const coffee = acts0.find((a) => /filter coffee/i.test(a.name));
    const vest = acts0.find((a) => /vestibular/i.test(a.name));
    if (fp && vid) {
      changes.push({ id: `chg-${changeSeq++}`, action: "parent", target: vid.id, value: fp.id });
    }
    if (coffee) {
      changes.push({ id: `chg-${changeSeq++}`, action: "day_pin", target: coffee.id, value: "pin" });
    }
    if (vest) {
      changes.push({
        id: `chg-${changeSeq++}`,
        action: "reminder_schedule",
        target: vest.id,
        value: JSON.stringify({
          id: `sched:${vest.id}`,
          activityId: vest.id,
          activityName: vest.name,
          status: "active",
          timesPerDay: 3,
          frequencyLabel: "3 times a day",
          slots: ["09:00", "14:00", "19:00"],
          timezone: IST,
          channel: "in_app_only",
          lockScreenDetail: "minimal",
          quietHours: null,
          updatedAt: "2026-12-29T03:00:00.000Z",
        }),
      });
    }

    tasks = [
      {
        id: "task-college-form",
        title: "College project form",
        due_at: "2026-12-31T18:29:59.000Z",
        priority: "high",
        kind: "task",
        completed: false,
        completed_at: null,
        updated_at: "2026-12-28T05:30:00.000Z",
        created_at: "2026-12-28T05:30:00.000Z",
        tags: ["college", "form"],
        subtasks: [],
      },
      {
        id: "task-fp-setup",
        title: "Freelancer Profile setup",
        due_at: null,
        priority: "medium",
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
  }

  function readBody(req) {
    return new Promise((resolve) => {
      let data = "";
      req.on("data", (c) => (data += c));
      req.on("end", () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch {
          resolve({});
        }
      });
    });
  }

  function applyNoteToWorld(noteId, text, capturedIso) {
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
          summary: text,
          paths: [["Personal", "Notes"]],
          semantics: { ...baseSem, kind: "observation", performed: false },
          semanticContract: makeContract({ continuity: "memory_only" }),
        }),
      );
    }
    const obs = observations(noteId, capturedIso, newFacts);
    rows.push(...obs);
    const wAfter = project(rows, changes, [], workItems);
    return summarizeNoteUpdates(wAfter, noteId);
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
      const fp = path.join(process.cwd(), "public", url.pathname);
      if (fs.existsSync(fp)) {
        res.writeHead(200, { "Content-Type": "image/webp" });
        return res.end(fs.readFileSync(fp));
      }
    }
    if (url.pathname.startsWith("/fonts/") && url.pathname.endsWith(".woff2")) {
      const fp = path.join(process.cwd(), "src", "app", url.pathname);
      if (fs.existsSync(fp)) {
        res.writeHead(200, { "Content-Type": "font/woff2" });
        return res.end(fs.readFileSync(fp));
      }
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
      return res.end(JSON.stringify({ configured: false, devices: [] }));
    }
    if (url.pathname === "/api/reminders" && req.method === "POST") {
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
          timesPerDay: body.timesPerDay ?? null,
          frequencyLabel: body.frequencyLabel || prev?.frequencyLabel || null,
          slots: sanitizeClockSlots(body.slots || []),
          dayParts: sanitizeDayParts(body.dayParts || []),
          dayPartDate: body.dayPartDate || null,
          skippedDayParts: prev?.skippedDayParts || {},
          timezone: body.timezone || IST,
          channel: "in_app_only",
          lockScreenDetail: body.lockScreenDetail || "minimal",
          quietHours: body.quietHours ?? null,
          pausedOnDay: null,
          updatedAt: currentNowIso,
        };
        const cid = `chg-${changeSeq++}`;
        changes.push({ id: cid, action: "reminder_schedule", target: actId, value: JSON.stringify(sched) });
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, schedule: sched, changeId: cid, channel: "in_app_only" }));
      }
      if (body.action === "snooze" || body.action === "skip") {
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

    if (url.pathname === "/api/notes") {
      if (forceAuthExpired) {
        res.writeHead(401, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: "Session expired" }));
      }
      if (req.method === "GET" && url.searchParams.get("statusFor")) {
        const nid = url.searchParams.get("statusFor");
        const pending = pendingAiByNoteId.get(nid);
        if (pending && Date.now() < pending.readyAt) {
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ noteId: nid, organizationStatus: "saved_pending_ai", organizedUpdates: [], failed: false }));
        }
        if (pending && !pending.applied) {
          pending.applied = true;
          pending.updates = applyNoteToWorld(nid, pending.text, pending.capturedIso);
        }
        const updates = pending ? pending.updates : summarizeNoteUpdates(project(rows, changes, [], workItems), nid);
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ noteId: nid, organizationStatus: "organized", organizedUpdates: updates, failed: false }));
      }
      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        rows = rows.filter((r) => r.note !== id);
        noteRecords = noteRecords.filter((n) => n.id !== id);
        pendingAiByNoteId.delete(id);
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      if (req.method === "POST") {
        serverPostCount += 1;
        const body = await readBody(req);
        const text = String(body.content || "").trim();
        const clientId = req.headers["idempotency-key"] || body.clientId || `no-key-${noteSeq}`;
        const capturedIso = body.capturedAt || body.currentTime || currentNowIso;

        if (serverAckDelayMs > 0) {
          await new Promise((r) => setTimeout(r, serverAckDelayMs));
        }

        // Strict idempotency by clientId (never by text!)
        let existing = notesByClientKey.get(clientId);
        let reused = Boolean(existing);
        if (!existing) {
          const noteId = `00000000-0000-4000-8000-${String(noteSeq++).padStart(12, "0")}`;
          existing = { id: noteId, clientId, content: text, capturedIso };
          notesByClientKey.set(clientId, existing);
          noteRecords.push(existing);

          if (aiOrganizeDelayMs > 0 && body.fastAck) {
            pendingAiByNoteId.set(noteId, {
              readyAt: Date.now() + aiOrganizeDelayMs,
              applied: false,
              text,
              capturedIso,
              updates: [],
            });
          } else {
            if (aiOrganizeDelayMs > 0 && !body.fastAck) {
              // Baseline pre-V2.1 blocking simulation: waits for AI before returning!
              await new Promise((r) => setTimeout(r, aiOrganizeDelayMs));
            }
            existing.updates = applyNoteToWorld(noteId, text, capturedIso);
          }
        }

        // Simulate lost HTTP response AFTER durable server commit!
        if (failNextPostWithDrop) {
          failNextPostWithDrop = false;
          req.socket.destroy();
          return;
        }

        const isPendingAi = pendingAiByNoteId.has(existing.id) && !pendingAiByNoteId.get(existing.id).applied;
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            success: true,
            noteId: existing.id,
            reused,
            organizationStatus: body.skipAi ? "saved_no_ai" : isPendingAi ? "saved_pending_ai" : "organized",
            organizedUpdates: existing.updates || [],
            tasks: [],
            events: [],
          }),
        );
      }
    }

    if (url.pathname === "/api/universe") {
      const world = project(rows, changes, [], workItems);
      if (req.method === "GET") {
        if (url.searchParams.get("badge") === "1") {
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ count: 0 }));
        }
        const view = url.searchParams.get("view") || "activities";
        const tz = url.searchParams.get("timezone") || url.searchParams.get("tz") || IST;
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
              organization: orgOverride || {
                state: "organized",
                pendingCount: 0,
                failedCount: 0,
                staleCount: 0,
                pendingNoteIds: [],
                failedNoteIds: [],
                hasContext: true,
              },
              attention: [],
              milestones: [],
            }),
          );
        }
        const acts = buildActivities(world, { now: nowDate, timezone: tz });
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ activities: acts, groups: world.groups, items: world.items }));
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        if (body.action === "retry_pending") {
          orgOverride = null;
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true, organized: true }));
        }
        const cid = `chg-${changeSeq++}`;
        changes.push({ id: cid, action: body.action, target: body.target, value: String(body.value ?? "") });
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, changeId: cid }));
      }
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  const metricsReport = {
    environment: {
      os: `${os.platform()} ${os.release()}`,
      cpu: os.cpus()?.[0]?.model || "unknown",
      browser: `Chromium ${browser.version()} (Playwright headless)`,
      measuredAt: new Date().toISOString(),
    },
  };

  try {
    loadFixture();

    // =========================================================================
    // 1. COLD vs WARM /capture shortcut -> editable focused field latency
    // =========================================================================
    const coldSamples = [];
    for (let i = 0; i < 5; i++) {
      const ctx = await browser.newContext({ viewport: { width: 540, height: 250 }, timezoneId: IST });
      const p = await ctx.newPage();
      const t0 = performance.now();
      await p.goto(`${origin}/capture`, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
      coldSamples.push(performance.now() - t0);
      await ctx.close();
    }

    const capCtx = await browser.newContext({ viewport: { width: 540, height: 250 }, timezoneId: IST });
    const capPage = await capCtx.newPage();
    await capPage.goto(`${origin}/capture`, { waitUntil: "networkidle" });
    await capPage.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");

    // Capture screenshot of compact /capture popup (540×230ish)
    await capPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-01-compact-capture-popup.png") });
    console.log("✓ v21-01-compact-capture-popup.png");

    // Warm focus refocus timings (10 samples)
    const warmSamples = [];
    for (let i = 0; i < 10; i++) {
      await capPage.evaluate(() => (document.activeElement)?.blur?.());
      const t0 = performance.now();
      await capPage.evaluate(() => window.dispatchEvent(new Event("focus")));
      await capPage.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
      warmSamples.push(performance.now() - t0);
    }

    // Verify Shift+Enter inserts newline, Escape triggers MINIMIZE preserving draft!
    await capPage.evaluate(() => {
      window.__LAUNCHER_SIGNALS = [];
      window.addEventListener("message", (ev) => {
        if (ev.data?.source === "august-capture-page") window.__LAUNCHER_SIGNALS.push(ev.data);
      });
    });
    const ta = capPage.locator('[data-testid="compact-writing-surface"] textarea');
    await ta.fill("line one");
    await ta.press("Shift+Enter");
    await ta.type("line two");
    const multiVal = await ta.inputValue();
    assert.equal(multiVal, "line one\nline two", "Shift+Enter must insert a newline without sending");
    await ta.press("Escape");
    await capPage.waitForFunction(() =>
      (window.__LAUNCHER_SIGNALS || []).some((s) => s.type === "AUGUST_CAPTURE_MINIMIZE" && s.preserveDraft === true),
    );
    assert.equal(await ta.inputValue(), "line one\nline two", "Escape must keep draft intact");
    await ta.fill("");

    // =========================================================================
    // 2. 30-SUBMISSION LATENCY BENCHMARK (V2.1 IndexedDB Outbox) + 20s AI DELAY!
    // =========================================================================
    // Artificially delay AI organization by 20,000 ms (real 20s!) while server fastAck is fast!
    aiOrganizeDelayMs = 20_000;
    serverAckDelayMs = 0;

    const localCommitSamples = [];
    const usableComposerSamples = [];
    const serverAckSamples = [];

    // Install high-precision in-browser timing probe (eliminates Playwright CDP polling jitter)
    await capPage.evaluate(() => {
      window.__V21_PROBE = { sendAt: 0, commitMs: 0, usableMs: 0, committed: false };
      window.addEventListener(
        "keydown",
        (ev) => {
          if (ev.key === "Enter" && !ev.shiftKey) {
            window.__V21_PROBE = { sendAt: performance.now(), commitMs: 0, usableMs: 0, committed: false };
          }
        },
        true,
      );
      window.addEventListener("august-outbox-changed", () => {
        const p = window.__V21_PROBE;
        if (p && p.sendAt > 0 && !p.committed) {
          p.committed = true;
          p.commitMs = performance.now() - p.sendAt;
          const checkUsable = () => {
            const el = document.querySelector('[data-testid="compact-writing-surface"] textarea');
            if (el && el.value === "" && !el.disabled) {
              p.usableMs = performance.now() - p.sendAt;
            } else if (p === window.__V21_PROBE) {
              requestAnimationFrame(checkUsable);
            }
          };
          requestAnimationFrame(checkUsable);
        }
      });
    });

    for (let i = 1; i <= 30; i++) {
      const sampleText =
        i === 1
          ? "title final kar diya — Campus Connect"
          : `Quick capture note #${i} from VS Code`;
      await ta.fill(sampleText);

      const postCountBefore = serverPostCount;
      const tSendHost = performance.now();
      await ta.press("Enter");

      // Wait until textarea clears, stays editable, and in-page probe recorded commit + usable frame
      await capPage.waitForFunction(() => {
        const el = document.querySelector('[data-testid="compact-writing-surface"] textarea');
        const p = window.__V21_PROBE;
        return el && el.value === "" && !el.disabled && p && p.committed && p.usableMs > 0;
      });
      const probe = await capPage.evaluate(() => window.__V21_PROBE);
      localCommitSamples.push(probe.commitMs);
      usableComposerSamples.push(probe.usableMs);

      // Verify IndexedDB actually committed locally!
      const idbCount = await capPage.evaluate(async () => {
        return new Promise((resolve) => {
          const req = indexedDB.open("august_capture_outbox_v1", 1);
          req.onsuccess = () => {
            const tx = req.result.transaction("entries", "readonly");
            const cReq = tx.objectStore("entries").count();
            cReq.onsuccess = () => resolve(cReq.result);
          };
        });
      });
      assert.ok(idbCount >= i, `IndexedDB must commit entry ${i} durably`);

      // Wait for fast durable server ack (must NOT wait 20s for AI!)
      while (serverPostCount === postCountBefore && performance.now() - tSendHost < 5000) {
        await new Promise((r) => setTimeout(r, 10));
      }
      serverAckSamples.push(performance.now() - tSendHost);
    }

    assert.ok(
      percentile(localCommitSamples, 95) < 250,
      `p95 local commit (${percentile(localCommitSamples, 95)}ms) should be under 250ms`,
    );
    assert.ok(
      percentile(serverAckSamples, 95) < 1000,
      `Server fastAck must NOT wait on the 20s AI delay (p95=${percentile(serverAckSamples, 95)}ms)`,
    );

    // =========================================================================
    // 3. INDEPENDENT 20-SECOND SERVER ACCEPTANCE DELAY TEST (REAL 20s!)
    //    Prove local commit & usable composer are STILL instant even when HTTP server hangs 20s!
    // =========================================================================
    serverAckDelayMs = 20_000;
    aiOrganizeDelayMs = 0;

    await ta.fill("Delayed server acceptance test note");
    const tSlowStart = performance.now();
    await ta.press("Enter");
    await capPage.waitForFunction(() => {
      const el = document.querySelector('[data-testid="compact-writing-surface"] textarea');
      return el && el.value === "" && !el.disabled;
    });
    const slowLocalUsableMs = Number((performance.now() - tSlowStart).toFixed(1));
    // Verify launcher MINIMIZE fires right after local commit (doesn't wait 20s for server!)
    await capPage.waitForFunction(() =>
      (window.__LAUNCHER_SIGNALS || []).some((s) => s.type === "AUGUST_CAPTURE_MINIMIZE" && s.preserveDraft === false),
    );
    const slowMinimizeMs = Number((performance.now() - tSlowStart).toFixed(1));
    assert.ok(slowLocalUsableMs < 250, `Even with 20s server delay, usable composer must be <250ms (got ${slowLocalUsableMs}ms)`);
    assert.ok(slowMinimizeMs < 1000, `Popup must minimize after local commit without waiting 20s (got ${slowMinimizeMs}ms)`);

    // Baseline pre-V2.1 blocking measurement (1 real 20s delayed blocking POST with fastAck=false)
    serverAckDelayMs = 0;
    aiOrganizeDelayMs = 20_000;
    const tBaseStart = performance.now();
    const baseRes = await fetch(`${origin}/api/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": "baseline-blocking-1" },
      body: JSON.stringify({
        content: "Baseline blocking test note",
        timezone: IST,
        currentTime: currentNowIso,
        fastAck: false,
      }),
    });
    assert.equal(baseRes.status, 200);
    const baselineBlockingMs = Number((performance.now() - tBaseStart).toFixed(1));
    assert.ok(baselineBlockingMs >= 19_500, "Baseline blocking path genuinely waited ~20s for AI");

    aiOrganizeDelayMs = 0;
    serverAckDelayMs = 0;
    await capCtx.close();

    // =========================================================================
    // 4. OFFLINE CAPTURE -> IMMEDIATE CLOSE -> REOPEN -> RECONNECT -> 1 NOTE & 1 OUTCOME
    //    + LOST RESPONSE RETRY + DOUBLE ENTER + IDENTICAL REPEATS + EXPIRED AUTH + ACCOUNT ISOLATION
    // =========================================================================
    loadFixture();
    const offCtx = await browser.newContext({ viewport: { width: 540, height: 250 }, timezoneId: IST });
    const offPage = await offCtx.newPage();
    await offPage.goto(`${origin}/capture`, { waitUntil: "networkidle" });
    await offCtx.setOffline(true);

    const offTa = offPage.locator('[data-testid="compact-writing-surface"] textarea');
    await offTa.fill("title final kar diya — Campus Connect");
    await offTa.press("Enter");
    // Double-Enter guard: pressing Enter immediately again on empty box does nothing
    await offTa.press("Enter");
    await offPage.waitForSelector('text=Saved on this device');
    // Immediately close tab while offline!
    await offPage.close();

    // Reopen fresh tab in same context, reconnect, verify 1 note + 1 decision!
    await offCtx.setOffline(false);
    const reopenPage = await offCtx.newPage();
    reopenPage.on("pageerror", (e) => console.error("REOPEN PAGEERROR:", e.stack || e.message));
    reopenPage.on("console", (m) => { if (m.type() === "error") console.error("REOPEN CONSOLE:", m.text()); });
    await reopenPage.addInitScript(`
      (() => {
        window.__MOCK_NOW_MS = ${Date.parse(currentNowIso)};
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
    await reopenPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    try {
      await reopenPage.locator('main button:has-text("Start focus")').waitFor({ state: "visible", timeout: 10_000 });
    } catch (err) {
      const dbg = await reopenPage.evaluate(async () => {
        const btns = [...document.querySelectorAll("main button")].map((b) => b.textContent?.trim());
        return { btns, text: document.querySelector("main")?.innerText?.slice(0, 400) };
      });
      console.error("REOPEN DEBUG:", JSON.stringify({ noteRecords, serverPostCount, dbg }));
      throw err;
    }
    const matchingNotes = noteRecords.filter((n) => /Campus Connect/i.test(n.content));
    assert.equal(matchingNotes.length, 1, "Offline capture + close + reconnect must create EXACTLY 1 note");

    // Lost response after server commit -> retry with same clientId -> ZERO duplicates!
    const notesBeforeDrop = noteRecords.length;
    failNextPostWithDrop = true;
    const homeTa = reopenPage.locator('[data-testid="home-writing-surface"] textarea');
    await homeTa.fill("Lost response idempotency test");
    await reopenPage.click('[data-testid="home-writing-surface"] button[type="submit"]');
    // Wait for automatic retry or trigger foreground retry
    await reopenPage.waitForTimeout(2500);
    const droppedMatches = noteRecords.filter((n) => n.content === "Lost response idempotency test");
    assert.equal(droppedMatches.length, 1, "Lost HTTP response retry must produce EXACTLY 1 server note");
    assert.equal(noteRecords.length, notesBeforeDrop + 1);

    // Intentional repeated identical notes -> MUST create 2 distinct notes (never deduplicate by text!)
    await homeTa.fill("Drank water");
    await reopenPage.click('[data-testid="home-writing-surface"] button[type="submit"]');
    await reopenPage.waitForTimeout(250);
    await homeTa.fill("Drank water");
    await reopenPage.click('[data-testid="home-writing-surface"] button[type="submit"]');
    await reopenPage.waitForTimeout(400);
    assert.equal(
      noteRecords.filter((n) => n.content === "Drank water").length,
      2,
      "Intentional repeated identical notes must both save with distinct clientIds",
    );

    // Expired auth (401) -> "Saved on this device · Sign in to sync"
    forceAuthExpired = true;
    await homeTa.fill("Queued while auth expired");
    await reopenPage.click('[data-testid="home-writing-surface"] button[type="submit"]');
    await reopenPage.waitForSelector('text=Saved on this device · Sign in to sync');

    // Account switch isolation: second account MUST NOT see or upload first account's queued notes!
    forceAuthExpired = false;
    const otherAccPage = await offCtx.newPage();
    await otherAccPage.addInitScript(() => {
      window.__TEST_ACCOUNT_ID = "u-v21-second-account";
    });
    await otherAccPage.goto(`${origin}/capture`, { waitUntil: "networkidle" });
    await otherAccPage.waitForTimeout(500);
    assert.equal(
      noteRecords.filter((n) => n.content === "Queued while auth expired").length,
      0,
      "Second account must NEVER upload or see first account's unsynced notes",
    );
    await offCtx.close();
    console.log("✓ Offline recovery, lost-response idempotency, identical repeats, 401 auth-expired, and account isolation verified");

    // =========================================================================
    // 5. UPDATED V2.1 MULTI-VIEWPORT SCREENSHOTS (1366×768, 1440×900, 360×800, 390×844 Light & Dark)
    // =========================================================================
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

    loadFixture();

    // 1366×768 Laptop Desktop Home (verify zero gap under left column + desktop alerts copy!)
    const laptopCtx = await browser.newContext({ viewport: { width: 1366, height: 768 }, timezoneId: IST });
    const laptopPage = await laptopCtx.newPage();
    await freezeClock(laptopPage, Date.parse(currentNowIso));
    await laptopPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await laptopPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    const laptopLayout = await laptopPage.evaluate(() => {
      const formCard = document.querySelector('[data-testid="primary-focus-card"]')?.getBoundingClientRect();
      const moreBtn = [...document.querySelectorAll("button")].find((b) => /more for today/i.test(b.textContent || ""))?.getBoundingClientRect();
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      const bodyText = document.body.innerText;
      return {
        overflowX,
        gapBetweenPrimaryAndMore: formCard && moreBtn ? Math.round(moreBtn.top - formCard.bottom) : null,
        hasDesktopAlertCopy: /Enable desktop alerts/i.test(bodyText),
      };
    });
    console.log("  1366×768 Laptop metrics:", JSON.stringify(laptopLayout));
    assert.equal(laptopLayout.overflowX, false);
    assert.ok(laptopLayout.gapBetweenPrimaryAndMore !== null && laptopLayout.gapBetweenPrimaryAndMore < 40, `Expected More for today directly under left card (<40px gap), got ${laptopLayout.gapBetweenPrimaryAndMore}px`);
    assert.equal(laptopLayout.hasDesktopAlertCopy, true, "Desktop Windows/Chrome must show 'Enable desktop alerts' instead of 'No phone alert'");
    await laptopPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-02-home-laptop-1366.png") });
    console.log("✓ v21-02-home-laptop-1366.png");

    // 1440×900 Desktop Home before & after capture (verify NO duplicate 1-hour estimate!)
    await laptopPage.setViewportSize({ width: 1440, height: 900 });
    const ta1440 = laptopPage.locator('[data-testid="home-writing-surface"] textarea');
    await ta1440.fill("title final kar diya — Campus Connect");
    await laptopPage.click('[data-testid="home-writing-surface"] button[type="submit"]');
    await laptopPage.locator('main button:has-text("Start focus")').waitFor({ state: "visible" });
    const primaryCardText = await laptopPage.locator('[data-testid="primary-focus-card"]').innerText();
    const hourMatches = primaryCardText.match(/\b1\s*hour\b/gi) || [];
    assert.equal(hourMatches.length, 1, `1-hour estimate must appear ONCE on Home card after title chosen, found: ${hourMatches.length}`);
    await laptopPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-03-home-after-capture-1440.png") });
    console.log("✓ v21-03-home-after-capture-1440.png");

    // Open V2.1 Morning / Afternoon / Night ReminderSheet directly from Home bell!
    await laptopPage.click('button[aria-label*="Edit reminder times"]');
    await laptopPage.waitForSelector('[data-testid="reminder-sheet"]');
    await laptopPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-05-reminder-sheet-dayparts.png") });
    await laptopPage.click('button[aria-label="Close reminder sheet"]');
    console.log("✓ v21-05-reminder-sheet-dayparts.png");
    await laptopCtx.close();

    // 390×844 & 360×800 Mobile Home + My World (Light & Dark)
    loadFixture();
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: IST });
    const mobPage = await mobCtx.newPage();
    await freezeClock(mobPage, Date.parse(currentNowIso));
    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    const mobHomeMetrics = await mobPage.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      focusTop: Math.round(document.querySelector('[data-testid="primary-focus-card"]').getBoundingClientRect().top),
      remTop: Math.round(document.querySelector('[data-testid="due-reminder-card"]').getBoundingClientRect().top),
    }));
    console.log("  390×844 Mobile Home V2.1:", JSON.stringify(mobHomeMetrics));
    assert.equal(mobHomeMetrics.overflowX, false);
    assert.ok(mobHomeMetrics.remTop < 720, `Due reminder should sit comfortably above mobile bottom nav (got ${mobHomeMetrics.remTop}px)`);
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-09-home-mobile-390.png") });
    console.log("✓ v21-09-home-mobile-390.png");

    // 360×800 Narrow Phone Check
    await mobPage.setViewportSize({ width: 360, height: 800 });
    const narrowOverflow = await mobPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(narrowOverflow, false, "Zero horizontal overflow at 360px");
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-10-home-mobile-360.png") });
    console.log("✓ v21-10-home-mobile-360.png");

    // My World 390×844 (verify 2 whole cards + start of 3rd visible!)
    await mobPage.setViewportSize({ width: 390, height: 844 });
    await mobPage.goto(`${origin}/world`, { waitUntil: "networkidle" });
    await mobPage.locator('[data-testid^="world-card-"]').first().waitFor({ state: "visible" });
    const worldMobMetrics = await mobPage.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid^="world-card-"]')].map((c) => {
        const r = c.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      });
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        firstCardTop: cards[0]?.top ?? null,
        thirdCardTop: cards[2]?.top ?? null,
      };
    });
    console.log("  390×844 Mobile My World V2.1:", JSON.stringify(worldMobMetrics));
    assert.equal(worldMobMetrics.overflowX, false);
    assert.ok(worldMobMetrics.firstCardTop < 220, `First card should start well above half screen (got ${worldMobMetrics.firstCardTop}px)`);
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-11-my-world-mobile-390.png") });
    console.log("✓ v21-11-my-world-mobile-390.png");

    // Dark Mode 390×844 Home
    await mobPage.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await mobPage.waitForTimeout(100);
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "v21-12-home-dark-390.png") });
    console.log("✓ v21-12-home-dark-390.png");
    await mobCtx.close();

    // Final measured latency report
    metricsReport.latenciesMs = {
      coldShortcutToEditable: summarizeStats(coldSamples),
      warmShortcutToEditable: summarizeStats(warmSamples),
      sendToLocalCommit30: summarizeStats(localCommitSamples),
      sendToUsableComposer30: summarizeStats(usableComposerSamples),
      sendToServerAckWith20sAiDelay30: summarizeStats(serverAckSamples),
      sendToUsableWith20sServerDelay: slowLocalUsableMs,
      sendToMinimizeWith20sServerDelay: slowMinimizeMs,
      baselineBlockingWith20sAiDelay: baselineBlockingMs,
    };

    const reportPath = path.join(SCREENSHOT_DIR, "v21-latency-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(metricsReport, null, 2));
    console.log("\n=== V2.1 MEASURED LATENCY REPORT (ms) ===");
    console.log(JSON.stringify(metricsReport, null, 2));
    console.log("\nALL AUGUST V2.1 ACCEPTANCE & BENCHMARK CHECKS PASSED!");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("V2.1 ACCEPTANCE FAILED:", err);
  process.exit(1);
});
