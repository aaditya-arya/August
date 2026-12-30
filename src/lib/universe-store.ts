import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import {
  findCanonicalSubject,
  observations,
  project,
  reason,
  version,
  type Observation,
  type Change,
} from "./universe";

export async function readUniverse(
  db: SupabaseClient,
  user: string,
  source?: { note: string; near: string[] },
) {
  const rows: Observation[] = [],
    edits: Change[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = source
      ? await db.rpc("universe_context", {
          account: user,
          source_id: source.note,
          neighbors: source.near,
        })
      : await db
          .from("universe_facts")
          .select("fact,note,at")
          .eq("user_id", user)
          .order("at")
          .order("id")
          .range(start, start + 499);
    if (error) throw error;
    rows.push(
      ...data.map((r: { fact: Observation; note: string; at: string }) => ({
        ...r.fact,
        note: r.note,
        at: r.at,
      })),
    );
    if (source || data.length < 500) break;
  }
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from("universe_changes")
      .select("id,action,target,value")
      .neq("action","work_event")
      .eq("user_id", user)
      .order("created")
      .order("id")
      .range(start, start + 499);
    if (error) throw error;
    edits.push(...data);
    if (data.length < 500) break;
  }
  const world = project(rows, edits);
  const { data: jobs, error } = await db
    .from("universe_jobs")
    .select("state,note,queued,due,attempts")
    .eq("user_id", user)
    .neq("state", "done")
    .limit(100);
  if (error) throw error;
  return {
    ...world,
    jobs: (jobs || []) as Array<{
      state: string;
      note: string;
      queued?: string | null;
      due?: string | null;
      attempts?: number | null;
    }>,
    undo: edits.at(-1)?.id,
    lookup: edits.filter((e) => e.action === "lookup").at(-1)?.value === "on",
  };
}
export type World = Awaited<ReturnType<typeof readUniverse>>;
export function contextFor(world: World, entry: string, near: Set<string>) {
  const tokens = new Set(entry.toLowerCase().match(/[\p{L}\d]+/gu));
  return world.items
    .map((item) => {
      const last = item.history.at(-1)!;
      const aliases = [
        ...new Set(
          item.history.flatMap((h) => [h.alias, h.name]).filter(Boolean),
        ),
      ];
      const paths = world.groups
        .filter((g) => g.items.includes(item.id))
        .map((g) => g.path);
      const words =
        [item.name, ...aliases, ...paths.flat(), last.quote]
          .join(" ")
          .toLowerCase()
          .match(/[\p{L}\d]+/gu) || [];
      const score =
        Number(item.history.some((h) => near.has(h.note))) * 8 +
        words.filter((w) => tokens.has(w) && w.length > 2).length +
        Number(
          aliases.some(
            (a) =>
              a.length > 1 && entry.toLowerCase().includes(a.toLowerCase()),
          ),
        ) *
          20;
      return {
        score,
        at: last.at,
        name: item.name,
        kind: item.kind,
        owner: last.owner,
        aliases: aliases.slice(-6),
        status: item.status,
        paths,
        excerpt: last.quote.slice(0, 160),
      };
    })
    .sort((a, b) => b.score - a.score || b.at.localeCompare(a.at))
    .slice(0, 12);
}
export async function ensureNoteQueued(
  db: SupabaseClient,
  user: string,
  noteId: string,
) {
  try {
    await db
      .from("universe_jobs")
      .upsert(
        {
          user_id: user,
          note: noteId,
          state: "queued",
          due: new Date().toISOString(),
        },
        { onConflict: "user_id,note", ignoreDuplicates: true },
      );
  } catch (err) {
    console.error("Failed to ensure universe_jobs row", err instanceof Error ? err.message : "unknown");
  }
}

