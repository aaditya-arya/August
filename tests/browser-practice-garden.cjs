// Real Chromium Playwright verification for:
// Part 1: Contextual visual identity & anchored Notion-style WorkspaceIconPicker across Sidebar + My World + Workspace
// Part 2: Reusable Progressive Recurring-Practice Workspace ("Practice Garden") States A–E + Dark Mode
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

function daysAgoIso(days, hour = 7) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString();
}

(async () => {
  let rows = [];
  let changes = [];

  function seedFreshWorkspace() {
    rows = [];
    changes = [];
    const seedTime = new Date().toISOString();

    const yogaCommit = observations("note-yoga-commit", seedTime, [
      {
        name: "yoga",
        kind: "habit",
        alias: "yoga",
        quote:
          "Aaj maine decide kiya hai ki main daily yoga karunga, kabhi skip ho to ho but fir try yahi hai ki ye aadat me laana hai.",
        owner: "self",
        intent: "build daily yoga habit",
        status: "Committed (flexible)",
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
          recurrence: {
            frequency: "daily",
            interval: 1,
            flexible: true,
            flexibilityNote: "kabhi skip ho to ho",
          },
        },
      },
    ])[0];

    const others = observations("note-others", daysAgoIso(2, 10), [
      {
        name: "GestureOS",
        kind: "project",
        alias: "GestureOS",
        quote: "Developing GestureOS, an intelligent Linux desktop with voice commands and hand gestures.",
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
        quote: "Building SignalDesk, a financial intelligence platform for equities and commodities.",
        owner: "self",
        intent: "building",
        status: "Active",
        paths: [["Projects", "SignalDesk"]],
        options: [],
        publicTitle: "",
        related: [],
        style: "notes",
        nature: "project",
        role: "mention",
        userRelation: "pursuing",
        isStandaloneActivity: true,
        summary: "Financial intelligence platform for equities and commodities.",
        attention: true,
        progress: false,
        outcome: false,
        reasoningVersion: 2,
      },
      {
        name: "NEST 3.0",
        kind: "competition",
        alias: "NEST 3.0",
        quote: "Participating in NEST 3.0 clinical trial research competition.",
        owner: "self",
        intent: "competing",
        status: "Active",
        paths: [["Research", "Competitions"]],
        options: [],
        publicTitle: "",
        related: [],
        style: "notes",
        nature: "project",
        role: "mention",
        userRelation: "pursuing",
        isStandaloneActivity: true,
        summary: "Clinical trial data specification problem statement.",
        attention: true,
        progress: false,
        outcome: false,
        reasoningVersion: 2,
      },
      {
        name: "August",
        kind: "project",
        alias: "August",
        quote: "Developing August, a personal memory application.",
        owner: "self",
        intent: "building",
        status: "Active",
        paths: [["Projects", "August"]],
        options: [],
        publicTitle: "",
        related: [],
        style: "notes",
        nature: "project",
        role: "mention",
        userRelation: "pursuing",
        isStandaloneActivity: true,
        summary: "Personal memory and life continuity application.",
        attention: true,
        progress: false,
        outcome: false,
        reasoningVersion: 2,
      },
      {
        name: "Job search",
        kind: "career",
        alias: "job search",
        quote: "Searching and applying for full-time software engineering jobs.",
        owner: "self",
        intent: "applying",
        status: "Active",
        paths: [["Career", "Job search"]],
        options: [],
        publicTitle: "",
        related: [],
        style: "timeline",
        nature: "long_term_ambition",
        role: "mention",
        userRelation: "pursuing",
        isStandaloneActivity: true,
        summary: "Discovering and applying to full-time software roles.",
        attention: true,
        progress: false,
        outcome: false,
        reasoningVersion: 2,
      },
    ]);

    rows.push(yogaCommit, ...others);
    return yogaCommit.subject;
  }

  function seedEstablishedMonthHistory(yogaId) {
    // Replace yoga commitment with a 30-day-old origin + realistic 16-day practice history + 2 rest days
    rows = rows.filter((r) => r.subject !== yogaId);
    const origin = observations("note-yoga-origin", daysAgoIso(31, 7), [
      {
        name: "yoga",
        kind: "habit",
        alias: "yoga",
        quote: "kabhi skip ho to ho but fir try yahi hai ki ye aadat me laana hai",
        owner: "self",
        intent: "build daily yoga habit",
        status: "Committed (flexible)",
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
          recurrence: {
            frequency: "daily",
            interval: 1,
            flexible: true,
            flexibilityNote: "kabhi skip ho to ho",
          },
        },
      },
    ])[0];
    origin.subject = yogaId;
    rows.push(origin);

    // 16 practice days across the past month, with 2 deliberate breaks (>=4d) and growing duration (10 -> 25 min)
    const schedule = [
      { ago: 30, min: 10, note: "Gentle morning stretch to get started" },
      { ago: 29, min: 10, note: "" },
      { ago: 28, min: 15, note: "Surya Namaskar rounds" },
      { ago: 27, rest: true, note: "Travel day" },
      // 5-day gap -> return #1 at ago 22
      { ago: 22, min: 15, note: "Back on the mat after travel" },
      { ago: 21, min: 15, note: "" },
      { ago: 20, min: 20, note: "Felt noticeably calmer" },
      { ago: 18, min: 20, note: "" },
      { ago: 17, min: 20, note: "" },
      { ago: 16, rest: true, note: "Rest day" },
      // 5-day gap -> return #2 at ago 11
      { ago: 11, min: 20, note: "Evening unwind flow" },
      { ago: 10, min: 20, note: "" },
      { ago: 9, min: 20, note: "" },
      { ago: 7, min: 25, note: "Full pranayama + mobility flow" },
      { ago: 5, min: 20, note: "" },
      { ago: 4, min: 25, note: "" },
      { ago: 2, min: 25, note: "Deep breathwork and shoulder stretch" },
      { ago: 1, min: 25, note: "Steady morning flow" },
    ];

    schedule.forEach((item, idx) => {
      const at = daysAgoIso(item.ago, 7);
      const fact = buildQuickActionFact({
        activityName: "yoga",
        activityKind: "habit",
        activityPaths: [["Personal", "Health"]],
        action: item.rest
          ? { id: "rest_day", label: "Rest day", behavior: "observation" }
          : { id: "practice_session", label: "I practised", behavior: "interaction", incrementCounter: true },
        isRestDay: Boolean(item.rest),
        durationMinutes: item.rest ? null : item.min,
        optionalNote: item.note || undefined,
        count: 1,
      });
      rows.push({
        ...fact,
        id: `est-${idx}`,
        note: `note-est-${idx}`,
        subject: yogaId,
        at,
      });
    });
  }

  const yogaId = seedFreshWorkspace();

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
          let content = <ActivitiesPage />;
          if (route.startsWith('/activities/')) {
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
          body: JSON.stringify({ items: [], flows: {} }),
        });
      }
      if (url.pathname === "/api/tasks") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ tasks: [] }),
        });
      }
      if (url.pathname === "/api/notes" && req.method() === "DELETE") {
        const noteId = url.searchParams.get("id");
        rows = rows.filter((r) => r.note !== noteId);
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
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ count: 0 }),
            });
          }
          const view = url.searchParams.get("view");
          if (view === "activities") {
            const activities = buildActivities(world, { timezone: "Asia/Kolkata" });
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ activities }),
            });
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
          if (body.action === "activity_meta") {
            changes.push({ action: "activity_meta", target: body.target, value: body.value });
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ok: true }),
            });
          }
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
              durationMinutes: payload.durationMinutes ?? null,
              isRestDay: payload.isRestDay === true,
            });
            const obsId = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const noteId = `note-${obsId}`;
            rows.push({
              ...fact,
              id: obsId,
              note: noteId,
              subject: item.id,
              at: payload.occurredAt || new Date().toISOString(),
            });
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                ok: true,
                observationId: obsId,
                noteId,
                activityId: item.id,
              }),
            });
          }
          if (body.action === "update_quick_action") {
            const payload = JSON.parse(body.value);
            const existing = rows.find((r) => r.id === body.target);
            if (existing) {
              const mins = payload.durationMinutes ?? null;
              const note = (payload.note || "").trim();
              if (existing.semantics) existing.semantics.durationMinutes = mins;
              existing.summary = `I practised${mins ? ` (${mins} min)` : ""}${note ? ` — ${note}` : ""}`;
              existing.quote = existing.summary;
            }
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ok: true, observationId: body.target }),
            });
          }
          if (["pin", "unpin", "pause", "resume", "archive", "conclude", "identify", "description"].includes(body.action)) {
            changes.push({ action: body.action, target: body.target, value: body.value });
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ok: true }),
            });
          }
        }
      }
      if (url.pathname === "/app.js") {
        return route.fulfill({
          status: 200,
          contentType: "application/javascript",
          body: bundle.outputFiles[0].text,
        });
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

    // === SCREENSHOT 1: My World & Anchored Contextual Icon Picker ===
    await page.goto("http://august.test/world");
    await page.waitForSelector('button[aria-label="Change icon for yoga"]');
    // Verify Yoga does NOT show dumbbell, and sibling workspaces have distinct contextual icons
    const bodyTextWorld = await page.locator("body").innerText();
    assert.ok(bodyTextWorld.includes("Yoga"), "Title should be naturally capitalized as Yoga");
    assert.ok(bodyTextWorld.includes("🧘"), "Yoga should automatically show contextual 🧘 icon");
    assert.ok(bodyTextWorld.includes("🖐️"), "GestureOS should show contextual 🖐️ icon");
    assert.ok(bodyTextWorld.includes("📡"), "SignalDesk should show contextual 📡 icon");
    assert.ok(bodyTextWorld.includes("🧬"), "NEST 3.0 should show contextual 🧬 icon");
    assert.ok(bodyTextWorld.includes("🪶"), "August should show contextual 🪶 icon");
    assert.ok(bodyTextWorld.includes("💼"), "Job search should show contextual 💼 icon");

    // Click Yoga's icon button — must open anchored popover WITHOUT navigating!
    await page.click('button[aria-label="Change icon for yoga"]');
    await page.waitForSelector('div[role="dialog"][aria-label="Choose icon for yoga"]');
    assert.equal(new URL(page.url()).pathname, "/world", "Clicking icon in row must not navigate into workspace");
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "pg_1_icon_picker.png"),
      fullPage: false,
    });

    // Pick 🪷 in the icon picker -> verify Sidebar + My World synchronize immediately!
    await page.click('button[aria-label="Select 🪷"]');
    await page.waitForTimeout(250);
    const sidebarTextAfterPick = await page.locator("#app-sidebar").innerText();
    assert.ok(sidebarTextAfterPick.includes("🪷"), "Sidebar must immediately reflect picked 🪷 icon");

    // === SCREENSHOT 2: New zero-session Yoga workspace (State A) ===
    await page.click('a:has-text("Yoga")');
    await page.waitForSelector('h1:has-text("Yoga")');
    await page.waitForSelector('button:has-text("I practised")');
    const stateAText = await page.locator("main").innerText();
    assert.ok(stateAText.includes("Did you practise today?"), "Primary daily prompt must appear above the fold");
    assert.ok(stateAText.includes("I'd like to practise daily, with room for days off."), "Single warm intention subtitle");
    assert.ok(!stateAText.includes("Paste report"), "Must NOT show Paste report on Yoga");
    assert.ok(!stateAText.includes("Sessions & targets"), "Must NOT show Sessions & targets on Yoga");
    assert.ok(!stateAText.includes("Unresolved problems"), "Must NOT show Unresolved problems on Yoga");
    assert.ok(!stateAText.includes("1 Decision"), "Must NOT show 1 Decision metric badge");
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "pg_2_yoga_zero_sessions.png"),
      fullPage: true,
    });

    // === SCREENSHOT 3: Immediately after clicking [I practised] + tapping 20 min ===
    await page.click('button:has-text("I practised")');
    await page.waitForSelector('button:has-text("20 min")');
    await page.click('button:has-text("20 min")');
    await page.waitForSelector('text=Saved — 20 min recorded.');
    await page.waitForTimeout(250);
    const stateBText = await page.locator("main").innerText();
    assert.ok(stateBText.includes("1 session across 1 day · 20 min"), "Adding duration must update the same session without duplicates");
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "pg_3_yoga_after_session.png"),
      fullPage: true,
    });

    // Verify Undo cleanly reverts back to 0 sessions
    await page.click('button:has-text("Undo")');
    await page.waitForSelector('text=Entry undone.');
    await page.waitForTimeout(200);
    const afterUndoText = await page.locator("main").innerText();
    assert.ok(!afterUndoText.includes("1 session across 1 day"), "Undo must revert session cleanly");

    // === SCREENSHOT 4: Established ~4-week Yoga workspace (Monthly garden, Personal Evolution, Milestones) ===
    seedEstablishedMonthHistory(yogaId);
    await page.evaluate(() => window.dispatchEvent(new Event("universe-updated")));
    await page.waitForSelector('text=How your practice has grown');
    await page.waitForSelector('text=Milestones earned');
    const stateDText = await page.locator("main").innerText();
    assert.ok(stateDText.includes("16 days"), "Must show exact 16 practice days");
    assert.ok(stateDText.includes("returned 2 times"), "Must recognize authentic returns after breaks");
    assert.ok(stateDText.includes("10 minutes") && stateDText.includes("25"), "Must show grounded duration growth");
    assert.ok(stateDText.includes("kabhi skip ho to ho"), "Must bring back user's original words");
    assert.ok(stateDText.includes("Finding your rhythm"), "Must show earned rhythm milestone");
    assert.ok(stateDText.includes("One month later"), "Must show earned one-month milestone");
    // Open Day Inspector on a practised day to verify click-to-inspect works
    const practisedCell = page.locator('div[role="grid"] button:has-text("🪷")').first();
    await practisedCell.click();
    await page.waitForSelector('text=Practice session');
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "pg_4_yoga_established_month.png"),
      fullPage: true,
    });

    // === SCREENSHOT 5: Dark Mode ===
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "pg_5_yoga_dark_mode.png"),
      fullPage: true,
    });

    console.log("ALL 5 PRACTICE GARDEN & ICON PICKER CHROMIUM ACCEPTANCE CHECKS PASSED!");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
