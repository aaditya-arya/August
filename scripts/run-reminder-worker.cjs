#!/usr/bin/env node
"use strict";

/**
 * Local due-reminder worker runner.
 * Usage:
 *   npm run reminders:run
 *   node scripts/run-reminder-worker.cjs --url=http://localhost:3000 --now=2026-12-30T13:30:00Z
 *
 * Calls the narrowly scoped authenticated `/api/reminders/worker` endpoint using
 * REMINDER_WORKER_SECRET or CRON_SECRET from the environment / .env.local / .env.
 */

const fs = require("node:fs");
const path = require("node:path");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.resolve(".env.local"));
loadEnvFile(path.resolve(".env"));

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const clean = arg.replace(/^--/, "");
    const eq = clean.indexOf("=");
    return eq > 0 ? [clean.slice(0, eq), clean.slice(eq + 1)] : [clean, "1"];
  }),
);

const baseUrl = (args.url || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
const secret = process.env.REMINDER_WORKER_SECRET || process.env.CRON_SECRET || "";
const nowQuery = args.now ? `?now=${encodeURIComponent(args.now)}` : "";

if (!secret) {
  console.error("Set REMINDER_WORKER_SECRET or CRON_SECRET before running the reminder worker.");
  process.exit(1);
}

(async () => {
  const endpoint = `${baseUrl}/api/reminders/worker${nowQuery}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      Accept: "application/json",
    },
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Reminder worker failed (HTTP ${res.status}): ${text}`);
    process.exit(1);
  }
  console.log(text);
})().catch((err) => {
  console.error("Reminder worker request failed:", err.message);
  process.exit(1);
});