export async function organize(db: SupabaseClient, user: string) {
  const { data, error } = await db.rpc("universe_claim", { account: user });
  if (error) {
    console.error("Universe claim failed", JSON.stringify({ code: error.code, message: error.message }));
    throw error;
  }
  const job = data?.[0];
  if (!job) return false;
  let stage = "load_source";
  const startedAt = Date.now();
  const sourceRef = createHash("sha256").update(job.note).digest("hex").slice(0, 12);
  try {
    const { data: source, error: failure } = await db
      .from("notes")
      .select("content,created_at,extracted_items(id,category,content)")
      .eq("user_id", user)
      .eq("id", job.note)
      .single();
    if (failure) throw failure;
    const ids = source.extracted_items.map((i) => i.id);
    const { data: edges } = await db
      .from("graph_edges")
      .select("source_node_id,target_node_id")
      .eq("user_id", user)
      .or(
        "source_node_id.in.(" +
          ids.join(",") +
          "),target_node_id.in.(" +
          ids.join(",") +
          ")",
      )
      .limit(40);
    const neighbors = (edges || []).flatMap((e) => [
      e.source_node_id,
      e.target_node_id,
    ]);
    const near = new Set<string>();
    if (neighbors.length) {
      const { data } = await db
        .from("extracted_items")
        .select("note_id")
        .eq("user_id", user)
        .in("id", neighbors);
      data?.forEach((r) => near.add(r.note_id));
    }
    if (job.version !== version || !ids.length)
      throw Error("Ineligible journal job");
    const world = await readUniverse(db, user, {
      note: job.note,
      near: [...near],
    });
    const context = contextFor(world, source.content, near);
    stage = "reason";
    const { facts, model, ms, tokens } = await reason(
      source.content,
      {
        matches: context,
        unresolved: world.pending
          .slice(-4)
          .map((p) => ({
            name: p.name,
            kind: p.kind,
            quote: p.quote.slice(0, 160),
            unconfirmed: true,
          })),
        ledger: source.extracted_items
          .slice(0, 20)
          .map((i) => [i.category, i.content.slice(0, 160)]),
      },
      [],
      { writtenAt: source.created_at },
    );
    const rows = observations(job.note, source.created_at, facts);
    for (const row of rows) {
      const canonical = findCanonicalSubject(world.items, row);
      if (canonical) {
        row.subject = canonical;
        const existing = world.items.find((i) => i.id === canonical);
        if (existing && existing.name.toLowerCase() !== row.name.toLowerCase()) {
          if (!row.alias) row.alias = row.name;
          row.name = existing.name;
        }
        continue;
      }
      const match = context.filter(
        (c) =>
          c.owner === row.owner &&
          c.kind.toLowerCase() === row.kind.toLowerCase() &&
          [c.name, ...c.aliases].some(
            (a) => a.toLowerCase() === row.name.toLowerCase(),
          ),
      );
      if (match.length === 1 && !row.options.length) {
        const item = world.items.find(
          (i) =>
            i.name === match[0].name &&
            i.kind === match[0].kind &&
            i.history[0].owner === row.owner,
        );
        if (item) row.subject = item.id;
      }
    }
    stage = "persist";
    const { error } = await db.rpc("universe_finish", {
      account: user,
      source_id: job.note,
      token: job.lease,
      results: rows,
    });
    if (error) throw error;
    console.info("Universe job organized", JSON.stringify({
      sourceRef,
      processingVersion: version,
      reasoningVersion: 3,
      model: model || "unknown",
      stage,
      validation: "grounded",
      factCount: rows.length,
      modelMs: ms,
      totalMs: Date.now() - startedAt,
      ...(tokens === undefined ? {} : { tokens }),
    }));
    return true;
  } catch (e) {
    const failure = e as { code?: string; status?: number };
    const quota = failure.status === 429;
    const reasonCode = failure.code || (failure.status ? `HTTP_${failure.status}` : "UNIVERSE_PROCESSING_FAILED");
    const { error: retryError } = await db
      .from("universe_jobs")
      .update({
        lease: null,
        state: job.attempts >= 4 ? "failed" : "queued",
        due: new Date(
          Date.now() + (quota ? 3600 : 30 * 2 ** job.attempts) * 1000,
        ).toISOString(),
      })
      .eq("user_id", user)
      .eq("lease", job.lease);
    console.error("Universe job processing failed", JSON.stringify({
      sourceRef,
      processingVersion: version,
      reasoningVersion: 3,
      stage,
      reasonCode,
      attempt: job.attempts,
      retryState: job.attempts >= 4 ? "failed" : "queued",
      totalMs: Date.now() - startedAt,
    }));
    if (retryError) {
      const retryFailure = retryError as { code?: string };
      console.error("Universe retry scheduling failed", JSON.stringify({
        sourceRef,
        stage: "retry_schedule",
        reasonCode: retryFailure.code || "RETRY_WRITE_FAILED",
      }));
    }
    return false;
  }
}

// Only an explicitly approved public title crosses the search boundary.
export async function research(
  db: SupabaseClient,
  user: string,
  title: string,
) {
  if (!/^[\p{L}\p{N} '&:.-]{2,70}$/u.test(title) || title.split(" ").length > 8)
    throw Error("Invalid title");
  const { data } = await db
    .from("universe_research")
    .select("evidence")
    .eq("user_id", user)
    .eq("title", title)
    .gt("created", new Date(Date.now() - 30 * 86400000).toISOString())
    .maybeSingle();
  if (data) return data.evidence;
  const response = await fetch(
    "https://en.wikipedia.org/w/rest.php/v1/search/title?limit=5&q=" +
      encodeURIComponent(title),
    {
      headers: {
        "User-Agent": "AugustJournal/1.0 (https://august-topaz.vercel.app)",
      },
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!response.ok) throw Error("Lookup unavailable");
  const evidence = (await response.json()).pages.map(
    (p: { title: string; description?: string }) => [
      p.title,
      p.description || "",
    ],
  );
  await db.from("universe_research").upsert({
    user_id: user,
    title,
    evidence,
    created: new Date().toISOString(),
  });
  return evidence;
}
