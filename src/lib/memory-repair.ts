import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildActivities,
  type ActivityEligibility,
  type ActivityOptions,
  type ProjectedWorld,
} from "./activity-memory";
import {
  findCanonicalSubject,
  observations,
  reasoningVersion,
  reason,
  type Observation,
} from "./universe";
import { contextFor, readUniverse } from "./universe-store";

import {
  resolveActivityAuthority,
  type CapabilityId,
} from "./semantic-contract";

export type LegacyComparisonEntry = {
  activityId: string;
  name: string;
  kind: string;
  legacyObservationCount: number;
  noteIds: string[];
  before: {
    wouldBePromotedUnderOldHeuristic: boolean;
    oldSummary: string;
    oldLayout: string;
  };
  afterDeterministic: {
    userRelation: string;
    nature: string;
    eligibility: ActivityEligibility;
    readableSummary: string;
    proposedLayout: string;
    capabilitiesAdded: CapabilityId[];
    capabilitiesRemoved: string[];
    homeVisibilityChange: "unchanged" | "demoted_to_memory" | "promoted";
    historicalEventsForReview: number;
  };
  needsAiReprocessing: boolean;
};

export type ReinterpretationDryRun = {
  targetReasoningVersion: number;
  totalActivities: number;
  legacyActivitiesCount: number;
  legacyNoteIds: string[];
  demotedFromHomeCount: number;
  keptOnHomeCount: number;
  entries: LegacyComparisonEntry[];
};

function oldHeuristicWouldPromote(item: {
  name: string;
  kind: string;
  history: Observation[];
}): boolean {
  const kind = item.kind.toLowerCase();
  const pathText = item.history
    .flatMap((h) => h.paths.flat())
    .join(" ")
    .toLowerCase();
  if (
    /\b(project|app|software|website|os|system|product|tool)\b/.test(kind) ||
    /\bprojects?\b/.test(pathText)
  ) {
    return true;
  }
  if (item.history.length >= 2) return true;
  return false;
}

/**
 * Dry-run comparison showing exactly how existing legacy universe_facts are
 * reinterpreted deterministically (before any AI reprocessing) and which notes
 * remain eligible for optional incremental AI reprocessing.
 */
export function planLegacyReinterpretation(
  world: ProjectedWorld,
  options: ActivityOptions = {},
): ReinterpretationDryRun {
  const activities = buildActivities(world, options);
  const itemById = new Map(world.items.map((i) => [i.id, i]));
  const legacyNotes = new Set<string>();
  const entries: LegacyComparisonEntry[] = [];
  let demotedFromHomeCount = 0;
  let keptOnHomeCount = 0;

  for (const a of activities) {
    const rawItem = itemById.get(a.id);
    if (!rawItem) continue;
    const legacyRows = rawItem.history.filter(
      (h) => !h.reasoningVersion || h.reasoningVersion < reasoningVersion,
    );
    const noteIds = [...new Set(legacyRows.map((h) => h.note))];
    for (const n of noteIds) legacyNotes.add(n);

    const latestRaw = rawItem.history.at(-1)!;
    const oldSummary = latestRaw.status
      ? `${latestRaw.intent} (${latestRaw.status})`
      : latestRaw.intent;
    const oldPromoted = oldHeuristicWouldPromote(rawItem);
    const authority = resolveActivityAuthority({
      id: a.id,
      name: a.name,
      description: a.description,
      kind: a.kind,
      nature: a.nature,
      userRelation: a.userRelation,
      owner: a.owner,
      lifecycle: a.lifecycle,
      pinned: a.pinned,
      paths: a.paths,
      objectiveHint: a.objectiveHint,
      recurrencePreference: a.recurrencePreference,
      eligibility: a.eligibility,
      history: a.history,
    });

    const hadErroneousPracticeTaps = a.history.filter(
      (h) =>
        Boolean(h.quickActionLabel) &&
        /\b(practised|practiced|rest day|not today|session)\b/i.test(h.quickActionLabel || "") &&
        authority.layout !== "practice",
    ).length;

    const oldLayout = oldPromoted ? "ongoing_workspace" : "universe_only";
    const hadLegacyPracticeHint =
      (a.objectiveHint === "health_routine" || a.objectiveHint === "recurring_practice") &&
      authority.layout !== "practice";
    const capabilitiesRemoved: string[] = [];
    if (oldPromoted && authority.isMemoryOnly) capabilitiesRemoved.push("ongoing_workspace");
    if (hadErroneousPracticeTaps > 0 || hadLegacyPracticeHint) capabilitiesRemoved.push("practice_calendar");
    if (a.history.some((h) => h.semantics?.recurrence) && !a.recurrencePreference) {
      capabilitiesRemoved.push("invalid_recurrence");
    }

    const homeVisibilityChange: LegacyComparisonEntry["afterDeterministic"]["homeVisibilityChange"] =
      oldPromoted && !authority.homeEligible
        ? "demoted_to_memory"
        : !oldPromoted && authority.homeEligible
          ? "promoted"
          : "unchanged";

    if (oldPromoted && !a.eligibility.eligible) demotedFromHomeCount += 1;
    if (a.eligibility.eligible) keptOnHomeCount += 1;

    entries.push({
      activityId: a.id,
      name: a.name,
      kind: a.kind,
      legacyObservationCount: legacyRows.length,
      noteIds,
      before: {
        wouldBePromotedUnderOldHeuristic: oldPromoted,
        oldSummary,
        oldLayout,
      },
      afterDeterministic: {
        userRelation: a.userRelation,
        nature: a.nature,
        eligibility: a.eligibility,
        readableSummary: a.readableSummary,
        proposedLayout: authority.layout,
        capabilitiesAdded: authority.capabilities,
        capabilitiesRemoved,
        homeVisibilityChange,
        historicalEventsForReview: hadErroneousPracticeTaps,
      },
      needsAiReprocessing: legacyRows.length > 0,
    });
  }

  return {
    targetReasoningVersion: reasoningVersion,
    totalActivities: activities.length,
    legacyActivitiesCount: entries.filter((e) => e.needsAiReprocessing).length,
    legacyNoteIds: [...legacyNotes],
    demotedFromHomeCount,
    keptOnHomeCount,
    entries,
  };
}

