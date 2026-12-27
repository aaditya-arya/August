// Run after npm test. Uses real React, route handlers and RLS tables in an isolated PostgreSQL instance.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { build } = require("../.local/qa/node_modules/esbuild");
const { chromium } = require("../.local/qa/node_modules/playwright");
const {
  PGlite,
} = require("../.local/sql-validation/node_modules/@electric-sql/pglite");
const {
  vector,
} = require("../.local/sql-validation/node_modules/@electric-sql/pglite-pgvector");
const postcss = require("postcss"),
  tailwind = require("@tailwindcss/postcss");
const projects = [
  "GestureOS",
  "SignalDesk",
  "August",
  "Job hunting",
  "Swing trading",
  "NEST",
].map((name, i) => ({
  id: "p" + i,
  name,
  kind:
    name === "Job hunting"
      ? "career"
      : name === "Swing trading"
        ? "investing"
        : "project",
  nature: "project",
  lifecycle: "active",
  pinned: true,
  eligibility: {
    eligible: true,
    tier: "ongoing",
    reason: "Synthetic browser fixture",
    overriddenByUser: false,
  },
  relevanceScore: 1,
  lastInvolvedAt: new Date().toISOString(),
  currentState: "Active",
  readableSummary: `${name} has a recent recorded update.`,
  quickActions: [],
  quickActionDefs: [],
  suggestedQuickActions: ["Worked on it"],
  suggestedQuickActionDefs: [
    {
      id: "worked-on-it",
      label: "Worked on it",
      behavior: "interaction",
    },
  ],
  signals: {
    attentionEvents: 0,
    reportedAttentionCount: 0,
    progressEvents: 0,
    outcomeEvents: 0,
    zeroProgressSessions: 0,
  },
}));
const user = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
async function run() {
  const db = await PGlite.create({ extensions: { vector } });
  let browser;
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public to anon,authenticated;
insert into auth.users values ('${user}','a@example.test'),('${second}','b@example.test');`);
    const migrations = fs.readdirSync("supabase/migrations");
    for (const file of [
      "supabase_schema.sql",
      ...["account_ownership.sql", "_universe.sql"].map(
        (s) => "supabase/migrations/" + migrations.find((m) => m.endsWith(s)),
      ),
    ])
      await db.exec(fs.readFileSync(file, "utf8"));
    const signIn = async (id) =>
      db.exec(
        `reset role;set role authenticated;set request.jwt.claim.sub='${id}';`,
      );
    await signIn(user);
    const adapter = {
      from(table) {
        assert.equal(table, "universe_changes");
        const query = {
          select() {
            return query;
          },
          eq() {
            return query;
          },
          order() {
            return query;
          },
          async range(start, end) {
            return {
              data: (
                await db.query(
                  "select value,created::text as timestamp from universe_changes where action='work_event' order by created,id limit $1 offset $2",
                  [end - start + 1, start],
                )
              ).rows.map((r) => ({
                value: r.value,
                created: new Date(r.timestamp).toISOString(),
              })),
            };
          },
          async insert(batch) {
            try {
              await db.query(
                "insert into universe_changes(user_id,id,target,action,value) select user_id,id,target,action,value from jsonb_to_recordset($1::text::jsonb) as t(user_id uuid,id uuid,target text,action text,value text)",
                [JSON.stringify(batch)],
              );
              return { error: null };
            } catch (error) {
              console.error(error.message);
              return { error };
            }
          },
        };
        return query;
      },
    };
    global.workTest = { database: adapter, userId: user, projects };
    const backend = await build({
      entryPoints: ["src/app/api/work/route.ts"],
      bundle: true,
      platform: "node",
      format: "cjs",
      write: false,
      packages: "external",
      plugins: [
        {
          name: "isolated",
          setup(b) {
            b.onResolve({ filter: /^@\/lib\// }, (args) => ({
              path: args.path,
              namespace: "server",
            }));
            b.onLoad({ filter: /.*/, namespace: "server" }, ({ path: p }) => {
              if (/\/work$/.test(p))
                return {
                  contents: fs.readFileSync("src/lib/work.ts", "utf8"),
                  loader: "ts",
                };
              return {
                contents: `export const withAccount=h=>h,currentAccount=()=>global.workTest,buildActivities=()=>global.workTest.projects,readUniverse=async()=>({}),key=(...parts)=>require('node:crypto').createHash('sha256').update(JSON.stringify(parts.map(x=>x.toLowerCase()))).digest('hex').slice(0,32)`,
              };
            });
          },
        },
      ],
    });
    fs.writeFileSync(
      ".local/work-handler.cjs",
      backend.outputFiles[0].text.replace(
        "} catch {\n    return Response.json",
        "} catch (err) {console.error(err.message);\n    return Response.json",
      ),
    );
    const api = require("../.local/work-handler.cjs");
    const css = await postcss([tailwind()]).process(
      fs.readFileSync("src/app/globals.css", "utf8"),
      { from: path.resolve("src/app/globals.css") },
    );
    const result = await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace,WorkOverview} from './src/components/WorkBoard';const activities=${JSON.stringify(projects)};const i=location.pathname.split('/').pop();const act=activities.find(a=>a.id===i);createRoot(document.querySelector('main')).render(act?<><h1>{act.name}</h1><Workspace activity={act}/></>:<WorkOverview activities={activities} journey={i==='journey'}/>);`,
        loader: "tsx",
        resolveDir: process.cwd(),
      },
      bundle: true,
      jsx: "automatic",
      write: false,
      plugins: [
        {
          name: "links",
          setup(b) {
            b.onResolve({ filter: /^next\/link$|use-activity-hub$/ }, (a) => ({
              path: a.path,
              namespace: "qa",
            }));
            b.onLoad({ filter: /.*/, namespace: "qa" }, () => ({
              contents:
                "export default 'a';export function notifyUniverseUpdated(){};export function useActivities(){return {activities:[]}};export function useReopenOverview(){return {data:null}}",
            }));
          },
        },
      ],
    });
    browser = await chromium.launch({ channel: "chrome", headless: true });
    fs.mkdirSync("docs/work", { recursive: true });
    async function login() {
      const page = await browser.newPage({
        viewport: { width: 1240, height: 910 },
      });
      page.setDefaultTimeout(10000);
      page.on("pageerror", (e) => console.error(e.message));
      await page.route("**/*", async (route) => {
        const req = route.request();
        if (req.url().includes("/api/work")) {
          const res = await api[req.method()](
            new Request(req.url(), {
              method: req.method(),
              body: req.postData(),
            }),
          );
          return route.fulfill({ status: res.status, json: await res.json() });
        }
        if (req.url().endsWith("client.js"))
          return route.fulfill({
            contentType: "text/javascript",
            body: result.outputFiles[0].text,
          });
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><html data-theme="dark"><meta charset="utf-8"><style>' +
            css.css +
            'main{max-width:1180px;padding:30px;margin:auto}h1{font-size:38px;margin-bottom:25px;font-family:Georgia}body{font-family:Arial}</style><body><main></main><script src="/client.js"></script></body></html>',
        });
      });
      return page;
    }
    let page = await login();
    const goto = async (p) => {
      await page.goto("https://august.test/" + p);
      await page.waitForLoadState("networkidle");
    };
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => {
      await button(name).first().click();
    };
    const fill = async (name, value) =>
      page.getByLabel(name, { exact: true }).fill(value);
    const save = async (name) => {
      const finished = page.waitForResponse(
        (r) => r.request().method() === "POST",
      );
      await click(name);
      const res = await finished;
      assert.equal(res.status(), 200, await res.text());
      await page.waitForFunction(
        () => !document.querySelector("fieldset")?.disabled,
      );
    };
    const shot = async (name) => {
      await page.screenshot({
        path: "docs/work/" + name + ".png",
        fullPage: true,
      });
    };
    const board = async () =>
      (
        await (
          await api.GET(new Request("https://august.test/api/work"))
        ).json()
      ).items;
    async function create(title, owner) {
      await click("Add work");
      await fill("Work title", title);
      if (owner) {
        await fill("Assigned to", owner);
        await page.locator("form select").first().selectOption("Delegated");
      }
      await save("Create item");
    }
    async function workflow(name) {
      const response = page.waitForResponse(
        (r) => r.request().method() === "POST",
      );
      await page
        .getByRole("combobox", { name: "Tracking workflow" })
        .selectOption(name);
      assert.equal((await response).status(), 200);
      await page.waitForFunction(
        () => !document.querySelector("fieldset").disabled,
      );
    }
    async function report() {
      await click("Paste agent report");
      await fill(
        "Agent report",
        "Implemented Maximize window\nTests passed in CI\nCommit abcdef7\nPlease verify Firefox manually",
      );
      await click("Preview changes");
      assert.equal(await page.getByRole("checkbox").first().isChecked(), true);
      await save("Apply updates");
    }
    await goto("activities/p0");
    await create("Maximize window", "Antigravity");
    await create("Voice recognition", "Codex");
    await create("Application discovery", "");
    await report();
    await goto("");
    await page.getByRole("link", { name: /Maximize window/ }).waitFor();
    await shot("verification");
    await page.getByRole("link", { name: /Maximize window/ }).click();
    await click("Verify implementation");
    await fill("Update or feedback", "Firefox stays at its original size.");
    await save("Test failed");
    await click("Reassign or update");
    await fill("Assigned to", "Cursor");
    await save("Reassign");
    await report();
    await click("Verify implementation");
    await fill("Update or feedback", "Confirmed in Firefox on Debian");
    await save("Test passed");
    await page.reload();
    await page.getByText(/1 of 3 features verified/).waitFor();
    await shot("history");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.setViewportSize({ width: 1240, height: 910 });
    await goto("activities/p1");
    await create("Verify commodity feed", "");
    await click("Update work");
    await fill("Next human action", "Check the first incoming tick");
    await save("Save update");
    await goto("activities/p2");
    await create("Resume editor", "Codex");
    await goto("activities/p4");
    await workflow("Markets");
    await goto("activities/p3");
    await workflow("Career");
    await goto("activities/p5");
    await workflow("Competition");
    await click("Research");
    await fill("Work title", "Specification review");
    await page.locator("form select").first().selectOption("Completed");
    await save("Create item");
    await goto("");
    await page.getByRole("heading", { name: "Your progress today" }).waitFor();
    await shot("home");
    await goto("journey");
    await shot("journey");
    const before = await board();
    assert.equal(before.length, 6);
    const stale = { ...before[0], version: 0, operation: "Update" };
    assert.equal(
      (
        await api.POST(
          new Request("https://august.test/api/work", {
            method: "POST",
            body: JSON.stringify([stale]),
          }),
        )
      ).status,
      400,
    );
    assert.deepEqual(await board(), before);
    const find = (title) => before.find((w) => w.title === title);
    assert.deepEqual(
      find("Maximize window").history.map((e) => e.state),
      [
        "Delegated",
        "Awaiting verification",
        "Failed verification",
        "Delegated",
        "Awaiting verification",
        "Completed",
      ],
    );
    assert.equal(find("Voice recognition").owner, "Codex");
    assert.equal(find("Application discovery").state, "Planned");
    await page.close();
    await signIn(second);
    assert.equal(
      (await db.query("select * from universe_changes")).rows.length,
      0,
    );
    await signIn(user);
    page = await login();
    await goto("activities/p0");
    await page.getByText(/1 of 3 features verified/).waitFor();
    assert.deepEqual(await board(), before);
    console.log(
      "Six activities, delegation, reports, failed and passed tests, isolation, refresh and new session passed.",
    );
  } finally {
    await browser?.close();
    await db.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
