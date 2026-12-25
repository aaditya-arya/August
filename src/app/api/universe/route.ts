import { observations, project } from "@/lib/universe";
import {
  buildActivities,
  buildResumeContext,
  getActivityDetail,
  getAttentionItems,
  getChangesSince,
  getCurrentLifeSnapshot,
  getEvolutionOverview,
  getForgottenIntentions,
  getGlobalActivityHistory,
  getPersonalDiscoveries,
  getPersonalMilestones,
  getRecentDevelopments,
  getRelevantMemories,
  getResumeSnapshots,
} from "@/lib/activity-memory";
import {
  planLegacyReinterpretation,
  reinterpretLegacyNotes,
} from "@/lib/memory-repair";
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
function clampInt(raw: string | null, fallback: number, min: number, max: number) {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return Math.max(min, Math.min(max, n));
}

function respondForView(
  url: URL,
  world: ReturnType<typeof project> & { sample?: boolean },
) {
  const view = url.searchParams.get("view");
  if (!view) return null;
  const sampleFlag = world.sample ? { sample: true } : {};

  if (view === "activities") {
    const nature = url.searchParams.get("nature");
    const lifecycle = url.searchParams.get("lifecycle");
    const includeArchived = url.searchParams.get("includeArchived") === "1";
    const eligibleOnly = url.searchParams.get("eligibleOnly") === "1";
    const activities = buildActivities(world)
      .filter((a) => (includeArchived ? true : a.lifecycle !== "archived"))
      .filter((a) => (eligibleOnly ? a.eligibility.eligible : true))
      .filter((a) => (!nature ? true : a.nature === nature))
      .filter((a) => (!lifecycle ? true : a.lifecycle === lifecycle))
      .map(
        ({
          id,
          name,
          kind,
          nature: n,
          userRelation,
          eligibility,
          owner,
          paths,
          lifecycle: lc,
          lifecycleSource,
          inactivityNote,
          pinned,
          quickActions,
          suggestedQuickActions,
          currentState,
          readableSummary,
          relevanceScore,
          firstMentionedAt,
          lastInvolvedAt,
          previousInvolvedAt,
          lastWrittenAt,
          gapDays,
          signals,
          parentId,
          childIds,
          relatedEntities,
          isLegacy,
        }) => ({
          id,
          name,
          kind,
          nature: n,
          userRelation,
          eligibility,
          owner,
          paths,
          lifecycle: lc,
          lifecycleSource,
          inactivityNote,
          pinned,
          quickActions,
          suggestedQuickActions,
          currentState,
          readableSummary,
          relevanceScore,
          firstMentionedAt,
          lastInvolvedAt,
          previousInvolvedAt,
          lastWrittenAt,
          gapDays,
          signals,
          parentId,
          childIds,
          relatedEntities,
          isLegacy,
        }),
      );
    return json({ activities, ...sampleFlag });
  }

  if (view === "activity") {
    const id = url.searchParams.get("id") || "";
    const detail = getActivityDetail(world, id);
    if (!detail)
      return json({ error: "Activity not found." }, { status: 404 });
    return json({ ...detail, ...sampleFlag });
  }

  if (view === "history") {
    const id = url.searchParams.get("id") || "";
    const detail = getActivityDetail(world, id);
    if (!detail)
      return json({ error: "Activity not found." }, { status: 404 });
    return json({
      activityId: detail.activity.id,
      name: detail.activity.name,
      history: detail.activity.history,
      stateChanges: detail.activity.stateChanges,
      ...sampleFlag,
    });
  }

  if (view === "resume") {
    const id = url.searchParams.get("id");
    if (id) {
      const ctx = buildResumeContext(world, id);
      if (!ctx) return json({ error: "Activity not found." }, { status: 404 });
      return json({ ...ctx, ...sampleFlag });
    }
    return json({ items: getResumeSnapshots(world), ...sampleFlag });
  }

  if (view === "overview" || view === "reopen") {
    const days = clampInt(url.searchParams.get("days"), 14, 1, 365);
    const since = url.searchParams.get("since");
    const validSince = since && Number.isFinite(Date.parse(since)) ? since : null;
    return json({
      snapshot: getCurrentLifeSnapshot(world, { recentDays: days }),
      developments: getRecentDevelopments(world, { recentDays: days }),
      forgotten: getForgottenIntentions(world),
      resume: getResumeSnapshots(world),
      evolution: getEvolutionOverview(world),
      changes: validSince ? getChangesSince(world, validSince) : null,
      ...sampleFlag,
    });
  }

  if (view === "developments") {
    const days = clampInt(url.searchParams.get("days"), 14, 1, 365);
    return json({ ...getRecentDevelopments(world, { recentDays: days }), ...sampleFlag });
  }

  if (view === "forgotten") {
    const days = clampInt(url.searchParams.get("days"), 7, 1, 365);
    return json({ items: getForgottenIntentions(world, { forgottenAfterDays: days }), ...sampleFlag });
  }

  if (view === "milestones") {
    return json({ milestones: getPersonalMilestones(world), ...sampleFlag });
  }

  if (view === "memories") {
    const q = (url.searchParams.get("q") || "").slice(0, 300);
    const limit = clampInt(url.searchParams.get("limit"), 10, 1, 30);
    return json({ query: q, matches: getRelevantMemories(world, q, { limit }), ...sampleFlag });
  }

  if (view === "attention") {
    const includeHidden = url.searchParams.get("includeHidden") === "1";
    return json({ items: getAttentionItems(world, { includeHidden }), ...sampleFlag });
  }

  if (view === "discoveries") {
    const includeHidden = url.searchParams.get("includeHidden") === "1";
    return json({ items: getPersonalDiscoveries(world, { includeHidden }), ...sampleFlag });
  }

  if (view === "activity_history") {
    const from = url.searchParams.get("from") || undefined;
    const to = url.searchParams.get("to") || undefined;
    const activityId = url.searchParams.get("activityId") || undefined;
    const role = url.searchParams.get("role") || undefined;
    const q = (url.searchParams.get("q") || "").slice(0, 200) || undefined;
    const limit = clampInt(url.searchParams.get("limit"), 150, 1, 500);
    return json({
      ...getGlobalActivityHistory(world, { from, to, activityId, role, q, limit }),
      ...sampleFlag,
    });
  }

  if (view === "reinterpret_preview") {
    return json({ ...planLegacyReinterpretation(world), ...sampleFlag });
  }

  if (view === "changes") {
    const since = url.searchParams.get("since") || "";
    if (!since || !Number.isFinite(Date.parse(since)))
      return json({ error: "A valid since timestamp is required." }, { status: 400 });
    return json({ ...getChangesSince(world, since), ...sampleFlag });
  }

  return json({ error: "Unknown Universe view." }, { status: 400 });
}