export type ReinterpretBatchResult = {
  dryRun: boolean;
  requestedLimit: number;
  remainingLegacyNotes: number;
  processed: Array<{ noteId: string; status: "reinterpreted" | "skipped" | "quota_paused" | "error"; factCount?: number; message?: string }>;
};

/**
 * Controlled, resumable, idempotent incremental AI reinterpretation of legacy notes.
 * - Never touches original notes, extracted_items, or user corrections in universe_changes.
 * - Skips notes already at reasoningVersion >= 2.
 * - Stops immediately on 429 quota limits so quota is respected.
 * - Uses existing atomic universe_finish semantics without destructive migrations.
 */
export async function reinterpretLegacyNotes(
  db: SupabaseClient,
  user: string,
  options: { dryRun?: boolean; limit?: number } = {},
): Promise<ReinterpretBatchResult> {
  const dryRun = options.dryRun !== false;
  const limit = Math.max(1, Math.min(10, options.limit ?? 3));
  const world = await readUniverse(db, user);
  const plan = planLegacyReinterpretation(world);

  if (dryRun || plan.legacyNoteIds.length === 0) {
    return {
      dryRun,
      requestedLimit: limit,
      remainingLegacyNotes: plan.legacyNoteIds.length,
      processed: plan.legacyNoteIds.slice(0, limit).map((noteId) => ({
        noteId,
        status: "skipped",
        message: "Dry run only; no changes written.",
      })),
    };
  }

  const processed: ReinterpretBatchResult["processed"] = [];
  const targets = plan.legacyNoteIds.slice(0, limit);

  for (const noteId of targets) {
    try {
      const { data: source, error: srcError } = await db
        .from("notes")
        .select("id,content,created_at,extracted_items(id,category,content)")
        .eq("user_id", user)
        .eq("id", noteId)
        .single();
      if (srcError || !source) {
        processed.push({ noteId, status: "error", message: "Source note unavailable." });
        continue;
      }

      const freshWorld = await readUniverse(db, user, { note: noteId, near: [] });
      const context = contextFor(freshWorld, source.content, new Set());
      const { facts } = await reason(
        source.content,
        {
          matches: context,
          unresolved: freshWorld.pending.slice(-4).map((p) => ({
            name: p.name,
            kind: p.kind,
            quote: p.quote.slice(0, 160),
            unconfirmed: true,
          })),
          ledger: (source.extracted_items || [])
            .slice(0, 20)
            .map((i: { category: string; content: string }) => [
              i.category,
              i.content.slice(0, 160),
            ]),
        },
        [],
        { writtenAt: source.created_at },
      );

      const rows = observations(noteId, source.created_at, facts);
      for (const row of rows) {
        const canonical = findCanonicalSubject(freshWorld.items, row);
        if (canonical) row.subject = canonical;
      }

      // Lease the job cleanly and commit atomically via existing universe_finish RPC
      const lease = crypto.randomUUID();
      await db
        .from("universe_jobs")
        .upsert({
          user_id: user,
          note: noteId,
          state: "running",
          lease,
          due: new Date(Date.now() + 240_000).toISOString(),
        })
        .throwOnError();

      const { error: finishError } = await db.rpc("universe_finish", {
        account: user,
        source_id: noteId,
        token: lease,
        results: rows,
      });
      if (finishError) throw finishError;

      processed.push({ noteId, status: "reinterpreted", factCount: rows.length });
    } catch (e) {
      const quota = (e as { status?: number })?.status === 429;
      processed.push({
        noteId,
        status: quota ? "quota_paused" : "error",
        message: quota
          ? "Paused due to Gemini rate limit."
          : e instanceof Error
            ? e.message.slice(0, 160)
            : "Reinterpretation failed.",
      });
      if (quota) break;
    }
  }

  const remaining = Math.max(
    0,
    plan.legacyNoteIds.length -
      processed.filter((p) => p.status === "reinterpreted").length,
  );
  return {
    dryRun: false,
    requestedLimit: limit,
    remainingLegacyNotes: remaining,
    processed,
  };
}

