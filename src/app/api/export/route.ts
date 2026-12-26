import { NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { webDraftId } from "@/lib/web-draft";
import { readUniverse } from "@/lib/universe-store";
import { buildActivities } from "@/lib/activity-memory";

/**
 * Authenticated, RLS-scoped full personal data export (Part 12 — Privacy & Control).
 * Returns notes, extracted items, derived activities, and user corrections as JSON.
 */
async function handleGET() {
  const { database: db, userId } = currentAccount();
  const draftId = webDraftId(userId);
  try {
    const [notesRes, itemsRes, changesRes] = await Promise.all([
      db
        .from("notes")
        .select("id, content, created_at")
        .neq("id", draftId)
        .order("created_at", { ascending: false }),
      db
        .from("extracted_items")
        .select("id, note_id, category, content, tags, event_timestamp, created_at, calendar_status")
        .order("created_at", { ascending: false }),
      db
        .from("universe_changes")
        .select("id, action, target, value, note, created")
        .eq("user_id", userId)
        .order("created", { ascending: false }),
    ]);

    if (notesRes.error) throw notesRes.error;
    if (itemsRes.error) throw itemsRes.error;

    let activities: ReturnType<typeof buildActivities> = [];
    try {
      const world = await readUniverse(db, userId);
      activities = buildActivities(world);
    } catch {
      // Universe tables may not be installed in minimal environments; still export notes & items.
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      formatVersion: 1,
      counts: {
        notes: (notesRes.data || []).length,
        extractedItems: (itemsRes.data || []).length,
        activities: activities.length,
      },
      notes: notesRes.data || [],
      extractedItems: itemsRes.data || [],
      activities,
      userChanges: changesRes.error ? [] : changesRes.data || [],
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="august-export-${dateStamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not export your data right now.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const GET = withAccount(handleGET);