async function handle(request: Request) {
  const { database: db, userId: user } = currentAccount();
  const url = new URL(request.url);
  try {
    if (request.method === "GET" && url.searchParams.has("badge")) {
      const { data, error } = await db.rpc("universe_pending_count");
      if (error?.code === "PGRST202") return json({ count: 0 });
      if (error) throw error;
      return json({ count: data });
    }
    const world = await readUniverse(db, user);
    if (request.method === "GET" && url.searchParams.has("view")) {
      const viewRes = respondForView(url, world);
      if (viewRes) return viewRes;
    }
    if (request.method === "POST") {
      const { action, target = "", value = "" } = await request.json();
      const maxLen = action === "quick_actions" || action === "create_activity" ? 700 : 300;
      if (
        typeof value !== "string" ||
        value.length > maxLen ||
        typeof target !== "string"
      )
        return invalid();
      const pending = world.pending.find((p) => p.id === target);
      if (action === "create_activity") {
        let parsed: { name?: string; description?: string; nature?: string; kind?: string; area?: string };
        try {
          parsed = JSON.parse(value);
        } catch {
          return invalid();
        }
        const name = typeof parsed.name === "string" ? parsed.name.trim().slice(0, 80) : "";
        if (!name) return invalid();
        const description = typeof parsed.description === "string" ? parsed.description.trim().slice(0, 240) : "";
        const nature = ["project", "ongoing_activity", "long_term_ambition", "temporary_responsibility", "research", "interest"].includes(parsed.nature || "")
          ? parsed.nature!
          : "ongoing_activity";
        const kind = typeof parsed.kind === "string" && parsed.kind.trim() ? parsed.kind.trim().slice(0, 40) : nature;
        const area = typeof parsed.area === "string" && parsed.area.trim() ? parsed.area.trim().slice(0, 40) : "Projects";
        const nowIso = new Date().toISOString();
        const quote = description ? `${name} — ${description}` : `Started tracking ${name}.`;
        const { data: note, error: noteErr } = await db
          .from("notes")
          .insert({ content: quote, created_at: nowIso })
          .select("id")
          .single();
        if (noteErr) throw noteErr;
        const obs = observations(note.id, nowIso, [
          {
            name,
            kind,
            alias: name,
            quote,
            owner: "self",
            intent: "started tracking",
            status: "Active",
            paths: [[area, name]],
            options: [],
            publicTitle: "",
            related: [],
            style: "notes",
            nature: nature as import("@/lib/universe").ActivityNature,
            userRelation: "pursuing",
            isStandaloneActivity: true,
            summary: quote,
            role: "mention",
            attention: true,
            progress: false,
            outcome: false,
          },
        ])[0];
        await db
          .from("universe_jobs")
          .insert({ user_id: user, note: note.id, state: "done", due: nowIso })
          .throwOnError();
        await db
          .from("universe_facts")
          .insert({
            user_id: user,
            note: note.id,
            id: obs.id,
            subject: obs.subject,
            at: nowIso,
            fact: obs,
          })
          .throwOnError();
        await db
          .from("universe_changes")
          .insert({ target: obs.subject, value: "promote", action: "promote", note: note.id })
          .throwOnError();
        return json({ createdId: obs.subject, ...(await readUniverse(db, user)) });
      }
      if (action === "reinterpret") {
        const applyMatch = /^apply(?::(\d+))?$/.exec(value.trim());
        const dryRun = !applyMatch;
        const limit = applyMatch?.[1] ? Math.min(5, Math.max(1, Number(applyMatch[1]))) : 3;
        return json(await reinterpretLegacyNotes(db, user, { dryRun, limit }));
      }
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
      else if (
        (action === "dismiss_suggestion" || action === "restore_suggestion") &&
        target.startsWith("forget:")
      ) {
        await db
          .from("universe_changes")
          .insert({
            target,
            value: value.trim() || action,
            action,
            note: null,
          })
          .throwOnError();
      }
      else if (action === "attention_state" && target.startsWith("attn:")) {
        const v = value.trim();
        const valid =
          v === "open" ||
          v === "dismissed" ||
          v === "resolved" ||
          (v.startsWith("deferred:") && Number.isFinite(Date.parse(v.slice("deferred:".length))));
        if (!valid) return invalid();
        await db
          .from("universe_changes")
          .insert({ target, value: v, action, note: null })
          .throwOnError();
      }
      else if (action === "discovery_feedback" && target.startsWith("disc:")) {
        const v = value.trim();
        const valid =
          v === "save" ||
          v === "not_relevant" ||
          v === "more_like_this" ||
          v === "clear" ||
          (v.startsWith("remind:") && Number.isFinite(Date.parse(v.slice("remind:".length))));
        if (!valid) return invalid();
        await db
          .from("universe_changes")
          .insert({ target, value: v, action, note: null })
          .throwOnError();
      }
      else if (action === "quick_actions") {
        const item = world.items.find((i) => i.id === target);
        if (!item) return invalid();
        let parsed: unknown;
        try {
          parsed = JSON.parse(value);
        } catch {
          return invalid();
        }
        if (!Array.isArray(parsed) || parsed.length > 12) return invalid();
        const clean = [
          ...new Set(
            parsed
              .map((s) => (typeof s === "string" ? s.trim() : ""))
              .filter((s) => s.length > 0 && s.length <= 48),
          ),
        ];
        await db
          .from("universe_changes")
          .insert({
            target,
            value: JSON.stringify(clean),
            action,
            note: null,
          })
          .throwOnError();
      }
      else {
        const group = world.groups.find((g) => g.id === target);
        const item = world.items.find((i) => i.id === target);
        const isLifecycle = [
          "pause",
          "resume",
          "archive",
          "conclude",
          "pin",
          "unpin",
          "promote",
          "demote",
        ].includes(action);
        if (
          !isLifecycle &&
          (!value.trim() || value.split(/[|/]/).some((s: string) => !s.trim()))
        )
          return invalid();
        if (!(
          (group && ["rename", "relocate", "merge"].includes(action)) ||
          (item &&
            [
              "identify",
              "move",
              "split",
              "status",
              "hide",
              "parent",
              "pause",
              "resume",
              "archive",
              "conclude",
              "pin",
              "unpin",
              "promote",
              "demote",
              "description",
              "external_url",
              "reorder",
            ].includes(action)) ||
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
            value: value.trim() || action,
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
    ) {
      const sample = sampleUniverse();
      if (url.searchParams.has("view")) {
        const viewRes = respondForView(url, sample);
        if (viewRes) return viewRes;
      }
      return json(sample);
    }
    return json(
      { error: "Universe is unavailable. Your journal is safe." },
      { status: 503 },
    );
  }
}
export const GET = withAccount(handle);
export const POST = withAccount(handle);
