import { randomUUID } from "node:crypto";
import { withAccount } from "@/lib/auth-server";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { ingestNote } from "@/lib/ingestion";
import { noteIdForKey } from "@/lib/ingestion-core";
import { errorMessage } from "@/lib/errors";
import { validTimezone } from "@/lib/time";
import type { OrganizationStatus, OrganizedCaptureUpdate, SaveNoteResponse } from "@august/shared";
import { detectedEvents, taskList } from "@/lib/tasks";
import { currentAccount } from "@/lib/account-context";
import { webDraftId } from "@/lib/web-draft";
import { ensureNoteQueued, organize, readUniverse } from "@/lib/universe-store";
import { summarizeNoteUpdates } from "@/lib/activity-memory";

export const maxDuration = 300;

async function recordNotePrivacyFlags(
  noteId: string,
  flags: { hideFromHome?: boolean; excludeFromDiscovery?: boolean },
) {
  const { database: db } = currentAccount();
  const inserts: Array<{ action: string; target: string; value: string; note: string }> = [];
  if (flags.hideFromHome) {
    inserts.push({ action: "hide_from_home", target: noteId, value: "on", note: noteId });
  }
  if (flags.excludeFromDiscovery) {
    inserts.push({ action: "exclude_discovery", target: noteId, value: "on", note: noteId });
  }
  if (!inserts.length) return;
  try {
    await db.from("universe_changes").insert(inserts);
  } catch {
    // Non-fatal if Universe tables aren't installed yet.
  }
}

async function saveRawNoteDirectly(params: {
  content: string;
  key?: string;
  currentTime: string;
  skipAi: boolean;
}) {
  const { database: db, userId } = currentAccount();
  const noteId = params.key
    ? noteIdForKey(`${userId}:${params.skipAi ? "no-ai" : "pending-ai"}`, params.key)
    : randomUUID();
  const existing = await db
    .from("notes")
    .select("id, content, extracted_items(*)")
    .eq("id", noteId)
    .maybeSingle();

  if (existing.data) {
    return {
      noteId: existing.data.id as string,
      items: (existing.data.extracted_items || []) as SaveNoteResponse["items"],
    };
  }

  const { error: noteErr } = await db
    .from("notes")
    .insert({ id: noteId, content: params.content, created_at: params.currentTime });
  if (noteErr && noteErr.code !== "23505") throw noteErr;

  if (params.skipAi) {
    // Mark Universe job done BEFORE inserting extracted_items so the DB trigger
    // (on conflict do nothing) NEVER queues this private note for external AI.
    try {
      await db.from("universe_jobs").insert({
        user_id: userId,
        note: noteId,
        state: "done",
        due: params.currentTime,
      });
    } catch {
      // Universe tables optional in minimal setups.
    }
  }

  const { data: insertedItems, error: itemErr } = await db
    .from("extracted_items")
    .insert([
      {
        id: randomUUID(),
        note_id: noteId,
        category: "Journal",
        content: params.content,
        tags: params.skipAi ? ["private", "no-ai"] : ["pending-organization"],
        event_timestamp: params.currentTime,
        calendar_action: { is_actionable: false, kind: "none" },
        calendar_status: "none",
      },
    ])
    .select();
  if (itemErr) throw itemErr;

  return {
    noteId,
    items: (insertedItems || []) as SaveNoteResponse["items"],
  };
}

async function handlePOST(request: Request) {
  try {
    const body = await request.json();
    const {
      content,
      currentTime,
      timezone,
      skipAi = false,
      hideFromHome = false,
      excludeFromDiscovery = false,
      preserveOnAiFailure = false,
    } = body;
    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }
    const zone = validTimezone(timezone);
    if (!zone || (currentTime && !Number.isFinite(Date.parse(currentTime)))) {
      return NextResponse.json(
        { error: "A valid timezone and reference time are required." },
        { status: 400 },
      );
    }
    const trimmed = content.trim();
    const nowIso = currentTime || new Date().toISOString();
    const retryKey = request.headers.get("Idempotency-Key") || undefined;

    // Part 12: Explicit save without AI interpretation — zero bytes sent to Gemini.
    if (skipAi === true) {
      const saved = await saveRawNoteDirectly({
        content: trimmed,
        key: retryKey,
        currentTime: nowIso,
        skipAi: true,
      });
      await recordNotePrivacyFlags(saved.noteId, {
        hideFromHome: Boolean(hideFromHome),
        excludeFromDiscovery: Boolean(excludeFromDiscovery),
      });
      const response: SaveNoteResponse & { tasks: unknown[]; events: unknown[] } = {
        success: true,
        noteId: saved.noteId,
        extractedCount: 0,
        items: saved.items,
        tasks: [],
        events: [],
        organizationStatus: "saved_no_ai",
        organizedUpdates: [],
      };
      return NextResponse.json(response);
    }

    try {
      const result = await ingestNote(trimmed, {
        key: retryKey,
        currentTime: nowIso,
        timezone: zone,
        syncCalendar: true,
      });
      await recordNotePrivacyFlags(result.noteId, {
        hideFromHome: Boolean(hideFromHome),
        excludeFromDiscovery: Boolean(excludeFromDiscovery),
      });

      let organizationStatus: OrganizationStatus = "saved_pending_ai";
      let organizedUpdates: OrganizedCaptureUpdate[] = [];

      // Organize inline (bounded to 12s) so both Quick Capture and direct note saves
      // populate Home/Sidebar workspaces immediately instead of silently staying pending.
      if (!skipAi) {
        const { database: db, userId } = currentAccount();
        try {
          await ensureNoteQueued(db, userId, result.noteId);
          const organizedInline = await Promise.race<boolean>([
            organize(db, userId),
            new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 12_000)),
          ]);
          const world = await readUniverse(db, userId);
          organizedUpdates = summarizeNoteUpdates(world, result.noteId);
          const stillQueued = world.jobs.some((j) => j.note === result.noteId);
          const hasFacts = world.items.some((item) => item.history.some((entry) => entry.note === result.noteId));
          organizationStatus = organizedInline || (!stillQueued && hasFacts) ? "organized" : "saved_pending_ai";
        } catch (orgErr) {
          console.error("Note inline organization error:", orgErr instanceof Error ? orgErr.message : "unknown");
          organizationStatus = "saved_pending_ai";
        }
      }

      const response = {
        ...result,
        tasks: taskList(result.items, zone),
        events: detectedEvents(result.items),
        organizationStatus,
        organizedUpdates,
      };
      return NextResponse.json(response satisfies SaveNoteResponse);
    } catch (aiError) {
      // Part 13: When AI processing fails on quick capture, save input reliably
      // and leave it queued so organization can resume later.
      if (!preserveOnAiFailure) throw aiError;
      const saved = await saveRawNoteDirectly({
        content: trimmed,
        key: retryKey,
        currentTime: nowIso,
        skipAi: false,
      });
      await recordNotePrivacyFlags(saved.noteId, {
        hideFromHome: Boolean(hideFromHome),
        excludeFromDiscovery: Boolean(excludeFromDiscovery),
      });
      const response: SaveNoteResponse & { tasks: unknown[]; events: unknown[] } = {
        success: true,
        noteId: saved.noteId,
        extractedCount: 0,
        items: saved.items,
        tasks: [],
        events: [],
        organizationStatus: "saved_pending_ai",
        organizedUpdates: [],
        aiError: errorMessage(aiError),
      };
      return NextResponse.json(response);
    }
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
