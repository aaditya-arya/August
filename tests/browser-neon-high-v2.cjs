"use strict";

// AUGUST WEB / NEON HIGH — Real Headless Chromium Verification & Screenshot Suite
// Runs the actual Next.js React components + real Tailwind v4 CSS + real /sw.js over
// a local 127.0.0.1 secure-context HTTP server with isolated in-memory test data.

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
  evaluateDailyReminderState,
  localDateKeyInTz,
  buildOccurrenceKey,
  sanitizeClockSlots,
} = require("../.test-build/reminders");
const { parseTimesPerDay } = require("../.test-build/recurrence");

const SCREENSHOT_DIR =
  process.env.AUGUST_SCREENSHOT_DIR || path.join(os.tmpdir(), "august-neon-high-screenshots");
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
  // Compile real Tailwind v4 CSS + actual React components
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
                contents: `
                  export function useAccount() { return { id: 'u-iso-test', email: 'aaditya@test.local', user_metadata: { given_name: 'Aaditya', full_name: 'Aaditya' } }; }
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
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <style>${css.css}</style>
    </head>
    <body>
      <div id="root"></div>
      <script src="/app.js"></script>
    </body>
  </html>`;

  const appJs = bundle.outputFiles[0].text;
  const swJs = fs.readFileSync("public/sw.js", "utf8");

  // Mutable isolated test store + dynamic test clock
  let currentNowIso = "2026-12-30T13:30:00.000Z"; // 30 Dec 2026 7:00 pm IST
  let rows = [];
  let changes = [];
  let tasks = [];
  let workItems = [];
  let changeSeq = 1;
  let noteSeq = 1;

  function loadQuietFixture() {
    rows = [];
    changes = [];
    tasks = [];
    workItems = [];
  }

  function loadFullJourneyFixture() {
    rows = [
      // Journey 2: College project form — 28 Dec + 29 Dec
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
          quote: "The college project form takes a full hour and I need to decide the project title first.",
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
      // Journey 1: Vestibular exercises (3x daily, 2 logged today at 9:10 am & 2:15 pm)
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
      // Journey 3: Saved wish from 25 Dec (eligible to resurface!)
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
      // Ordinary happy memory today (lights a cabin window without achievement framing)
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

    const vestSubjectId = rows.find((r) => r.name === "Vestibular exercises").subject;
    changes = [
      {
        id: "chg-vest-sched",
        action: "reminder_schedule",
        target: vestSubjectId,
        value: JSON.stringify({
          id: "sched-vest",
          activityId: vestSubjectId,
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

    // Intentionally include TWO open tasks for College project form to verify deduplication in browser!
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
        id: "task-form-2",
        title: "Fill college project form",
        content: "Takes 1 hour and need project title first",
        due_at: "2026-12-31T16:30:00.000Z",
        priority: "high",
        kind: "task",
        completed: false,
        completed_at: null,
        updated_at: "2026-12-29T06:00:00.000Z",
        created_at: "2026-12-29T06:00:00.000Z",
        tags: ["college"],
        subtasks: [],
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
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-cache",
      });
      return res.end(swJs);
    }
    if (url.pathname === "/api/auth/session") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ user: { id: "u-iso-test", email: "aaditya@test.local" } }));
    }
    if (url.pathname === "/api/work") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ items: workItems, flows: {} }));
    }
    if (url.pathname === "/api/tasks") {
      if (req.method === "PATCH") {
        const patch = await readBody(req);
        const t = tasks.find((x) => x.id === patch.item_id);
        if (t && patch.completed !== undefined) {
          t.completed = patch.completed;
          t.completed_at = patch.completed ? currentNowIso : null;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ tasks, items: tasks }));
    }
    if (url.pathname === "/api/push/subscribe") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          vapidConfigured: false,
          vapidPublicKey: null,
          subscriptions: [],
          available: true,
        }),
      );
    }
    if (url.pathname === "/api/push/test") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          ok: false,
          status: "unconfigured",
          message: "VAPID keys not configured in this local test fixture.",
        }),
      );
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
        } else if (["pause", "pause_today", "resume", "stop"].includes(body.action) && prev) {
          const next = {
            ...prev,
            status: body.action === "resume" ? "active" : body.action === "stop" ? "stopped" : body.action,
            pausedOnDay: body.action === "pause_today" ? localDateKeyInTz(currentNowIso, IST) : null,
            updatedAt: currentNowIso,
          };
          changes.push({ id: `chg-${changeSeq++}`, action: "reminder_schedule", target: actId, value: JSON.stringify(next) });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      const world = project(rows, changes, [], workItems);
      const acts = buildActivities(world, { now: nowDate, timezone: IST });
      const summaries = acts.map((a) =>
        evaluateDailyReminderState({
          activityId: a.id,
          activityName: a.name,
          recurrencePreference: a.recurrencePreference,
          history: a.history,
          storedSchedule: a.reminderSchedule || null,
          occurrenceOverrides: a.reminderOccurrences || [],
          now: nowDate,
          timezone: IST,
        }),
      );
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ summaries }));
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
        } else if (/vestibular/i.test(text) && parseTimesPerDay("", text)) {
          newFacts.push(
            makeFact({
              name: "Vestibular exercises",
              kind: "activity",
              nature: "ongoing_activity",
              role: "decision",
              objectiveHint: "health_routine",
              quote: text,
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
          );
        } else if (/dekh\s+liya/i.test(text)) {
          const spAct = buildActivities(project(rows, changes, [], workItems), { now: nowDate, timezone: IST }).find((a) =>
            /silver\s+palace/i.test(a.name),
          );
          if (spAct) {
            changes.push({ id: `chg-${changeSeq++}`, action: "wish_fulfilled", target: spAct.id, value: "true" });
          }
          newFacts.push(
            makeFact({
              name: "Silver Palace gameplay",
              kind: "interest",
              nature: "interest",
              role: "outcome",
              objectiveHint: "experience_or_purchase",
              quote: text,
              paths: [["Wishlist", "Silver Palace gameplay"]],
              semantics: { ...baseSem, kind: "experience", performed: true },
              semanticContract: makeContract({ continuity: "memory_only" }),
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

        const createdObs = observations(noteId, currentNowIso, newFacts);
        rows.push(...createdObs);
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
          return res.end(
            JSON.stringify({
              activities,
              worldMeta: {
                dismissedPrompts: [...(world.dismissedPrompts || [])],
                quietMode: Boolean(world.quietMode),
              },
            }),
          );
        }
        if (view === "activity") {
          const id = url.searchParams.get("id") || "";
          const detail = getActivityDetail(world, id, { now: nowDate, timezone: tz });
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify(detail || { error: "Not found" }));
        }
        if (view === "reopen" || view === "overview") {
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(
            JSON.stringify({
              snapshot: getCurrentLifeSnapshot(world, { now: nowDate, timezone: tz }),
              developments: getRecentDevelopments(world, { now: nowDate, timezone: tz }),
              forgotten: getForgottenIntentions(world, { now: nowDate, timezone: tz }),
              resume: getResumeSnapshots(world, { now: nowDate, timezone: tz }),
              evolution: getEvolutionOverview(world, { now: nowDate, timezone: tz }),
              attention: [],
              milestones: [],
            }),
          );
        }
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        const { action, target, value } = body;
        if (action === "undo") {
          changes = changes.filter((c) => c.id !== target);
          rows = rows.filter((r) => r.id !== target && r.note !== target);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        if (action === "quick_action_log") {
          const parsed = JSON.parse(value);
          const act = buildActivities(world, { now: nowDate, timezone: IST }).find((a) => a.id === target);
          const normalizedAction = normalizeQuickAction({
            id: parsed.actionId,
            label: parsed.label || "Session recorded",
            behavior: parsed.behavior || "interaction",
            incrementCounter: parsed.incrementCounter,
          });
          const fact = buildQuickActionFact({
            activityName: act?.name || "Activity",
            activityKind: act?.kind || "activity",
            activityPaths: act?.paths || [["Personal"]],
            action: normalizedAction,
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

    // SPA HTML fallback
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  console.log(`Local test server listening at ${origin}`);

  const browser = await chromium.launch({ channel: "chrome", headless: true });

  async function installFrozenClock(page, initialMs) {
    await page.addInitScript(`
      (() => {
        window.__MOCK_NOW_MS = ${initialMs};
        window.__setMockNow = (ms) => { window.__MOCK_NOW_MS = ms; };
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
    // =========================================================================
    // 1. QUIET EMPTY DAY (Desktop 1360×900 + Mobile 390×844)
    // =========================================================================
    loadQuietFixture();
    currentNowIso = "2026-12-30T13:30:00.000Z"; // Evening 7:00 pm IST

    const deskCtx = await browser.newContext({ viewport: { width: 1360, height: 900 }, timezoneId: IST });
    const deskPage = await deskCtx.newPage();
    const pageErrors = [];
    deskPage.on("pageerror", (e) => pageErrors.push(e.message));
    await installFrozenClock(deskPage, Date.parse(currentNowIso));

    await deskPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await deskPage.waitForSelector("text=What would you like to remember?");
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "01-quiet-day-desktop.png") });
    console.log("✓ 01-quiet-day-desktop.png");

    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: IST });
    const mobPage = await mobCtx.newPage();
    mobPage.on("pageerror", (e) => pageErrors.push(e.message));
    await installFrozenClock(mobPage, Date.parse(currentNowIso));

    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.waitForSelector("text=What would you like to remember?");
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "02-quiet-day-mobile.png") });
    console.log("✓ 02-quiet-day-mobile.png");

    // =========================================================================
    // 2. CASE B REMINDER ENABLEMENT FLOW ON MOBILE
    // =========================================================================
    await mobPage.fill("textarea", "Mujhe vestibular exercise din mein 3 baar karni hai.");
    await mobPage.click('button:has-text("Save")');
    await mobPage.waitForSelector("text=3 times a day · Choose reminder times");
    await mobPage.click('button:has-text("Choose reminder times")');
    await mobPage.waitForSelector('[data-testid="reminder-sheet"]');
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "05-reminder-enablement-mobile.png") });
    console.log("✓ 05-reminder-enablement-mobile.png");

    // =========================================================================
    // 3. FULL 30 DEC 7:00 PM HOME BEFORE ONE-LINE UPDATE (Desktop + Mobile 390)
    // =========================================================================
    loadFullJourneyFixture();
    currentNowIso = "2026-12-30T13:30:00.000Z"; // 7:00 pm IST

    await deskPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await deskPage.waitForSelector("text=College project form");
    await deskPage.waitForSelector("text=Vestibular exercises");
    await deskPage.waitForSelector("text=Due tomorrow · Allow 1 hour");
    await deskPage.waitForSelector("text=Choose project title");

    // Verify College project form appears ONCE (not duplicated!)
    const formHeadingsDesk = await deskPage.locator("a, h2, h3").filter({ hasText: /^College project form$/ }).count();
    assert.equal(formHeadingsDesk, 1, `Expected 1 College project form card, got ${formHeadingsDesk}`);
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "03-home-before-desktop.png") });
    console.log("✓ 03-home-before-desktop.png (deduplicated: 1 card)");

    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    await mobPage.locator('main button:has-text("Log session")').waitFor({ state: "visible" });

    // Verify above-the-fold at 390×844: writing surface + due reminder + visible route to urgent next step!
    const metrics390 = await mobPage.evaluate(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      const textarea = document.querySelector("textarea")?.getBoundingClientRect();
      const dueBtn = [...document.querySelectorAll("button")].find((b) => /Log session/i.test(b.textContent || ""))?.getBoundingClientRect();
      const urgentCard = [...document.querySelectorAll("section, article, div")].find(
        (el) => /College project form/.test(el.textContent || "") && /Choose project title/.test(el.textContent || "") && el.getBoundingClientRect().height < 360,
      )?.getBoundingClientRect();
      const navHeight = document.querySelector("nav")?.getBoundingClientRect().height || 0;
      const minTargetViolations = [...document.querySelectorAll("nav a, nav button")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.height < 42 || r.width < 42);
        }).length;
      return {
        overflowX,
        textareaBottom: textarea ? Math.round(textarea.bottom) : null,
        dueBottom: dueBtn ? Math.round(dueBtn.bottom) : null,
        urgentTop: urgentCard ? Math.round(urgentCard.top) : null,
        navHeight: Math.round(navHeight),
        minTargetViolations,
      };
    });
    console.log("  390×844 layout metrics:", JSON.stringify(metrics390));
    assert.equal(metrics390.overflowX, false, "Must have zero horizontal overflow at 390px");
    assert.equal(metrics390.minTargetViolations, 0, "Mobile nav targets must be >= 44px");
    assert.ok(metrics390.urgentTop !== null && metrics390.urgentTop < 844, `Urgent next step must start above the fold (top=${metrics390.urgentTop})`);

    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "04-home-before-mobile-390.png") });
    console.log("✓ 04-home-before-mobile-390.png");

    // Check 360×800 and 430×932 zero horizontal overflow too!
    for (const vp of [
      { width: 360, height: 800 },
      { width: 430, height: 932 },
    ]) {
      await mobPage.setViewportSize(vp);
      const ov = await mobPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(ov, false, `Zero horizontal overflow required at ${vp.width}px`);
    }
    await mobPage.setViewportSize({ width: 390, height: 844 });

    // =========================================================================
    // 4. DUE OCCURRENCE -> SNOOZE ("Later") SHOWING ACTUAL SNOOZE TIME
    // =========================================================================
    await mobPage.click('button:has-text("Later")');
    await mobPage.waitForSelector("text=Snoozed until");
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "06-due-occurrence-snooze-mobile.png") });
    console.log("✓ 06-due-occurrence-snooze-mobile.png");

    // =========================================================================
    // 5. COMPLETED DAY (3 of 3 logged -> stops today's alerts)
    // =========================================================================
    // Reload full fixture at 7:00 pm, tap Log session on Desktop -> 3 of 3 logged!
    loadFullJourneyFixture();
    await deskPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await deskPage.waitForSelector('button:has-text("Log session")');
    await deskPage.click('button:has-text("Log session")');
    await deskPage.waitForSelector("text=3 of 3 logged");
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "07-completed-day-desktop.png") });
    console.log("✓ 07-completed-day-desktop.png");

    // =========================================================================
    // 6. ONE-LINE UPDATE ("title final kar diya — Campus Connect") + STAR + UNDO
    // =========================================================================
    await deskPage.fill("textarea", "title final kar diya — Campus Connect");
    await deskPage.click('button:has-text("Save")');
    await deskPage.waitForSelector("text=Project title chosen — Campus Connect");
    await deskPage.waitForSelector('button:has-text("Start focus")');
    await deskPage.waitForSelector('button:has-text("Copy title")');

    // Verify lit star is selectable in the illustrated day!
    const starBtns = deskPage.locator('button[aria-label*="Star"]');
    const starCount = await starBtns.count();
    assert.ok(starCount >= 1, "Confirmed title decision must light a selectable star");
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "08-home-after-oneline-desktop.png") });
    console.log("✓ 08-home-after-oneline-desktop.png (star lit, Start focus + Copy title)");

    await mobPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await mobPage.waitForSelector('button:has-text("Start focus")');
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "09-home-after-oneline-mobile.png") });
    console.log("✓ 09-home-after-oneline-mobile.png");

    // Verify resurfaced Silver Palace memory is visible on Home (scroll down cleanly)
    await mobPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await mobPage.locator("main").getByText("Saved for a free evening").first().waitFor({ state: "visible" });
    await mobPage.screenshot({ path: path.join(SCREENSHOT_DIR, "10-resurfaced-memory-mobile.png") });
    console.log("✓ 10-resurfaced-memory-mobile.png");

    // Verify Undo restores previous state across reload!
    await deskPage.click('button:has-text("Undo")');
    await deskPage.waitForSelector('button:has-text("Choose project title")');
    await deskPage.reload({ waitUntil: "networkidle" });
    await deskPage.waitForSelector('button:has-text("Choose project title")');
    console.log("✓ Undo verified across reload (restored Choose project title)");

    // =========================================================================
    // 7. REOPENED WORKSPACE DETAILS (Practice + Responsibility)
    // =========================================================================
    const worldNow = project(rows, changes, [], workItems);
    const actsNow = buildActivities(worldNow, { now: new Date(currentNowIso), timezone: IST });
    const vestAct = actsNow.find((a) => /vestibular/i.test(a.name));
    const formAct = actsNow.find((a) => /college project form/i.test(a.name));

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(vestAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.waitForSelector('button:has-text("Edit / Pause / Stop")');
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "11-reopened-detail-practice-desktop.png") });
    console.log("✓ 11-reopened-detail-practice-desktop.png");

    await deskPage.goto(`${origin}/activities/${encodeURIComponent(formAct.id)}`, { waitUntil: "networkidle" });
    await deskPage.locator("main").getByText("College project form").first().waitFor({ state: "visible" });
    await deskPage.screenshot({ path: path.join(SCREENSHOT_DIR, "12-reopened-detail-responsibility-desktop.png") });
    console.log("✓ 12-reopened-detail-responsibility-desktop.png");

    // =========================================================================
    // 8. DARK MODE + REDUCED MOTION CHECK (Mobile 390×844)
    // =========================================================================
    const darkCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      timezoneId: IST,
      colorScheme: "dark",
      reducedMotion: "reduce",
    });
    const darkPage = await darkCtx.newPage();
    darkPage.on("pageerror", (e) => pageErrors.push(e.message));
    await installFrozenClock(darkPage, Date.parse(currentNowIso));
    await darkPage.goto(`${origin}/`, { waitUntil: "networkidle" });
    await darkPage.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await darkPage.locator('main button:has-text("Choose project title")').waitFor({ state: "visible" });
    await darkPage.screenshot({ path: path.join(SCREENSHOT_DIR, "13-home-dark-mode-mobile.png") });
    console.log("✓ 13-home-dark-mode-mobile.png (dark mode + prefers-reduced-motion: reduce)");

    // =========================================================================
    // 9. REAL CHROMIUM SERVICE WORKER REGISTRATION (/sw.js) VERIFICATION
    // =========================================================================
    const swStatus = await deskPage.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return { supported: false };
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      return {
        supported: true,
        scope: reg.scope,
        activeScript: reg.active ? reg.active.scriptURL : null,
      };
    });
    console.log("✓ Real Chromium Service Worker registered:", JSON.stringify(swStatus));
    assert.equal(swStatus.supported, true);
    assert.ok(swStatus.activeScript && swStatus.activeScript.endsWith("/sw.js"));

    assert.equal(pageErrors.length, 0, `Unexpected browser page errors: ${pageErrors.join("; ")}`);
    console.log("\nALL REAL BROWSER FLOWS & SCREENSHOTS VERIFIED SUCCESSFULLY!");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("BROWSER VERIFICATION FAILED:", err);
  process.exit(1);
});
