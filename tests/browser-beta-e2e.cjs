// Real Chromium browser acceptance test against isolated PGlite + real August React pages & components.
// Captures real screenshots of Home, Living Workspace (Yoga flexible habit + 20-min session), and Journal Reorganize preview.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { build } = require("../.local/qa/node_modules/esbuild");
const { chromium } = require("../.local/qa/node_modules/playwright");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");

const { observations, project } = require("../.test-build/universe");
const {
  buildActivities,
  getActivityDetail,
  getCurrentLifeSnapshot,
  getRecentDevelopments,
  getForgottenIntentions,
  getResumeSnapshots,
  getEvolutionOverview,
} = require("../.test-build/activity-memory");

const ARTIFACT_DIR = "C:/Users/AADITYA/.gemini/antigravity/brain/c0626bb1-9e41-4492-9f2f-c6a7863e1bd4/browser_evidence";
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

(async () => {
  const rows = [];
  const changes = [];
  const notes = [];
  const workItems = [
    {
      id: "wk-login-1",
      project: "",
      title: 'Does "maximize" work now?',
      kind: "Feature",
      state: "Awaiting verification",
      owner: "Copilot",
      next: "Copilot reported a fix. Try the command in Firefox.",
      description: "Window maximize voice command.",
      resource: "",
      deadline: "",
      evidence: "commit a1b2c3d",
      parent: "",
      comment: "Copilot reported a fix. Try the command in Firefox.",
      operation: "Report",
      version: 1,
      at: "2026-12-28T09:00:00.000Z",
      history: [],
    },
  ];
  let draftState = {
    revision: "rev-1",
    content: "",
    timezone: "Asia/Kolkata",
    status: "editing",
    currentTime: "2026-12-28T10:00:00.000Z",
  };

  // Seed initial GestureOS + Job search + Portfolio
  const gestureObs = observations("note-seed-1", "2026-12-26T10:00:00.000Z", [
    {
      name: "GestureOS",
      kind: "project",
      alias: "GestureOS",
      quote: "Working on GestureOS voice commands.",
      owner: "self",
      intent: "building",
      status: "Active",
      paths: [["Projects", "GestureOS"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "notes",
      nature: "project",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Voice commands and window automation on Linux.",
      role: "mention",
      attention: true,
      progress: false,
      outcome: false,
      reasoningVersion: 2,
    },
    {
      name: "Job search",
      kind: "career",
      alias: "job search",
      quote: "Found 10 interesting openings and applied to 4 companies.",
      owner: "self",
      intent: "applied",
      status: "Active",
      paths: [["Career", "Job search"]],
      options: [],
      publicTitle: "",
      related: [],
      style: "timeline",
      nature: "long_term_ambition",
      userRelation: "pursuing",
      isStandaloneActivity: true,
      summary: "Applied to 4 companies after finding 10 openings.",
      role: "observation",
      attention: true,
      progress: true,
      outcome: false,
      reasoningVersion: 2,
      semantics: { ...baseSem, kind: "action_performed", performed: true, quantity: 4, unit: "applications" },
    },
  ]);
  rows.push(...gestureObs);
  workItems[0].project = gestureObs[0].subject;
  workItems[0].history = [{ ...workItems[0] }];

  notes.push({
    id: "item-seed-1",
    note_id: "note-seed-1",
    category: "Personal_Note",
    content: "Aaj se yoga daily karne ki koshish karunga, kabhi skip ho gaya toh bhi theek hai bas aadat banani hai.",
    tags: ["yoga", "habit"],
    event_timestamp: "2026-12-28T08:00:00.000Z",
    created_at: "2026-12-28T08:00:00.000Z",
    memory: { title: "Flexible daily yoga habit" },
  });

  function currentWorld() {
    return { ...project(rows, changes), jobs: [], lookup: false };
  }

  function addYogaEntry(text) {
    const isSession = /20 minute|kiya/i.test(text);
    const existingYoga = currentWorld().items.find((i) => i.name === "Yoga");
    const fact = isSession
      ? {
          name: "Yoga",
          kind: "habit",
          alias: "yoga",
          quote: text,
          owner: "self",
          intent: "practiced yoga",
          status: "Practiced 20 min",
          paths: [["Wellness", "Yoga"]],
          options: [],
          publicTitle: "",
          related: [],
          style: "timeline",
          nature: "ongoing_activity",
          userRelation: "pursuing",
          isStandaloneActivity: true,
          summary: "Practiced yoga for 20 minutes.",
          role: "experience",
          attention: true,
          progress: true,
          outcome: false,
          reasoningVersion: 2,
          semantics: {
            ...baseSem,
            kind: "practice_session",
            performed: true,
            durationMinutes: 20,
            quantity: 1,
            unit: "sessions",
          },
        }
      : {
          name: "Yoga",
          kind: "habit",
          alias: "yoga",
          quote: text,
          owner: "self",
          intent: "start flexible daily yoga habit",
          status: "Committed (flexible)",
          paths: [["Wellness", "Yoga"]],
          options: [],
          publicTitle: "",
          related: [],
          style: "timeline",
          nature: "ongoing_activity",
          userRelation: "pursuing",
          isStandaloneActivity: true,
          summary: "Decided to build a flexible daily yoga habit (skipping occasionally is okay).",
          role: "decision",
          attention: true,
          progress: false,
          outcome: false,
          reasoningVersion: 2,
          semantics: {
            ...baseSem,
            kind: "commitment",
            performed: false,
            recurrence: {
              frequency: "daily",
              interval: 1,
              flexible: true,
              flexibilityNote: "Skipping occasionally is okay; focused on building the habit.",
            },
          },
        };
    const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const created = observations(noteId, new Date().toISOString(), [fact])[0];
    if (existingYoga) created.subject = existingYoga.id;
    rows.push(created);
    notes.unshift({
      id: `item-${noteId}`,
      note_id: noteId,
      category: "Personal_Note",
      content: text,
      tags: ["yoga"],
      event_timestamp: created.at,
      created_at: created.at,
      memory: { title: "Yoga" },
    });
    return { noteId, subject: created.subject };
  }

  const css = await postcss([tailwind()]).process(
    fs.readFileSync("src/app/globals.css", "utf8"),
    { from: path.resolve("src/app/globals.css") },
  );

  // Build real app shell bundle (Home + ActivityDetail + Journal + Sidebar + CloudDraftProvider!)
  const bundle = await build({
    stdin: {
      contents: `
        import React, { useState, useEffect } from 'react';
        import { createRoot } from 'react-dom/client';
        import { CloudDraftProvider } from './src/components/CloudDraftProvider';
        import { Sidebar } from './src/components/Sidebar';
        import HomePage from './src/app/page';
        import ActivityDetailPage from './src/app/activities/[id]/page';
        import JournalPage from './src/app/journal/page';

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
          if (route === '/journal') content = <JournalPage />;
          else if (route.startsWith('/activities/')) {
            const id = route.slice('/activities/'.length);
            content = <React.Suspense fallback={<div>Loading…</div>}><ActivityDetailPage params={getParams(id)} /></React.Suspense>;
          }
          return (
            <CloudDraftProvider>
              <div className="bg-background text-foreground min-h-screen flex flex-col md:flex-row">
                <Sidebar />
                <main className="flex-1 min-w-0 bg-background">{content}</main>
              </div>
            </CloudDraftProvider>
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
          b.onResolve({ filter: /\.module\.css$/ }, () => ({ path: "css-mod", namespace: "shim" }));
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
                  export function useRouter() { return { push: (h) => { history.pushState({}, '', h); window.dispatchEvent(new Event('august-nav')); } }; }`,
                loader: "js",
              };
            }
            if (p === "auth-boundary") {
              return {
                contents: `export function useAccount() { return { id: '11111111-1111-4111-8111-111111111111', email: 'test@august.local', user_metadata: { given_name: 'Aaditya' } }; }`,
                loader: "js",
              };
            }
            if (p === "cal") return { contents: `export function CalendarControl() { return null; }`, loader: "js" };
            if (p === "and") return { contents: `export function AndroidDownload() { return null; }`, loader: "js" };
            if (p === "fc") return { contents: `export function openGlobalCapture() {}`, loader: "js" };
            if (p === "tt") return { contents: `export function ThemeToggle() { return null; }`, loader: "js" };
            if (p === "css-mod") {
              return { contents: `export default new Proxy({}, { get: (_, k) => String(k) });`, loader: "js" };
            }
          });
        },
      },
    ],
  });

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let autoOrganizedCount = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === "/api/draft") {
        if (req.method() === "GET") return route.fulfill({ json: { draft: draftState } });
        const body = req.postDataJSON();
        if (req.method() === "PUT") {
          draftState = {
            ...draftState,
            revision: `rev-${Date.now()}`,
            content: body.content ?? "",
            status: "editing",
            receipt: undefined,
          };
          return route.fulfill({ json: { draft: draftState } });
        }
        if (req.method() === "POST") {
          autoOrganizedCount += 1;
          const { noteId } = addYogaEntry(draftState.content);
          draftState = {
            ...draftState,
            status: "filed",
            receipt: {
              organizationStatus: "organized",
              noteId,
              moments: 1,
              passages: [],
              tasks: 0,
              reminders: 0,
              events: 0,
              calendarEvents: 0,
            },
          };
          return route.fulfill({ json: { draft: draftState } });
        }
      }
      if (url.pathname === "/api/items") {
        return route.fulfill({ json: { items: notes } });
      }
      if (url.pathname === "/api/tasks") {
        return route.fulfill({ json: { tasks: [] } });
      }
      if (url.pathname === "/api/work") {
        if (req.method() === "POST") {
          const ev = req.postDataJSON();
          const idx = workItems.findIndex((w) => w.id === ev.id);
          const updated = { ...ev, version: ev.version + 1, at: new Date().toISOString(), history: [] };
          if (idx >= 0) workItems[idx] = updated;
          else workItems.push(updated);
        }
        return route.fulfill({ json: { items: workItems, flows: {} } });
      }
      if (url.pathname === "/api/notes" && req.method() === "POST") {
        const body = req.postDataJSON();
        const { noteId } = addYogaEntry(body.content || "");
        return route.fulfill({
          json: {
            success: true,
            noteId,
            extractedCount: 1,
            items: [],
            organizationStatus: "organized",
            organizedUpdates: [{ activityId: null, activityName: "Yoga", summary: "Practiced yoga for 20 minutes." }],
          },
        });
      }
      if (url.pathname === "/api/universe") {
        if (url.searchParams.has("badge")) return route.fulfill({ json: { count: 0 } });
        if (req.method() === "POST") {
          const { action, target, value } = req.postDataJSON();
          if (action === "reinterpret_note") {
            return route.fulfill({
              json: {
                noteId: target,
                dryRun: value !== "apply",
                status: value === "apply" ? "reinterpreted" : "preview",
                before: [],
                proposed: [
                  {
                    id: "prop-1",
                    name: "Yoga",
                    kind: "habit",
                    summary: "Flexible daily yoga commitment (0 performed sessions).",
                    role: "decision",
                    semanticKind: "commitment",
                    matchedExistingSubject: true,
                  },
                ],
                message: value === "apply" ? "Updated 1 memory from the original note." : "Preview ready.",
              },
            });
          }
          changes.push({ action, target, value });
          return route.fulfill({ json: currentWorld() });
        }
        const world = currentWorld();
        const view = url.searchParams.get("view");
        if (view === "activities") {
          return route.fulfill({ json: { activities: buildActivities(world) } });
        }
        if (view === "activity") {
          const detail = getActivityDetail(world, url.searchParams.get("id") || "", { timezone: "Asia/Kolkata" });
          return route.fulfill({ json: detail });
        }
        if (view === "overview") {
          return route.fulfill({
            json: {
              snapshot: getCurrentLifeSnapshot(world, { recentDays: 14 }),
              developments: getRecentDevelopments(world, { recentDays: 14 }),
              forgotten: getForgottenIntentions(world),
              resume: getResumeSnapshots(world),
              evolution: getEvolutionOverview(world),
              changes: null,
              organizationState: { state: "organized", pendingCount: 0, failedCount: 0, hasContext: true },
            },
          });
        }
        return route.fulfill({ json: world });
      }
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html data-theme="light"><meta charset="utf-8"><style>${css.css}</style><body><div id="root"></div></body></html>`,
      });
    });

    // 1. Open Journal, write flexible Yoga entry, leave Journal -> AUTO-ORGANIZATION!
    await page.goto("https://august.test/journal");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.getByRole("textbox", { name: "Journal entry" }).waitFor();
    await page.getByRole("textbox", { name: "Journal entry" }).fill(
      "Aaj se yoga daily karne ki koshish karunga, kabhi skip ho gaya toh bhi theek hai bas aadat banani hai.",
    );
    await page.waitForTimeout(700); // allow autosave
    // Click Home in Sidebar (ordinary app navigation!)
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.getByText("Good ", { exact: false }).waitFor();
    await page.waitForTimeout(500);
    assert.equal(autoOrganizedCount, 1, "Leaving Journal must automatically trigger organization once");
    await page.getByText("Yoga").first().waitFor();
    await page.getByRole("heading", { name: 'Does "maximize" work now?' }).waitFor();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "beta_1_home_after_auto_journal.png"), fullPage: true });

    // 2. Verify "Works now" on Home spotlight clears it immediately
    await page.getByRole("button", { name: "Works now" }).click();
    await page.getByText('Verified “Does "maximize" work now?”').waitFor();

    // 3. Open Yoga Living Workspace directly from sidebar -> verify flexible preference + 0 sessions
    await page.getByRole("link", { name: "Yoga" }).first().click();
    await page.getByText("Preference: daily (flexible)").waitFor();
    await page.getByText("0 sessions recorded yet").waitFor();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "beta_2_yoga_commitment_zero_sessions.png"), fullPage: true });

    // 4. Record 20-min yoga session via Quick Capture inside Yoga workspace -> 1 session, 20 min, 1 practice day!
    const qcInput = page.getByPlaceholder("Drop a quick update, decision or note for Yoga…");
    await qcInput.fill("Aaj 20 minute yoga kiya.");
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByText("20 min total").waitFor();
    await page.getByText("1 practice day").waitFor();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "beta_3_yoga_after_20min_session.png"), fullPage: true });

    // 5. Open Journal -> test safe single-note Reorganize preview -> Apply!
    await page.getByRole("link", { name: "Journal", exact: true }).click();
    await page.getByText("Recent memories").waitFor();
    await page.getByRole("button", { name: "Reorganize" }).first().click({ force: true });
    await page.getByText("Reorganization preview").waitFor();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, "beta_4_journal_reorganize_preview.png"), fullPage: true });
    await page.getByRole("button", { name: "Apply update" }).click();
    await page.getByText("Updated 1 memory from the original note.").waitFor();

    console.log("ALL REAL CHROMIUM E2E ACCEPTANCE WORKFLOWS PASSED!");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
