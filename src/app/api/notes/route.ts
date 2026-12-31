import { randomUUID } from "node:crypto";
import { withAccount } from "@/lib/auth-server";
import { after, NextResponse } from "next/server";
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
  namespace?: string;
}) {
  const { database: db, userId } = currentAccount();
  const ns = params.namespace || (params.skipAi ? "no-ai" : "capture");
  const noteId = params.key ? noteIdForKey(`${userId}:${ns}`, params.key) : randomUUID();

  const existing = await db
    .from("notes")
    .select("id, content, created_at, extracted_items(*)")
    .eq("id", noteId)
    .maybeSingle();

  if (existing.data) {
    return {
      reused: true,
      noteId: existing.data.id as string,
      items: (existing.data.extracted_items || []) as SaveNoteResponse["items"],
    };
  }

  const { error: noteErr } = await db
    .from("notes")
    .insert({ id: noteId, content: params.content, created_at: params.currentTime });
  if (noteErr && noteErr.code !== "23505") throw noteErr;

  if (noteErr?.code === "23505") {
    const raced = await db
      .from("notes")
      .select("id, content, created_at, extracted_items(*)")
      .eq("id", noteId)
      .maybeSingle();
    if (raced.data) {
      return {
        reused: true,
        noteId: raced.data.id as string,
        items: (raced.data.extracted_items || []) as SaveNoteResponse["items"],
      };
    }
  }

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

  if (!params.skipAi) {
    await ensureNoteQueued(db, userId, noteId);
  }

  return {
    reused: false,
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
      capturedAt,
      timezone,
      clientId,
      skipAi = false,
      hideFromHome = false,
      excludeFromDiscovery = false,
      preserveOnAiFailure = false,
      fastAck = false,
    } = body;
    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }
    const zone = validTimezone(timezone);
    const refTimeRaw = typeof capturedAt === "string" && capturedAt ? capturedAt : currentTime;
    if (!zone || (refTimeRaw && !Number.isFinite(Date.parse(refTimeRaw)))) {
      return NextResponse.json(
        { error: "A valid timezone and reference time are required." },
        { status: 400 },
      );
    }
    const trimmed = content.trim();
    const capturedIso = refTimeRaw ? new Date(refTimeRaw).toISOString() : new Date().toISOString();
    const retryKey =
      request.headers.get("Idempotency-Key") ||
      (typeof clientId === "string" && clientId.trim() ? clientId.trim() : undefined);

    // Explicit save without AI interpretation — zero bytes sent to Gemini.
    if (skipAi === true) {
      const saved = await saveRawNoteDirectly({
        content: trimmed,
        key: retryKey,
        currentTime: capturedIso,
        skipAi: true,
        namespace: "no-ai",
      });
      if (!saved.reused) {
        await recordNotePrivacyFlags(saved.noteId, {
          hideFromHome: Boolean(hideFromHome),
          excludeFromDiscovery: Boolean(excludeFromDiscovery),
        });
      }
      const response: SaveNoteResponse & { tasks: unknown[]; events: unknown[]; reused?: boolean } = {
        success: true,
        noteId: saved.noteId,
        reused: saved.reused,
        extractedCount: 0,
        items: saved.items,
        tasks: [],
        events: [],
        organizationStatus: "saved_no_ai",
        organizedUpdates: [],
      };
      return NextResponse.json(response);
    }

    // V2.1 Fast Durable Path: persist the original + enqueue universe_jobs BEFORE returning HTTP 200.
    // Zero inference, embedding, ranking, or full dashboard refresh blocks the user's Send!
    if (fastAck === true) {
      const saved = await saveRawNoteDirectly({
        content: trimmed,
        key: retryKey,
        currentTime: capturedIso,
        skipAi: false,
        namespace: "capture",
      });
      const { database: db, userId } = currentAccount();
      if (!saved.reused) {
        await recordNotePrivacyFlags(saved.noteId, {
          hideFromHome: Boolean(hideFromHome),
          excludeFromDiscovery: Boolean(excludeFromDiscovery),
        });
        // Reliable recovery: universe_jobs is ALREADY committed in DB before HTTP 200.
        // Kick off organization asynchronously via Next.js after(); if runtime stops,
        // /api/universe/worker + client retry_pending pick up the queued job cleanly.
        try {
          after(async () => {
            try {
              await organize(db, userId);
            } catch (orgErr) {
              console.error(
                "Deferred capture organization failed:",
                orgErr instanceof Error ? orgErr.message : "unknown",
              );
            }
          });
        } catch {
          // Non-fatal: durable universe_jobs row guarantees worker/next-open pickup.
        }
      }

      const response: SaveNoteResponse & {
        tasks: unknown[];
        events: unknown[];
        reused: boolean;
        capturedAt: string;
      } = {
        success: true,
        noteId: saved.noteId,
        reused: saved.reused,
        capturedAt: capturedIso,
        extractedCount: saved.items.length,
        items: saved.items,
        tasks: [],
        events: [],
        organizationStatus: "saved_pending_ai",
        organizedUpdates: [],
      };
      return NextResponse.json(response);
    }

    try {
      const result = await ingestNote(trimmed, {
        key: retryKey,
        currentTime: capturedIso,
        timezone: zone,
        syncCalendar: true,
      });
      await recordNotePrivacyFlags(result.noteId, {
        hideFromHome: Boolean(hideFromHome),
        excludeFromDiscovery: Boolean(excludeFromDiscovery),
      });

      let organizationStatus: OrganizationStatus = "saved_pending_ai";
      let organizedUpdates: OrganizedCaptureUpdate[] = [];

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

      const response = {
        ...result,
        tasks: taskList(result.items, zone),
        events: detectedEvents(result.items),
        organizationStatus,
        organizedUpdates,
      };
      return NextResponse.json(response satisfies SaveNoteResponse);
    } catch (aiError) {
      if (!preserveOnAiFailure) throw aiError;
      const saved = await saveRawNoteDirectly({
        content: trimmed,
        key: retryKey,
        currentTime: capturedIso,
        skipAi: false,
        namespace: "pending-ai",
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
  const url = new URL(request.url);
  const statusFor = url.searchParams.get("statusFor");
  const { database: db, userId } = currentAccount();

  // Lightweight background status poll for an already-persisted noteId
  if (statusFor) {
    if (!/^[0-9a-f-]{36}$/i.test(statusFor)) {
      return NextResponse.json({ error: "A valid note id is required." }, { status: 400 });
    }
    try {
      const world = await readUniverse(db, userId);
      const pendingJob = world.jobs.find((j) => j.note === statusFor);
      const organizedUpdates = summarizeNoteUpdates(world, statusFor);
      const hasFacts = world.items.some((item) =>
        item.history.some((entry) => entry.note === statusFor),
      );
      const failed = Boolean(pendingJob && (pendingJob.state === "failed" || (pendingJob.attempts ?? 0) >= 3));
      const organizationStatus: OrganizationStatus =
        !pendingJob && (hasFacts || organizedUpdates.length > 0)
          ? "organized"
          : !pendingJob
            ? "organized"
            : "saved_pending_ai";
      return NextResponse.json({
        noteId: statusFor,
        organizationStatus,
        organizedUpdates,
        failed,
        taskTitles: [],
        eventTitles: [],
      });
    } catch (err) {
      return NextResponse.json({ error: errorMessage(err) }, { status: 503 });
    }
  }

  const id = url.searchParams.get("id");
  const draftId = webDraftId(userId);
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
