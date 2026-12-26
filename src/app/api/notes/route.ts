import { withAccount } from "@/lib/auth-server";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { ingestNote } from "@/lib/ingestion";
import { errorMessage } from "@/lib/errors";
import { validTimezone } from "@/lib/time";
import type { SaveNoteResponse } from "@august/shared";
import { detectedEvents, taskList } from "@/lib/tasks";
import { currentAccount } from "@/lib/account-context";
import { webDraftId } from "@/lib/web-draft";

export const maxDuration = 300;

async function handlePOST(request: Request) {
  try {
    const { content, currentTime, timezone } = await request.json();
    if (typeof content !== "string" || !content.trim()) return NextResponse.json({ error: "Content is required" }, { status: 400 });
    const zone = validTimezone(timezone);
    if (!zone || (currentTime && !Number.isFinite(Date.parse(currentTime)))) return NextResponse.json({ error: "A valid timezone and reference time are required." }, { status: 400 });
    const result = await ingestNote(content.trim(), { key: request.headers.get("Idempotency-Key") || undefined, currentTime: currentTime || new Date().toISOString(), timezone: zone, syncCalendar: true });
    const response = { ...result, tasks: taskList(result.items, zone), events: detectedEvents(result.items) };
    return NextResponse.json(response satisfies SaveNoteResponse);
  } catch (error) {
    console.error("Notes API error:", errorMessage(error));
    return NextResponse.json({ error: errorMessage(error) }, { status: 503 });
  }
}

async function handleGET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const draftId = webDraftId(currentAccount().userId);
  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "A valid note is required." }, { status: 400 });
    if (id.toLowerCase() === draftId) return NextResponse.json({ error: "This note no longer exists." }, { status: 404 });
    const { data, error } = await supabase.from("notes").select("id, content, created_at").eq("id", id).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return data ? NextResponse.json({ note: data }) : NextResponse.json({ error: "This note no longer exists." }, { status: 404 });
  }
  const { data, error } = await supabase.from("notes").select("*").neq("id", draftId).order("created_at", { ascending: false });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ notes: data || [] });
}

async function handleDELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const draftId = webDraftId(currentAccount().userId);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "A valid note id is required." }, { status: 400 });
  }
  if (id.toLowerCase() === draftId) {
    return NextResponse.json({ error: "Active draft cannot be deleted here." }, { status: 400 });
  }
  const { error } = await supabase.from("notes").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id });
}

export const POST = withAccount(handlePOST);
export const GET = withAccount(handleGET);
export const DELETE = withAccount(handleDELETE);
