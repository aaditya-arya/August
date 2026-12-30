import {
  key,
  observations,
  sanitizeWorkspaceSections,
  type Observation,
} from "@/lib/universe";
import {
  buildActionAcknowledgement,
  buildQuickActionFact,
  normalizeQuickAction,
  sanitizeShortcuts,
  type ActivityQuickAction,
} from "@/lib/quick-actions";
import {
  sanitizeCoverTheme,
  sanitizeIconMode,
  sanitizeOutlineIcon,
  sanitizeSingleEmoji,
} from "@/lib/workspace-identity";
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
  reinterpretSingleNote,
} from "@/lib/memory-repair";
import { after, NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { organize, readUniverse, research } from "@/lib/universe-store";
import { validTimezone } from "@/lib/time";
export const maxDuration = 180;

const json = NextResponse.json;
const invalid = () =>
  json({ error: "That change is no longer available." }, { status: 400 });
function clampInt(raw: string | null, fallback: number, min: number, max: number) {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return Math.max(min, Math.min(max, n));
}

const ACTIVE_JOB_STALE_MS = 10 * 60_000;

function homeOrganizationState(world: Awaited<ReturnType<typeof readUniverse>>) {
  const excluded = new Set([
    ...world.hiddenFromHome,
    ...world.excludedFromDiscovery,
  ]);
  const nowMs = Date.now();
  const visibleJobs = world.jobs.filter((job) => !excluded.has(job.note));
  const pendingNoteIds: string[] = [];
  const failedNoteIds: string[] = [];
  let staleCount = 0;

  for (const job of visibleJobs) {
    if (job.state === "failed") {
      failedNoteIds.push(job.note);
      continue;
    }
    if (job.state === "queued" || job.state === "running") {
      const queuedMs = job.queued ? Date.parse(job.queued) : NaN;
      const dueMs = job.due ? Date.parse(job.due) : NaN;
      const ageMs = Number.isFinite(queuedMs) ? nowMs - queuedMs : 0;
      const leaseExpired = Number.isFinite(dueMs) && dueMs < nowMs - ACTIVE_JOB_STALE_MS;
      const isStale = (Number.isFinite(queuedMs) && ageMs > ACTIVE_JOB_STALE_MS) || leaseExpired || (job.attempts ?? 0) >= 3;
      if (isStale) {
        staleCount += 1;
        failedNoteIds.push(job.note);
      } else {
        pendingNoteIds.push(job.note);
      }
    }
  }

  const pendingCount = pendingNoteIds.length;
  const failedCount = failedNoteIds.length;
  const hasContext = world.items.some((item) =>
    !excluded.has(item.id) &&
    item.history.some((entry) => entry.owner === "self" && !excluded.has(entry.note)),
  );
  return {
    state: failedCount ? "failed" as const : pendingCount ? "processing" as const : hasContext ? "organized" as const : "empty" as const,
    pendingCount,
    failedCount,
    staleCount,
    pendingNoteIds: pendingNoteIds.slice(0, 6),
    failedNoteIds: failedNoteIds.slice(0, 6),
    hasContext,
  };
}

function respondForView(
  url: URL,
  world: Awaited<ReturnType<typeof readUniverse>> & { sample?: boolean },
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
          description,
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
          hiddenFromHome,
          excludedFromDiscovery,
          icon,
          iconMode,
          outlineIcon,
          coverTheme,
          visualIdentity,
          color,
          sortOrder,
          shortcuts,
          quickActions,
          quickActionDefs,
          suggestedQuickActions,
          suggestedQuickActionDefs,
          todayActionSummary,
          recurrencePreference,
          reminderSchedule,
          reminderOccurrences,
          pinnedToDay,
          hiddenFromDay,
          wishFulfilled,
          priority,
          dueAt,
          objectiveHint,
          prereqDecisions,
          plannedBlock,
          partialWork,
          savedLinks,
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
          workspaceSections,
          history,
          unresolvedIssues,
        }) => ({
          id,
          name,
          description,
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
          hiddenFromHome,
          excludedFromDiscovery,
          icon,
          iconMode,
          outlineIcon,
          coverTheme,
          visualIdentity,
          color,
          sortOrder,
          shortcuts,
          quickActions,
          quickActionDefs,
          suggestedQuickActions,
          suggestedQuickActionDefs,
          todayActionSummary,
          recurrencePreference,
          reminderSchedule,
          reminderOccurrences,
          pinnedToDay,
          hiddenFromDay,
          wishFulfilled,
          priority,
          dueAt,
          objectiveHint,
          prereqDecisions,
          plannedBlock,
          partialWork,
          savedLinks,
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
          workspaceSections,
          history: history.slice(-40),
          unresolvedIssueCount: unresolvedIssues.length,
        }),
      );
    return json({ activities, ...sampleFlag });
  }

  if (view === "activity") {
    const id = url.searchParams.get("id") || "";
    const timezone = validTimezone(url.searchParams.get("timezone")) || "UTC";
    const detail = getActivityDetail(world, id, { timezone });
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
      organization: homeOrganizationState(world),
      preferredName: world.preferredName || "",
      quietMode: Boolean(world.quietMode),
      dismissedPrompts: world.dismissedPrompts || [],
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
      if (viewRes) {
        if (world.jobs.some((j) => j.state === "queued")) {
          after(async () => {
            try {
              await organize(db, user);
            } catch {}
          });
        }
        return viewRes;
      }
    }
    if (request.method === "POST") {
      const { action, target = "", value = "" } = await request.json();
      const maxLen =
        action === "workspace_sections"
          ? 12000
          : [
                "quick_actions",
                "create_activity",
                "activity_meta",
                "quick_action_log",
                "prereq_decision",
                "plan_block",
                "partial_work",
                "activity_links",
                "reminder_schedule",
                "reminder_occurrence",
              ].includes(action)
            ? 4000
            : 300;
      if (
        typeof value !== "string" ||
        value.length > maxLen ||
        typeof target !== "string"
      )
        return invalid();
      const pending = world.pending.find((p) => p.id === target);
      if (action === "create_activity") {
        let parsed: {
          name?: string;
          description?: string;
          nature?: string;
          kind?: string;
          area?: string;
          quickActions?: unknown[];
        };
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
        if (Array.isArray(parsed.quickActions) && parsed.quickActions.length) {
          const cleanActions: ActivityQuickAction[] = [];
          const seenLbl = new Set<string>();
          for (const rawAct of parsed.quickActions) {
            const norm = normalizeQuickAction(rawAct);
            if (!norm) continue;
            const k = norm.label.toLowerCase();
            if (seenLbl.has(k)) continue;
            seenLbl.add(k);
            cleanActions.push(norm);
            if (cleanActions.length >= 12) break;
          }
          if (cleanActions.length) {
            await db
              .from("universe_changes")
              .insert({
                target: obs.subject,
                value: JSON.stringify(cleanActions),
                action: "quick_actions",
                note: note.id,
              })
              .throwOnError();
          }
        }
        return json({ createdId: obs.subject, ...(await readUniverse(db, user)) });
      }
      if (action === "reinterpret") {
        const applyMatch = /^apply(?::(\d+))?$/.exec(value.trim());
        const dryRun = !applyMatch;
        const limit = applyMatch?.[1] ? Math.min(5, Math.max(1, Number(applyMatch[1]))) : 3;
        return json(await reinterpretLegacyNotes(db, user, { dryRun, limit }));
      }
      if (action === "reinterpret_note") {
        if (!target.trim()) return invalid();
        const dryRun = value.trim() !== "apply";
        return json(await reinterpretSingleNote(db, user, target.trim(), { dryRun }));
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
      else if (action === "hide_from_home" || action === "exclude_discovery") {
        const v = value.trim().toLowerCase();
        if (!target.trim() || !["on", "off"].includes(v)) return invalid();
        const isExistingItem = world.items.some((i) => i.id === target);
        const isUuid = /^[0-9a-f-]{36}$/i.test(target);
        if (!isExistingItem && !isUuid) return invalid();
        await db
          .from("universe_changes")
          .insert({
            target,
            value: v,
            action,
            note: isUuid ? target : null,
          })
          .throwOnError();
      }
      else if (action === "retry_pending") {
        let ran = false;
        try {
          ran = await organize(db, user);
        } catch {}
        const updated = await readUniverse(db, user);
        return json({
          ok: true,
          organized: ran,
          remainingPending: updated.jobs.length,
        });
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
      else if (action === "quick_action_log") {
        const item = world.items.find((i) => i.id === target);
        if (!item) return invalid();
        let payload: {
          actionId?: string;
          label?: string;
          behavior?: string;
          nextState?: string;
          setsVerificationPending?: boolean;
          clearsVerificationPending?: boolean;
          incrementCounter?: boolean;
          createFollowUp?: boolean;
          note?: string;
          count?: number;
          durationMinutes?: number | null;
          isRestDay?: boolean;
          checkInState?: "completed" | "partial" | "intentional_rest" | "not_done" | "later";
          skipReason?: string;
          practiceType?: string;
          eventId?: string;
          occurredAt?: string;
        };
        try {
          payload = JSON.parse(value);
        } catch {
          return invalid();
        }
        const normalized = normalizeQuickAction({
          id: payload.actionId,
          label: payload.label,
          behavior: payload.behavior,
          nextState: payload.nextState,
          setsVerificationPending: payload.setsVerificationPending,
          clearsVerificationPending: payload.clearsVerificationPending,
          incrementCounter: payload.incrementCounter,
          createFollowUp: payload.createFollowUp,
        });
        if (!normalized) return invalid();
        const count = payload.count ?? 1;
        if (
          !Number.isInteger(count) ||
          count < 1 ||
          count > 100 ||
          (!normalized.incrementCounter && count !== 1)
        )
          return invalid();
        const eventId =
          typeof payload.eventId === "string" && payload.eventId.trim()
            ? payload.eventId.trim().slice(0, 120)
            : `${item.id}:${normalized.id}:${Date.now()}`;
        const obsId = key("qa", user, item.id, eventId);

        // Idempotency: network retries with the same eventId never create duplicates!
        const { data: existing } = await db
          .from("universe_facts")
          .select("id, note")
          .eq("id", obsId)
          .maybeSingle();
        if (existing) {
          return json({
            ok: true,
            deduplicated: true,
            observationId: existing.id,
            noteId: existing.note,
            activityId: item.id,
            summary: normalized.label,
          });
        }

        const nowIso =
          payload.occurredAt && Number.isFinite(Date.parse(payload.occurredAt))
            ? new Date(payload.occurredAt).toISOString()
            : new Date().toISOString();
        const itemPaths =
          world.groups
            .filter((g) => g.items.includes(item.id))
            .map((g) => g.path)
            .slice(0, 3) || item.history[0]?.paths || [];
        const fact = buildQuickActionFact({
          activityName: item.name,
          activityKind: item.kind,
          activityPaths: itemPaths,
          action: normalized,
          optionalNote: payload.note,
          count,
          durationMinutes:
            typeof payload.durationMinutes === "number" ? payload.durationMinutes : null,
          isRestDay: payload.isRestDay === true,
          checkInState:
            payload.checkInState === "completed" ||
            payload.checkInState === "partial" ||
            payload.checkInState === "intentional_rest" ||
            payload.checkInState === "not_done" ||
            payload.checkInState === "later"
              ? payload.checkInState
              : undefined,
          skipReason:
            typeof payload.skipReason === "string" ? payload.skipReason : undefined,
          practiceType:
            typeof payload.practiceType === "string" ? payload.practiceType : undefined,
        });

        // Zero LLM calls: persist source note + done job + structured fact directly!
        const { data: note, error: noteErr } = await db
          .from("notes")
          .insert({ content: fact.quote, created_at: nowIso })
          .select("id")
          .single();
        if (noteErr) throw noteErr;
        const obs: Observation = {
          ...fact,
          id: obsId,
          note: note.id,
          subject: item.id,
          at: nowIso,
        };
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
            subject: item.id,
            at: nowIso,
            fact: obs,
          })
          .throwOnError();
        // Compute calm, grounded contextual acknowledgement (zero LLM!)
        const todayDay = nowIso.slice(0, 10);
        const priorTodaySame = item.history
          .filter(
            (h) =>
              h.at.slice(0, 10) === todayDay &&
              (h.quickActionLabel || h.intent || "").toLowerCase() === normalized.label.toLowerCase(),
          )
          .reduce((total, h) => total + (h.attentionCount ?? 1), 0);
        const priorMilestoneCount = item.history.filter((h) => h.role === "milestone").length;
        const hadPendingVerification = item.history.some((h) => Boolean(h.verificationPending));
        const ack = buildActionAcknowledgement({
          activityName: item.name,
          action: normalized,
          todayCountIncludingThis: priorTodaySame + count,
          priorMilestoneCount,
          hadPendingVerification,
          optionalNote: payload.note,
        });

        return json({
          ok: true,
          deduplicated: false,
          observationId: obs.id,
          noteId: note.id,
          activityId: item.id,
          summary: fact.summary || normalized.label,
          acknowledgement: ack.text,
          isMajorMilestone: ack.isMajorMilestone,
        });
      }
      else if (action === "update_quick_action") {
        if (!target.trim()) return invalid();
        let payload: {
          durationMinutes?: number | null;
          note?: string;
          practiceType?: string;
          checkInState?: "completed" | "partial" | "intentional_rest" | "not_done" | "later";
          skipReason?: string;
        };
        try {
          payload = JSON.parse(value);
        } catch {
          return invalid();
        }
        if (!payload || typeof payload !== "object") return invalid();
        const { data: existing, error: fetchErr } = await db
          .from("universe_facts")
          .select("id, note, fact")
          .eq("id", target)
          .eq("user_id", user)
          .maybeSingle();
        if (fetchErr || !existing || !existing.fact) return invalid();
        const currentFact = existing.fact as Observation;
        const nextDuration =
          payload.durationMinutes === null
            ? null
            : typeof payload.durationMinutes === "number" &&
                Number.isFinite(payload.durationMinutes) &&
                payload.durationMinutes >= 1 &&
                payload.durationMinutes <= 600
              ? Math.round(payload.durationMinutes)
              : currentFact.semantics?.durationMinutes ?? null;
        const noteText =
          typeof payload.note === "string" ? payload.note.trim().slice(0, 240) : "";
        const skipReason =
          typeof payload.skipReason === "string" ? payload.skipReason.trim().slice(0, 60) : "";
        const practiceType =
          typeof payload.practiceType === "string"
            ? payload.practiceType.trim().slice(0, 60)
            : "";

        let nextSemanticKind = currentFact.semantics?.kind;
        let nextPerformed = currentFact.semantics?.performed ?? false;
        let nextLabel = currentFact.quickActionLabel || "Practised";
        if (payload.checkInState === "intentional_rest") {
          nextSemanticKind = "skipped";
          nextPerformed = false;
          nextLabel = "Rest day";
        } else if (payload.checkInState === "not_done") {
          nextSemanticKind = "not_performed";
          nextPerformed = false;
          nextLabel = "Not today";
        } else if (payload.checkInState === "later") {
          nextSemanticKind = "deferred_today";
          nextPerformed = false;
          nextLabel = "Later";
        } else if (payload.checkInState === "partial") {
          nextSemanticKind = "partial_session";
          nextPerformed = true;
          nextLabel = "Partial session";
        } else if (payload.checkInState === "completed") {
          nextSemanticKind = "practice_session";
          nextPerformed = true;
          nextLabel = "Practised";
        }

        const durationText = nextDuration && nextPerformed ? ` (${nextDuration} min)` : "";
        const typeText = practiceType ? ` · ${practiceType}` : "";
        const reasonText = skipReason ? ` — ${skipReason}` : "";
        const noteSuffix = noteText ? (skipReason ? ` · ${noteText}` : ` — ${noteText}`) : "";
        const nextSummary = `${nextLabel}${durationText}${typeText}${reasonText}${noteSuffix}`;
        const nextQuote = `${currentFact.name}: ${nextLabel}${durationText}${typeText}${reasonText}${noteSuffix}.`;
        const updatedFact: Observation = {
          ...currentFact,
          quickActionLabel: nextLabel,
          summary: nextSummary,
          quote: nextQuote,
          ...(currentFact.semantics && nextSemanticKind
            ? {
                semantics: {
                  ...currentFact.semantics,
                  kind: nextSemanticKind,
                  performed: nextPerformed,
                  durationMinutes: nextPerformed ? nextDuration : null,
                },
              }
            : {}),
        };
        await db
          .from("universe_facts")
          .update({ fact: updatedFact })
          .eq("id", target)
          .eq("user_id", user)
          .throwOnError();
        if (existing.note) {
          await db
            .from("notes")
            .update({ content: nextQuote })
            .eq("id", existing.note)
            .throwOnError();
        }
        return json({
          ok: true,
          observationId: target,
          noteId: existing.note,
          summary: nextSummary,
          durationMinutes: nextDuration,
        });
      }
      else if (action === "activity_meta") {
        const item = world.items.find((i) => i.id === target);
        if (!item) return invalid();
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(value);
        } catch {
          return invalid();
        }
        if (!parsed || typeof parsed !== "object") return invalid();
        const clean: Record<string, unknown> = {};
        if (typeof parsed.icon === "string") {
          const trimmed = parsed.icon.trim();
          if (!trimmed) {
            clean.icon = "";
          } else {
            const cleanEmoji = sanitizeSingleEmoji(trimmed);
            if (!cleanEmoji) return invalid();
            clean.icon = cleanEmoji;
          }
        }
        if (parsed.iconMode !== undefined) {
          const cleanMode = sanitizeIconMode(parsed.iconMode);
          if (!cleanMode) return invalid();
          clean.iconMode = cleanMode;
        }
        if (typeof parsed.outlineIcon === "string") {
          if (!parsed.outlineIcon.trim()) {
            clean.outlineIcon = "";
          } else {
            const cleanOutline = sanitizeOutlineIcon(parsed.outlineIcon);
            if (!cleanOutline) return invalid();
            clean.outlineIcon = cleanOutline;
          }
        }
        if (parsed.coverTheme !== undefined) {
          const cleanCover = sanitizeCoverTheme(parsed.coverTheme);
          if (!cleanCover) return invalid();
          clean.coverTheme = cleanCover;
        }
        if (typeof parsed.color === "string") clean.color = parsed.color.trim().slice(0, 20);
        if (Array.isArray(parsed.shortcuts)) clean.shortcuts = sanitizeShortcuts(parsed.shortcuts);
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
      else if (action === "workspace_sections") {
        const item = world.items.find((i) => i.id === target);
        if (!item) return invalid();
        let parsed: unknown;
        try {
          parsed = JSON.parse(value);
        } catch {
          return invalid();
        }
        if (!Array.isArray(parsed)) return invalid();
        const clean = sanitizeWorkspaceSections(parsed);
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
      else if (action === "user_pref") {
        if (target !== "preferred_name") return invalid();
        const clean = value.replace(/[\r\n\t]+/g, " ").trim().slice(0, 40);
        await db
          .from("universe_changes")
          .insert({
            target,
            value: clean,
            action,
            note: null,
          })
          .throwOnError();
      }
      else if (action === "quiet_mode") {
        const v = value.trim().toLowerCase();
        if (!["on", "off"].includes(v)) return invalid();
        await db
          .from("universe_changes")
          .insert({ target: "quiet_mode", value: v, action, note: null })
          .throwOnError();
      }
      else if (action === "dismiss_prompt") {
        if (!target.trim()) return invalid();
        await db
          .from("universe_changes")
          .insert({ target: target.trim().slice(0, 120), value: value.trim() || "dismiss", action, note: null })
          .throwOnError();
      }
      else if (action === "day_pin") {
        const v = value.trim().toLowerCase();
        if (!target.trim() || !["pin", "unpin", "hide"].includes(v)) return invalid();
        await db
          .from("universe_changes")
          .insert({ target: target.trim(), value: v, action, note: null })
          .throwOnError();
      }
      else if (action === "wish_fulfilled") {
        const v = value.trim().toLowerCase();
        if (!target.trim() || !["on", "off"].includes(v)) return invalid();
        await db
          .from("universe_changes")
          .insert({ target: target.trim(), value: v, action, note: null })
          .throwOnError();
      }
      else if (
        action === "prereq_decision" ||
        action === "plan_block" ||
        action === "partial_work" ||
        action === "activity_links" ||
        action === "reminder_schedule" ||
        action === "reminder_occurrence"
      ) {
        const item = world.items.find((i) => i.id === target);
        if (!item) return invalid();
        try {
          JSON.parse(value);
        } catch {
          return invalid();
        }
        const { data: inserted, error: insErr } = await db
          .from("universe_changes")
          .insert({
            target,
            value,
            action,
            note: null,
          })
          .select("id")
          .single();
        if (insErr) throw insErr;
        const fresh = await readUniverse(db, user);
        return json({ ok: true, changeId: inserted?.id, ...fresh });
      }
      else if (action === "undo_change") {
        const changeId = target.trim();
        if (!changeId) return invalid();
        const { data: removed, error: delErr } = await db
          .from("universe_changes")
          .delete()
          .eq("id", changeId)
          .eq("user_id", user)
          .select("id");
        if (delErr) throw delErr;
        if (!removed || removed.length === 0) {
          return json({ error: "Could not undo that change — it may have already been reverted." }, { status: 404 });
        }
        const fresh = await readUniverse(db, user);
        return json({ ok: true, undoneId: changeId, ...fresh });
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
        const seen = new Set<string>();
        const clean: ActivityQuickAction[] = [];
        for (const raw of parsed) {
          const norm = normalizeQuickAction(raw);
          if (!norm) continue;
          const k = norm.label.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          clean.push(norm);
        }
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
        const isPathLike = ["move", "split", "merge", "relocate", "answer"].includes(action);
        if (
          !isLifecycle &&
          (!value.trim() || (isPathLike && value.split(/[|/]/).some((s: string) => !s.trim())))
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
    if (["PGRST205", "PGRST202", "42P01", "42883", "3F000"].includes((error as { code?: string })?.code || "")) {
      return json(
        { code: "UNIVERSE_SCHEMA_MISSING", error: "August's memory setup is incomplete. Your saved writing is safe; please contact support to finish the database setup." },
        { status: 503 },
      );
    }
    return json(
      { error: "Universe is unavailable. Your journal is safe." },
      { status: 503 },
    );
  }
}
export const GET = withAccount(handle);
export const POST = withAccount(handle);
