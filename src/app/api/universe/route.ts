import { observations, project } from "@/lib/universe";
import { after, NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { organize, readUniverse, research } from "@/lib/universe-store";
export const maxDuration = 180;

// Never query or write personal journal entries to produce the setup preview.
function sampleUniverse() {
  const examples = [
    [
      "Learning",
      "Operating systems",
      "Paging",
      "Confused",
      "I still get lost when a program asks for a page.",
    ],
    [
      "Travel",
      "Places to visit",
      "Kyoto",
      "Someday",
      "I want to see Kyoto when the cherry trees bloom.",
    ],
    [
      "Making",
      "Studio experiments",
      "Cyanotype",
      "First print",
      "My first print came out green instead of blue.",
    ],
    [
      "Learning",
      "Operating systems",
      "Paging",
      "Understood",
      "The library analogy finally made paging click.",
    ],
    [
      "Projects",
      "School tools",
      "Finch",
      "In progress",
      "I built a quieter version of Finch for the classroom.",
    ],
  ];
  const rows = examples.flatMap(([area, collection, name, status, quote], i) =>
    observations(
      "sample-" + i,
      new Date(Date.UTC(2026, 11, 10 + i, 12)).toISOString(),
      [
        {
          name,
          kind: collection,
          alias: name,
          quote,
          owner: "self",
          intent: status,
          status,
          paths: [[area, collection]],
          options: [],
          publicTitle: "",
          related: [],
          style: "notes",
        },
      ],
    ),
  );
  return { ...project(rows, []), sample: true, jobs: [], lookup: false };
}
const json = NextResponse.json;
const invalid = () =>
  json({ error: "That change is no longer available." }, { status: 400 });
async function handle(request: Request) {
  const { database: db, userId: user } = currentAccount();
  try {
    if (
      request.method === "GET" &&
      new URL(request.url).searchParams.has("badge")
    ) {
      const { data, error } = await db.rpc("universe_pending_count");
      if (error?.code === "PGRST202") return json({ count: 0 });
      if (error) throw error;
      return json({ count: data });
    }
    const world = await readUniverse(db, user);
    if (request.method === "POST") {
      const { action, target = "", value = "" } = await request.json();
      if (
        typeof value !== "string" ||
        value.length > 300 ||
        typeof target !== "string"
      )
        return invalid();
      const pending = world.pending.find((p) => p.id === target);
      if (action === "research") {
        if (
          !world.lookup ||
          !pending ||
          !value ||
          pending.publicTitle !== value
        )
          return invalid();
        return json({ evidence: await research(db, user, value) });
      }
      if (action === "history") {
        // Queue every eligible historical note using the installed idempotent RPC.
        // Bound one request; another click resumes a very large backlog.
        for (let batch = 0; batch < (value === "all" ? 100 : 1); batch++) {
          const {data} = await db.rpc("universe_history_batch").throwOnError();
          if (Number(data) < 10) break;
        }
      }
      else if (action === "retry")
        await db
          .from("universe_jobs")
          .update({
            state: "queued",
            attempts: 0,
            due: new Date().toISOString(),
          })
          .eq("state", "failed")
          .throwOnError();
      else if (action === "undo" && world.undo === target)
        await db
          .from("universe_changes")
          .delete()
          .eq("id", target)
          .throwOnError();
      else {
        const group = world.groups.find((g) => g.id === target);
        const item = world.items.find((i) => i.id === target);
        if (!value.trim() || value.split(/[|/]/).some((s: string) => !s.trim()))
          return invalid();
        if (!(
          (group && ["rename", "relocate", "merge"].includes(action)) ||
          (item &&
            ["identify", "move", "split", "status", "hide"].includes(action)) ||
          (pending && action === "answer") ||
          (action === "lookup" && ["on", "off"].includes(value)) ||
          (action === "link" &&
            world.links.some((l) => l.id === target) &&
            ["confirm", "reject"].includes(value))
        ))
          return invalid();
        if (
          action === "merge" &&
          !world.groups.some(
            (g) => g.id !== target && g.path.join("/") === value,
          )
        )
          return invalid();
        await db
          .from("universe_changes")
          .insert({
            target,
            value: value.trim(),
            action,
            note: pending?.note || null,
          })
          .throwOnError();
      }
    }
    const result =
      request.method === "GET" ? world : await readUniverse(db, user);
    if (result.jobs.length)
      after(async () => {
        await organize(db, user);
      });
    return json(result satisfies import("@august/shared").UniverseData);
  } catch (error) {
    if (
      request.method === "GET" &&
      (error as { code?: string })?.code === "PGRST205"
    )
      return json(sampleUniverse());
    return json(
      { error: "Universe is unavailable. Your journal is safe." },
      { status: 503 },
    );
  }
}
export const GET = withAccount(handle);
export const POST = withAccount(handle);
