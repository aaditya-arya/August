import { createClient } from "@supabase/supabase-js";
import { authConfiguration } from "@/lib/auth-server";
import { runDueReminderDispatch } from "@/lib/reminder-store";

export const maxDuration = 60;

async function handle(request: Request) {
  const secret = process.env.REMINDER_WORKER_SECRET || process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !secret ||
    !serviceKey ||
    request.headers.get("authorization") !== `Bearer ${secret}`
  ) {
    return new Response(null, { status: 403 });
  }

  const url = new URL(request.url);
  const nowParam = url.searchParams.get("now");
  const now = nowParam && Number.isFinite(Date.parse(nowParam)) ? new Date(nowParam) : new Date();

  const db = createClient(authConfiguration().url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const summary = await runDueReminderDispatch(db, { now });
    return Response.json({ ok: true, at: now.toISOString(), ...summary });
  } catch (err) {
    console.error("Reminder worker error:", err instanceof Error ? err.message : "unknown");
    return Response.json({ ok: false, error: "Reminder dispatch failed." }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