export type SingleNoteReinterpretationResult = {
  noteId: string;
  dryRun: boolean;
  status: "preview" | "reinterpreted" | "not_found" | "quota_paused" | "error";
  originalText?: string;
  before: Array<{ id: string; subject: string; name: string; kind: string; summary: string; role: string }>;
  proposed: Array<{
    id: string;
    subject: string;
    matchedExistingSubject: boolean;
    name: string;
    kind: string;
    summary: string;
    role: string;
    semanticKind: string | null;
    performed: boolean | null;
  }>;
  message?: string;
};

/**
 * Safe individual-note reorganization using the original source note text.
 * - Supports dry-run preview before applying any change.
 * - Matches canonical existing subjects to prevent duplicate activities/events.
 * - Preserves original notes, extracted_items, and all user corrections in universe_changes.
 * - Commits atomically via existing universe_finish RPC when dryRun is false.
 */
export async function reinterpretSingleNote(
  db: SupabaseClient,
  user: string,
  noteId: string,
  options: { dryRun?: boolean } = {},
): Promise<SingleNoteReinterpretationResult> {
  const dryRun = options.dryRun !== false;
  const { data: source, error: srcError } = await db
    .from("notes")
    .select("id,content,created_at,extracted_items(id,category,content)")
    .eq("user_id", user)
    .eq("id", noteId)
    .maybeSingle();

  if (srcError || !source) {
    return {
      noteId,
      dryRun,
      status: "not_found",
      before: [],
      proposed: [],
      message: "Original note not found for this account.",
    };
  }

  const fullWorld = await readUniverse(db, user);
  const before = fullWorld.items.flatMap((item) =>
    item.history
      .filter((h) => h.note === noteId)
      .map((h) => ({
        id: h.id,
        subject: item.id,
        name: item.name,
        kind: item.kind,
        summary: h.summary || h.quote,
        role: h.role || "mention",
      })),
  );

  try {
    const contextWorld = await readUniverse(db, user, { note: noteId, near: [] });
    const context = contextFor(contextWorld, source.content, new Set());
    const { facts } = await reason(
      source.content,
      {
        matches: context,
        unresolved: contextWorld.pending.slice(-4).map((p) => ({
          name: p.name,
          kind: p.kind,
          quote: p.quote.slice(0, 160),
          unconfirmed: true,
        })),
        ledger: (source.extracted_items || [])
          .slice(0, 20)
          .map((i: { category: string; content: string }) => [
            i.category,
            i.content.slice(0, 160),
          ]),
      },
      [],
      { writtenAt: source.created_at },
    );

    const rows = observations(noteId, source.created_at, facts);
    const existingIds = new Set(contextWorld.items.map((i) => i.id));
    const proposed = rows.map((row) => {
      const canonical = findCanonicalSubject(contextWorld.items, row);
      if (canonical) row.subject = canonical;
      return {
        id: row.id,
        subject: row.subject,
        matchedExistingSubject: Boolean(canonical) || existingIds.has(row.subject),
        name: row.name,
        kind: row.kind,
        summary: row.summary || row.quote,
        role: row.role || "mention",
        semanticKind: row.semantics?.kind || null,
        performed: row.semantics ? row.semantics.performed : null,
      };
    });

    if (dryRun) {
      return {
        noteId,
        dryRun: true,
        status: "preview",
        originalText: source.content,
        before,
        proposed,
        message: "Preview ready. Apply to update memories while keeping your original note and manual edits intact.",
      };
    }

    const lease = crypto.randomUUID();
    await db
      .from("universe_jobs")
      .upsert({
        user_id: user,
        note: noteId,
        state: "running",
        lease,
        due: new Date(Date.now() + 240_000).toISOString(),
      })
      .throwOnError();

    const { error: finishError } = await db.rpc("universe_finish", {
      account: user,
      source_id: noteId,
      token: lease,
      results: rows,
    });
    if (finishError) throw finishError;

    return {
      noteId,
      dryRun: false,
      status: "reinterpreted",
      originalText: source.content,
      before,
      proposed,
      message: `Updated ${rows.length} ${rows.length === 1 ? "memory" : "memories"} from the original note.`,
    };
  } catch (e) {
    const quota = (e as { status?: number })?.status === 429;
    return {
      noteId,
      dryRun,
      status: quota ? "quota_paused" : "error",
      originalText: source.content,
      before,
      proposed: [],
      message: quota
        ? "Paused due to Gemini rate limit. Your existing memories were not modified."
        : e instanceof Error
          ? e.message.slice(0, 180)
          : "Could not reorganize this note right now.",
    };
  }
}
