import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { readUniverse } from "@/lib/universe-store";
import { buildActivities } from "@/lib/activity-memory";
import { key } from "@/lib/universe";
import { projectWork, transition, type EventData } from "@/lib/work";

// The existing owner-scoped (user_id,id) primary key also guards concurrent edits.
// A batch goes through one Postgres insert, so a conflict rolls back the whole report.
function eventId(id: string, version: number) {
  const hex = key("august-work", id, String(version));
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
async function handle(request: Request) {
  const { database, userId } = currentAccount();
  try {
    const rows = [];
    for (let start = 0; ;) {
      const { data, error } = await database
        .from("universe_changes")
        .select("value,created")
        .eq("user_id", userId)
        .eq("action", "work_event")
        .order("created")
        .order("id")
        .range(start, start + 499);
      if (error) throw error;
      rows.push(...data);
      start += data.length;
      if (!data.length) break;
    }
    const board = projectWork(rows);
    if (request.method === "GET") return Response.json(board);
    const changes: EventData[] = await request.json().catch(() => null);
    if (
      !Array.isArray(changes) ||
      !changes.length ||
      changes.length > 50 ||
      changes.some((c) => !c || c.project !== changes[0].project)
    )
      return Response.json(
        { error: "Choose one project and up to 50 items." },
        { status: 400 },
      );
    const world = await readUniverse(database, userId);
    if (!buildActivities(world).some((a) => a.id === changes[0].project))
      return Response.json({ error: "Activity unavailable." }, { status: 404 });
    if (new Set(changes.map((c) => c.id)).size !== changes.length)
      return Response.json(
        { error: "Select each work item once." },
        { status: 400 },
      );
    let events;
    try {
      events = changes.map((c) => transition(board, c));
    } catch (err) {
      return Response.json({ error: (err as Error).message }, { status: 400 });
    }
    const { error } = await database
      .from("universe_changes")
      .insert(
        events.map((e) => ({
          action: "work_event",
          target: e.project,
          value: JSON.stringify(e),
          id: eventId(e.id, e.version),
          user_id: userId,
        })),
      );
    if (error?.code === "23505")
      return Response.json(
        { error: "Work changed elsewhere. Refresh to see its latest state." },
        { status: 409 },
      );
    if (error) throw error;
    return Response.json({ saved: events.length });
  } catch {
    return Response.json(
      { error: "Could not access work history. Try again." },
      { status: 503 },
    );
  }
}
export const GET = withAccount(handle);
export const POST = withAccount(handle);
