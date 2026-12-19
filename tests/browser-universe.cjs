// Uses isolated synthetic data. No web server, production session or Gemini key.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { build } = require("../.local/qa/node_modules/esbuild");
const { chromium } = require("../.local/qa/node_modules/playwright");
const { project, observations } = require("../.test-build/universe");
const postcss = require("postcss"),
  tailwind = require("@tailwindcss/postcss");
(async () => {
  const cases = [
    [
      "Paging",
      "Learning/Operating systems",
      "Confused",
      "Still struggling to see how paging works.",
    ],
    [
      "Paging",
      "Learning/Operating systems",
      "Understood",
      "The library analogy finally made paging click.",
    ],
    [
      "Scheduling",
      "Learning/Operating systems",
      "Exploring",
      "I watched a short talk about process scheduling.",
    ],
    [
      "Kyoto",
      "Travel/Places to visit",
      "Someday",
      "I want to see Kyoto when the cherry trees bloom.",
    ],
    [
      "Cyanotype",
      "Making/Studio experiments",
      "First print",
      "My first print came out green instead of blue.",
    ],
    [
      "Finch",
      "Projects/School tools",
      "In progress",
      "I built a quieter version of Finch for the classroom.",
    ],
    ["Mercury", "Reading/Discoveries", "", "Mercury is fascinating."],
  ];
  const rows = cases.flatMap(([name, path, status, quote], i) =>
    observations(
      String(i),
      new Date(Date.now() - (6 - i) * 86400000).toISOString(),
      [
        {
          name,
          kind: "subject",
          alias: name,
          quote,
          intent: status,
          owner: "self",
          paths: [path.split("/")],
          status,
          options: i === 6 ? ["Planet", "Element"] : [],
          related: [],
          style: "list",
          publicTitle: "",
        },
      ],
    ),
  );
  const edits = [];
  const css = await postcss([tailwind()]).process(
    fs.readFileSync("src/app/globals.css", "utf8"),
    { from: path.resolve("src/app/globals.css") },
  );
  const result = await build({
    stdin: {
      contents: `import React from 'react'; import {createRoot} from 'react-dom/client';import Universe from './src/app/universe/page';import {WeekStories} from './src/components/WeekStories';createRoot(document.querySelector('main')).render(location.hash==='#stories'?<WeekStories entries={${JSON.stringify(rows.map((r) => ({ id: r.id, created_at: r.at, content: r.quote, memory: { title: r.name } })))}} insights={[]}/>:<Universe/>);`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    jsx: "automatic",
  });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1050, height: 940 },
    });
    await page.route("**/*", (route) => {
      if (route.request().url().includes("/api/universe")) {
        const change = route.request().postDataJSON();
        if (change) edits.push(change);
        return route.fulfill({
          json: { ...project(rows, edits), jobs: [], lookup: false },
        });
      }
      return route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html data-theme="dark"><meta charset="utf-8"><style>' +
          css.css +
          "</style><body><main></main></body></html>",
      });
    });
    await page.goto("https://august.test/");
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.getByText("Operating systems", { exact: true }).waitFor();
    fs.mkdirSync("docs/universe", { recursive: true });
    await page.screenshot({
      path: "docs/universe/collections.png",
      fullPage: true,
    });
    await page.getByText("waiting for your perspective").click();
    await page.getByText("Planet", { exact: true }).click();
    await page.getByText("Discoveries", { exact: true }).waitFor();
    await page.getByPlaceholder("Search your universe").fill("paging");
    assert.equal(
      await page.getByText("Places to visit", { exact: true }).count(),
      0,
    );
    await page.getByText("Paging", { exact: true }).click();
    await page.getByText("Still struggling", { exact: false }).waitFor();
    await page.goto("https://august.test/stories#stories");
    await page.setViewportSize({ width: 410, height: 640 });
    await page.addStyleTag({ content: "main {padding:24px 14px}" });
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.getByText("Your week, in moments").waitFor();
    await page.screenshot({ path: "docs/universe/week.png" });
    await page.getByRole("button", { name: "Next day" }).first().click();
    await page.waitForFunction(
      () => document.querySelector("article").parentElement.scrollLeft > 100,
    );
    console.log("Synthetic browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
