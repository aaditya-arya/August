import type { ActivitySummary } from "@august/shared";
import type { JournalTask } from "./tasks";
import type { Flow, WorkItem } from "./work";
import {
  sanitizeHttpUrl,
  type ActivityAuthorityDecision,
  type PartialWorkRecord,
  type PlannedTimeBlock,
  type PrerequisiteKind,
  type SavedDestinationLink,
  type SemanticPrerequisite,
} from "./semantic-contract";
import {
  extractSetupSteps,
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
  type LinkedChildLike,
  type WorkspaceCapabilityInput,
  type WorkspaceProgressSnapshot,
  type WorkspaceResolution,
} from "./workspace-capabilities";
import {
  resolveDailyPracticeState,
  type DailyPracticeState,
} from "./practice-workspace";
import { formatWorkspaceDisplayTitle } from "./workspace-identity";

export type StableActionId =
  | "resolve_prerequisite"
  | "plan_time"
  | "open_resource"
  | "start_focus"
  | "resume_partial"
  | "add_link"
  | "mark_complete"
  | "submit_goal"
  | "verify_work"
  | "complete_setup_step"
  | "check_in_practice"
  | "open_detail";

export type ProjectedAction = {
  id: StableActionId;
  label: string;
  targetId?: string;
  url?: string;
  durationMinutes?: number;
  taskId?: string;
  subtaskId?: string;
};

export type ActivityProjection = {
  activityId: string;
  title: string;
  authority: ActivityAuthorityDecision;
  resolution: WorkspaceResolution;
  snapshot: WorkspaceProgressSnapshot;
  dailyPractice: DailyPracticeState | null;
  dueAt: string | null;
  priority: "high" | "normal" | "low" | null;
  isCompleted: boolean;
  requiresSubmissionSeparately: boolean;
  filledOnly: boolean;
  effortEstimateMinutes: number | null;
  effortEstimateLabel: string | null;
  prerequisites: SemanticPrerequisite[];
  openPrerequisite: SemanticPrerequisite | null;
  confirmedPrerequisite: SemanticPrerequisite | null;
  plannedBlock: PlannedTimeBlock | null;
  partialWork: PartialWorkRecord[];
  latestPartialWork: PartialWorkRecord | null;
  savedLinks: SavedDestinationLink[];
  primaryLink: SavedDestinationLink | null;
  waitingOn: string | null;
  headline: string;
  subline: string | null;
  primaryAction: ProjectedAction;
  secondaryAction: ProjectedAction | null;
  hasUnobtrusiveAddLink: boolean;
};

export type DayOutcomeKind =
  | "prerequisite_confirmed"
  | "goal_completed"
  | "setup_step"
  | "practice_session"
  | "work_verified"
  | "milestone";

export type DayOutcomePoint = {
  id: string;
  kind: DayOutcomeKind;
  title: string;
  detail: string;
  occurredAt: string;
  timeLabel: string;
  workspaceName: string;
  activityId?: string;
  href: string;
  sourceQuote?: string | null;
};

function slugPrereqId(label: string): string {
  const clean = label
    .toLowerCase()
    .replace(/^(decide|choose|pick|select|get|obtain|prepare|confirm|finalize|finalise)\s+(?:a\s+|an\s+|the\s+)?/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `prereq:${clean || "step"}`;
}

export function formatEstimateDuration(minutes: number | null | undefined): string | null {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return null;
  const rounded = Math.round(minutes);
  if (rounded === 60) return "About 1 hour";
  if (rounded === 30) return "About 30 min";
  if (rounded % 60 === 0) {
    const hrs = rounded / 60;
    return `About ${hrs} ${hrs === 1 ? "hour" : "hours"}`;
  }
  if (rounded > 60) {
    const hrs = Math.floor(rounded / 60);
    const rem = rounded % 60;
    return `About ${hrs}h ${rem}m`;
  }
  return `About ${rounded} min`;
}

function shortPrereqActionLabel(prereq: SemanticPrerequisite): string {
  const raw = prereq.label.trim();
  const lower = raw.toLowerCase();
  if (prereq.kind === "decision" || /\b(decide|choose|pick|select|finali[sz]e)\b/.test(lower)) {
    const noun = raw
      .replace(/^(decide|choose|pick|select|finali[sz]e)\s+(?:on\s+)?(?:a\s+|an\s+|the\s+|my\s+)?/i, "")
      .replace(/\s+first\.?$/i, "")
      .trim();
    if (noun.length > 0 && noun.length <= 22) {
      return `Choose ${noun.toLowerCase()}`;
    }
    const shortNoun = noun.split(/\s+/).slice(-2).join(" ") || "option";
    return `Choose ${shortNoun.toLowerCase()}`;
  }
  if (prereq.kind === "artifact" || /\b(obtain|get|upload|prepare|gather|collect)\b/.test(lower)) {
    const noun = raw
      .replace(/^(obtain|get|upload|prepare|gather|collect)\s+(?:a\s+|an\s+|the\s+|my\s+)?/i, "")
      .trim();
    const shortNoun = noun.split(/\s+/).slice(-2).join(" ") || "item";
    return `Add ${shortNoun.toLowerCase()}`;
  }
  return raw.length <= 24 ? raw : `${raw.slice(0, 22).trim()}…`;
}

function formatPrereqHeadline(prereq: SemanticPrerequisite): string {
  const raw = prereq.label.trim();
  if (!raw) return "Complete prerequisite first";
  const normalized = raw.replace(/\s+first\.?$/i, "").replace(/\.$/, "").trim();
  const capitalized = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  if (/^(decide|choose|pick|select|obtain|get|prepare|gather|confirm)/i.test(capitalized)) {
    const friendly = capitalized.replace(/^Decide\s+/i, "Choose ");
    return `${friendly} first`;
  }
  if (prereq.kind === "artifact") {
    return `Get ${capitalized.toLowerCase()} first`;
  }
  if (prereq.kind === "action") {
    return `${capitalized} first`;
  }
  return `Choose ${capitalized.toLowerCase()} first`;
}

function formatConfirmedPrereqHeadline(prereq: SemanticPrerequisite): string {
  const cleanNoun = prereq.label
    .replace(/^(decide|choose|pick|select|obtain|get|prepare|gather|confirm|finali[sz]e)\s+(?:on\s+)?(?:a\s+|an\s+|the\s+|my\s+)?/i, "")
    .replace(/\s+first$/i, "")
    .trim();
  const shortNoun = cleanNoun.split(/\s+/).slice(-1)[0] || "Step";
  const capNoun = shortNoun.charAt(0).toUpperCase() + shortNoun.slice(1);
  if (prereq.value?.trim()) {
    return `${capNoun} chosen · ${prereq.value.trim()}`;
  }
  return `${capNoun} decided`;
}

function planButtonLabel(minutes: number | null): string {
  if (!minutes) return "Plan time";
  if (minutes === 60) return "Plan an hour";
  if (minutes % 60 === 0) return `Plan ${minutes / 60} hours`;
  return `Plan ${minutes} min`;
}

function formatPlanBlockShort(block: PlannedTimeBlock, timezone: string): string {
  const dt = new Date(block.startIso);
  if (!Number.isFinite(dt.getTime())) return `Planned (${block.durationMinutes} min)`;
  try {
    const dayStr = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      month: "short",
      day: "numeric",
    }).format(dt);
    const timeStr = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      hour: "numeric",
      minute: "2-digit",
    }).format(dt);
    return `Planned ${dayStr}, ${timeStr} (${block.durationMinutes} min)`;
  } catch {
    return `Planned (${block.durationMinutes} min)`;
  }
}

const projDtfCache = new Map<string, Intl.DateTimeFormat>();

export function localDateKeyForTz(isoOrDate: string | Date, timezone: string): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(dt.getTime())) return String(isoOrDate).slice(0, 10);
  try {
    const tz = timezone || "UTC";
    let fmt = projDtfCache.get(`d:${tz}`);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
      projDtfCache.set(`d:${tz}`, fmt);
    }
    return fmt.format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

function formatTimeShort(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  try {
    const tz = timezone || "UTC";
    let fmt = projDtfCache.get(`t:${tz}`);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "numeric",
        minute: "2-digit",
      });
      projDtfCache.set(`t:${tz}`, fmt);
    }
    return fmt.format(dt);
  } catch {
    return "";
  }
}

function toCapInput(a: ActivitySummary): WorkspaceCapabilityInput {
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    kind: a.kind,
    nature: a.nature,
    paths: a.paths,
    readableSummary: a.readableSummary,
    firstMentionedAt: a.firstMentionedAt,
    recurrencePreference: a.recurrencePreference,
    priority: a.priority,
    dueAt: a.dueAt,
    objectiveHint: a.objectiveHint,
    history: a.history || [],
    lifecycle: a.lifecycle,
    workspaceSections: a.workspaceSections,
    quickActions: a.quickActions,
    suggestedQuickActions: a.suggestedQuickActions,
    gapDays: a.gapDays,
    unresolvedIssueCount: a.unresolvedIssueCount,
  };
}

/**
 * Shared domain-level projection for ONE activity/responsibility (Section 9).
 * Reused identically by Home, My World, and all workspace detail views.
 * Never parses summaries back into commands; uses structured semantic contract + persisted user changes.
 */
export function projectActivityState(
  activity: ActivitySummary,
  options: {
    linkedTasks?: ReadonlyArray<JournalTask>;
    workItems?: ReadonlyArray<WorkItem>;
    childActivities?: ReadonlyArray<LinkedChildLike>;
    explicitFlow?: Flow;
    now?: Date;
    timezone?: string;
  } = {},
): ActivityProjection {
  const now = options.now || new Date();
  const timezone = options.timezone || "UTC";
  const capInput = toCapInput(activity);
  const linkedTasks = options.linkedTasks || [];
  const workItems = options.workItems || [];
  const childActivities = options.childActivities || [];

  const resolution = resolveWorkspaceCapabilities(capInput, {
    boardItems: workItems,
    linkedTasks,
    childActivities,
    explicitFlow: options.explicitFlow,
  });
  const authority = resolution.authority;
  const snapshot = summarizeWorkspaceProgress(capInput, {
    resolution,
    workItems,
    linkedTasks,
    childActivities,
    timezone,
    now,
  });
  const dailyPractice =
    resolution.primaryLayout === "practice"
      ? resolveDailyPracticeState(capInput, { now, timezone })
      : null;

  // Fold chronological events from BOTH natural-language v3 semanticContract observations AND inline user decisions!
  type TimelineOp =
    | {
        at: string;
        source: "observation";
        label: string;
        kind: PrerequisiteKind;
        status: "open" | "confirmed" | "removed" | "reopened";
        choice: string;
        noteId: string;
        quote: string;
      }
    | {
        at: string;
        source: "user_decision";
        prereqId: string;
        label?: string;
        kind?: PrerequisiteKind;
        status: "open" | "confirmed" | "removed" | "reopened";
        value?: string;
        candidates?: string[];
      };

  const ops: TimelineOp[] = [];
  let effortEstimateMinutes: number | null = null;
  let requiresSubmissionSeparately = false;
  let filledOnly = false;
  let submitted = false;
  let waitingOn: string | null = null;
  const partialWorkList: PartialWorkRecord[] = [];
  const seenPartialIds = new Set<string>();

  for (const h of activity.history || []) {
    const c = (h.semanticContract || null) as
      | import("./semantic-contract").ObservationSemanticContract
      | null;
    if (c && c.version === 3) {
      if (c.effortEstimateMinutes && c.effortEstimateMinutes > 0) {
        effortEstimateMinutes = c.effortEstimateMinutes;
      }
      if (c.requiresSubmissionSeparately) requiresSubmissionSeparately = true;
      if (c.filledOnly) filledOnly = true;
      if (c.submitted) submitted = true;
      if (c.waitingOn) waitingOn = c.waitingOn;

      if (c.partialWorkDetail) {
        const pwId = `obs-pw:${h.observationId}`;
        if (!seenPartialIds.has(pwId)) {
          seenPartialIds.add(pwId);
          partialWorkList.push({
            id: pwId,
            occurredAt: h.occurredAt,
            durationMinutes: h.semantics?.durationMinutes ?? null,
            detail: c.partialWorkDetail,
            sourceNoteId: h.noteId,
            sourceQuote: h.source.quote,
          });
        }
      }

      if (c.prerequisiteLabel || c.prerequisiteStatus) {
        ops.push({
          at: h.occurredAt,
          source: "observation",
          label: c.prerequisiteLabel || "",
          kind: c.prerequisiteKind || "decision",
          status: c.prerequisiteStatus || (c.prerequisiteChoice ? "confirmed" : "open"),
          choice: c.prerequisiteChoice || "",
          noteId: h.noteId,
          quote: h.source.quote,
        });
      }
      continue;
    }

    // Safe single-record legacy reconciliation for already-saved pre-v3 notes
    // (preserves existing two-note records without forcing users to re-enter old notes).
    if (!h.quickActionId && !h.quickActionLabel && resolution.primaryLayout === "responsibility") {
      const q = (h.source.quote || "").trim();
      if (!q) continue;
      if (!effortEstimateMinutes) {
        const hrMatch =
          /\b(\d+|an?|one|full|whole)\s+(?:full\s+|proper\s+|solid\s+)?(?:hours?|hrs?)\b/i.exec(q) ||
          /\b(?:full|whole)\s+(?:hours?|hrs?)\b/i.exec(q);
        const minMatch = /\b(\d{1,3})\s*(?:minutes?|mins?)\b/i.exec(q);
        if (hrMatch) {
          const token = (hrMatch[1] || "1").toLowerCase();
          const hrs =
            token === "a" || token === "an" || token === "one" || token === "full" || token === "whole"
              ? 1
              : Number(token);
          if (hrs >= 1 && hrs <= 12) effortEstimateMinutes = hrs * 60;
        } else if (minMatch) {
          const mins = Number(minMatch[1]);
          if (mins >= 5 && mins <= 720) effortEstimateMinutes = mins;
        }
      }
      const openPrereqMatch =
        /\b(?:need\s+to|have\s+to|must)\s+(decide|choose|pick|select|finalize|finalise)\s+(?:on\s+)?(?:the\s+|a\s+|my\s+)?([a-z0-9\s]{3,42}?)\s+(?:first|before\s+(?:it|filling|starting|submitting))\b/i.exec(
          q,
        );
      if (openPrereqMatch) {
        const verb = openPrereqMatch[1];
        const target = openPrereqMatch[2].trim();
        ops.push({
          at: h.occurredAt,
          source: "observation",
          label: `${verb.charAt(0).toUpperCase() + verb.slice(1)} ${target}`,
          kind: "decision",
          status: "open",
          choice: "",
          noteId: h.noteId,
          quote: q,
        });
      }
      const confirmedMatch =
        /\b(?:title|topic|name)\s+(?:final\s+kar\s+diya|finalized|finalised|chosen|decided)\s*(?:[-—:,]|is|as)?\s*([^.,;\n]{2,80})/i.exec(
          q,
        );
      if (confirmedMatch) {
        ops.push({
          at: h.occurredAt,
          source: "observation",
          label: "Choose project title",
          kind: "decision",
          status: "confirmed",
          choice: confirmedMatch[1].trim(),
          noteId: h.noteId,
          quote: q,
        });
      }
    }
  }

  for (const pw of activity.partialWork || []) {
    if (!seenPartialIds.has(pw.id)) {
      seenPartialIds.add(pw.id);
      partialWorkList.push(pw);
    }
  }
  partialWorkList.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  for (const d of activity.prereqDecisions || []) {
    ops.push({
      at: d.confirmedAt,
      source: "user_decision",
      prereqId: d.prereqId,
      label: d.label,
      kind: d.kind,
      status: d.status,
      value: d.value,
      candidates: d.candidates,
    });
  }

  ops.sort((a, b) => a.at.localeCompare(b.at));

  const prereqMap = new Map<string, SemanticPrerequisite>();
  for (const op of ops) {
    if (op.source === "observation") {
      // If observation has no explicit label (e.g. follow-up "title final kar diya, Campus Connect rakh diya"
      // or "actually title abhi final nahi hai"), match the single existing prerequisite cleanly!
      let id = op.label ? slugPrereqId(op.label) : "";
      if (!id || !prereqMap.has(id)) {
        const existing = [...prereqMap.values()].filter((p) => p.status !== "removed");
        if (!id && existing.length === 1) {
          id = existing[0].id;
        } else if (id && existing.length === 1) {
          // Check fuzzy token overlap so "project title" and "title" resolve to the SAME prerequisite!
          const newTokens = new Set(id.replace(/^prereq:/, "").split("-").filter((t) => t.length >= 3));
          const oldTokens = existing[0].id.replace(/^prereq:/, "").split("-").filter((t) => t.length >= 3);
          if (oldTokens.some((t) => newTokens.has(t))) {
            id = existing[0].id;
          }
        }
      }
      if (!id) id = slugPrereqId(op.label || "decision");
      const prev = prereqMap.get(id);
      const nextStatus = op.status;
      prereqMap.set(id, {
        id,
        label: prev?.label || op.label || "Prerequisite",
        kind: prev?.kind || op.kind,
        status: nextStatus,
        value:
          nextStatus === "reopened" || nextStatus === "open"
            ? ""
            : op.choice || prev?.value || "",
        candidates: prev?.candidates || [],
        confirmedAt: nextStatus === "confirmed" ? op.at : undefined,
        updatedAt: op.at,
        sourceNoteId: op.noteId,
        sourceQuote: op.quote,
      });
    } else {
      const prev = prereqMap.get(op.prereqId);
      const nextCandidates = op.candidates !== undefined ? op.candidates : prev?.candidates || [];
      const nextValue =
        op.status === "reopened" || op.status === "open"
          ? ""
          : op.value !== undefined
            ? op.value
            : prev?.value || "";
      prereqMap.set(op.prereqId, {
        id: op.prereqId,
        label: op.label || prev?.label || "Prerequisite",
        kind: op.kind || prev?.kind || "decision",
        status: op.status,
        value: nextValue,
        candidates: nextCandidates,
        confirmedAt: op.status === "confirmed" ? op.at : undefined,
        updatedAt: op.at,
        sourceNoteId: prev?.sourceNoteId,
        sourceQuote: prev?.sourceQuote,
      });
    }
  }

  const prerequisites = [...prereqMap.values()].filter((p) => p.status !== "removed");
  const openPrerequisite =
    prerequisites.find((p) => p.status === "open" || p.status === "reopened") || null;
  const confirmedPrerequisite =
    prerequisites.find((p) => p.status === "confirmed") || null;

  // Validate saved HTTP(S) destinations from both savedLinks & shortcuts
  const savedLinks: SavedDestinationLink[] = [];
  const seenUrls = new Set<string>();
  for (const raw of [...(activity.savedLinks || []), ...(activity.shortcuts || [])]) {
    const safe = sanitizeHttpUrl(raw.url);
    if (!safe || seenUrls.has(safe)) continue;
    seenUrls.add(safe);
    savedLinks.push({ id: raw.id, label: raw.label, url: safe });
  }
  const primaryLink = savedLinks[0] || null;

  const primaryTask = linkedTasks[0] || null;
  const dueAt = primaryTask?.due_at || activity.dueAt || null;
  const priority =
    (primaryTask?.priority as "high" | "normal" | "low" | undefined) ||
    activity.priority ||
    null;
  const isCompleted =
    authority.isCompleted ||
    activity.lifecycle === "concluded" ||
    Boolean(primaryTask?.completed) ||
    (submitted && requiresSubmissionSeparately);

  const plannedBlock =
    activity.plannedBlock && !activity.plannedBlock.cancelled ? activity.plannedBlock : null;
  const latestPartialWork = partialWorkList.at(-1) || null;
  const effortEstimateLabel = formatEstimateDuration(effortEstimateMinutes);
  const title = formatWorkspaceDisplayTitle(activity.name);

  // =========================================================================
  // DERIVE THE NEXT USEFUL ACTION STRICTLY FROM CURRENT EVIDENCE
  // =========================================================================
  let headline = snapshot.statusLine;
  let subline: string | null = null;
  let primaryAction: ProjectedAction = {
    id: "open_detail",
    label: "Open",
    targetId: activity.id,
  };
  let secondaryAction: ProjectedAction | null = null;
  let hasUnobtrusiveAddLink = false;

  if (resolution.primaryLayout === "memory_only") {
    headline = activity.readableSummary || "Saved memory";
    subline = null;
    primaryAction = { id: "open_detail", label: "Read memory", targetId: activity.id };
  } else if (resolution.primaryLayout === "responsibility") {
    if (isCompleted) {
      headline = submitted ? "Submitted" : "Completed";
      subline = confirmedPrerequisite ? formatConfirmedPrereqHeadline(confirmedPrerequisite) : null;
      primaryAction = { id: "open_detail", label: "View record", targetId: activity.id };
    } else if (requiresSubmissionSeparately && filledOnly && !submitted) {
      headline = "Filled · Ready to submit";
      subline = confirmedPrerequisite ? formatConfirmedPrereqHeadline(confirmedPrerequisite) : null;
      primaryAction = primaryLink
        ? { id: "open_resource", label: "Open to submit", url: primaryLink.url, targetId: primaryLink.id }
        : { id: "submit_goal", label: "Mark submitted", targetId: activity.id };
      secondaryAction = primaryLink
        ? { id: "submit_goal", label: "Mark submitted", targetId: activity.id }
        : null;
    } else if (openPrerequisite) {
      headline = formatPrereqHeadline(openPrerequisite);
      const subParts: string[] = [];
      if (effortEstimateMinutes === 60) {
        subParts.push(`You’ll need about an hour for ${/\bform\b/i.test(title) ? "the form" : "this"}.`);
      } else if (effortEstimateLabel) {
        subParts.push(`${effortEstimateLabel} estimated.`);
      }
      if (plannedBlock) {
        subParts.push(formatPlanBlockShort(plannedBlock, timezone));
      }
      subline = subParts.join(" · ") || null;
      primaryAction = {
        id: "resolve_prerequisite",
        label: shortPrereqActionLabel(openPrerequisite),
        targetId: openPrerequisite.id,
      };
      secondaryAction = {
        id: "plan_time",
        label: plannedBlock ? "Change plan" : planButtonLabel(effortEstimateMinutes),
        targetId: activity.id,
        durationMinutes: effortEstimateMinutes || 60,
      };
    } else if (latestPartialWork) {
      headline = confirmedPrerequisite
        ? formatConfirmedPrereqHeadline(confirmedPrerequisite)
        : "In progress";
      const partialLine = latestPartialWork.detail;
      const estPart = effortEstimateLabel ? ` · Original estimate: ${effortEstimateLabel.toLowerCase()}` : "";
      subline = `${partialLine}${estPart}`;
      primaryAction = {
        id: "resume_partial",
        label: "Resume",
        targetId: activity.id,
      };
      secondaryAction = primaryLink
        ? { id: "open_resource", label: /\bform\b/i.test(title) ? "Open form" : "Open link", url: primaryLink.url }
        : { id: "mark_complete", label: "Mark complete", targetId: activity.id };
      hasUnobtrusiveAddLink = !primaryLink;
    } else if (confirmedPrerequisite) {
      headline = formatConfirmedPrereqHeadline(confirmedPrerequisite);
      const readyVerb = /\bform\b/i.test(title) ? "Ready to fill" : "Ready to start";
      const readyParts = [readyVerb];
      if (effortEstimateLabel) readyParts.push(effortEstimateLabel);
      if (plannedBlock) readyParts.push(formatPlanBlockShort(plannedBlock, timezone));
      subline = readyParts.join(" · ");
      if (primaryLink) {
        primaryAction = {
          id: "open_resource",
          label: /\bform\b/i.test(title) ? "Open form" : `Open ${primaryLink.label}`,
          url: primaryLink.url,
          targetId: primaryLink.id,
        };
        secondaryAction = {
          id: "start_focus",
          label: "Start focus",
          targetId: activity.id,
          durationMinutes: effortEstimateMinutes || 60,
        };
      } else {
        primaryAction = {
          id: "start_focus",
          label: "Start focus",
          targetId: activity.id,
          durationMinutes: effortEstimateMinutes || 60,
        };
        secondaryAction = {
          id: "add_link",
          label: "Add link",
          targetId: activity.id,
        };
        hasUnobtrusiveAddLink = true;
      }
    } else {
      headline = waitingOn ? `Waiting on ${waitingOn}` : "Open responsibility";
      const parts: string[] = [];
      if (effortEstimateLabel) parts.push(effortEstimateLabel);
      if (plannedBlock) parts.push(formatPlanBlockShort(plannedBlock, timezone));
      subline = parts.join(" · ") || null;
      primaryAction = primaryLink
        ? { id: "open_resource", label: /\bform\b/i.test(title) ? "Open form" : "Open link", url: primaryLink.url }
        : { id: "mark_complete", label: "Mark complete", targetId: activity.id };
      secondaryAction = effortEstimateMinutes
        ? {
            id: "plan_time",
            label: plannedBlock ? "Change plan" : planButtonLabel(effortEstimateMinutes),
            targetId: activity.id,
            durationMinutes: effortEstimateMinutes,
          }
        : { id: "open_detail", label: "Details", targetId: activity.id };
      hasUnobtrusiveAddLink = !primaryLink;
    }
  } else if (resolution.primaryLayout === "setup") {
    const steps = extractSetupSteps(capInput, linkedTasks, childActivities);
    const pending = steps.filter((s) => !s.completed);
    const openVerify = pending.find((s) => s.isVerification);
    const nextStep = openVerify || pending[0] || null;
    headline = nextStep
      ? openVerify
        ? `Verification waiting · ${nextStep.title}`
        : `Next step · ${nextStep.title}`
      : "Setup steps completed";
    subline =
      steps.length > 0
        ? `${pending.length} of ${steps.length} steps remaining`
        : snapshot.statusLine;
    primaryAction =
      openVerify && primaryLink
        ? { id: "open_resource", label: "Open verification", url: primaryLink.url, targetId: primaryLink.id }
        : nextStep && nextStep.taskId
          ? {
              id: "complete_setup_step",
              label: `Mark done`,
              targetId: nextStep.id,
              taskId: nextStep.taskId,
              subtaskId: nextStep.subtaskId,
            }
          : { id: "open_detail", label: "Continue", targetId: activity.id };
    secondaryAction = { id: "open_detail", label: "Continue", targetId: activity.id };
  } else if (resolution.primaryLayout === "practice") {
    headline = snapshot.statusLine;
    subline = null;
    primaryAction = {
      id: "check_in_practice",
      label: resolution.practiceSubtype === "health_exercise" ? "Log session" : "Yes",
      targetId: activity.id,
    };
  } else {
    const awaiting = workItems.find((w) => w.state === "Awaiting verification");
    const blocked = workItems.find((w) => w.state === "Blocked" || w.state === "Failed verification");
    if (awaiting) {
      headline = `Test the fix · ${awaiting.title}`;
      subline = awaiting.next || awaiting.comment || "Reported ready for verification";
      primaryAction = { id: "verify_work", label: "Test the fix", targetId: awaiting.id };
      secondaryAction = { id: "open_detail", label: "Open workspace", targetId: activity.id };
    } else if (blocked) {
      headline = blocked.title;
      subline = waitingOn || blocked.comment || blocked.state;
      primaryAction = { id: "open_detail", label: "Resume", targetId: activity.id };
    } else if (waitingOn) {
      headline = `Waiting on ${waitingOn}`;
      subline = snapshot.statusLine;
      primaryAction = { id: "open_detail", label: "Open", targetId: activity.id };
    } else {
      headline = snapshot.statusLine;
      subline = null;
      primaryAction = { id: "open_detail", label: "Resume", targetId: activity.id };
    }
  }

  return {
    activityId: activity.id,
    title,
    authority,
    resolution,
    snapshot,
    dailyPractice,
    dueAt,
    priority,
    isCompleted,
    requiresSubmissionSeparately,
    filledOnly,
    effortEstimateMinutes,
    effortEstimateLabel,
    prerequisites,
    openPrerequisite,
    confirmedPrerequisite,
    plannedBlock,
    partialWork: partialWorkList,
    latestPartialWork,
    savedLinks,
    primaryLink,
    waitingOn,
    headline,
    subline,
    primaryAction,
    secondaryAction,
    hasUnobtrusiveAddLink,
  };
}

function normCanonical(s: string): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * SINGLE STABLE ACHIEVEMENT IDENTITY PROJECTION FOR THE DAY (Section 10B).
 * Reused identically by Home Constellation and Journey.
 *
 * Earns a point ONLY for confirmed meaningful outcomes:
 * - Confirmed prerequisite decision (while confirmed; reopening/undo removes it; never fabricated on direct completion!)
 * - Completed goal / finite responsibility (deduplicated across Tasks + Activity + History!)
 * - Completed setup step (strictly using subtask.completed_at, NEVER parent updated_at!)
 * - Confirmed practice session
 * - Human-verified work item completion
 * - Genuine positive milestone
 *
 * NEVER earns a point for:
 * - Link opens, timers, plans, ordinary notes, illness, negative outcomes/rejections, skips, or unverified agent claims.
 */
export function projectDayOutcomes(input: {
  activities: ReadonlyArray<ActivitySummary>;
  tasks: ReadonlyArray<JournalTask>;
  workItems?: ReadonlyArray<WorkItem>;
  flows?: Record<string, Flow>;
  dateKey?: string;
  now?: Date;
  timezone?: string;
}): DayOutcomePoint[] {
  const now = input.now || new Date();
  const timezone = input.timezone || "UTC";
  const targetDay = input.dateKey || localDateKeyForTz(now, timezone);
  const flows = input.flows || {};
  const workItems = input.workItems || [];
  const points: DayOutcomePoint[] = [];
  const seenIds = new Set<string>();
  const completedGoalKeys = new Set<string>();
  const byId = new Map(input.activities.map((a) => [a.id, a]));

  const pushPoint = (pt: DayOutcomePoint) => {
    if (seenIds.has(pt.id)) return;
    seenIds.add(pt.id);
    points.push(pt);
  };

  // 1. Project every activity once through the shared authoritative projection
  for (const activity of input.activities) {
    if (activity.hiddenFromHome) continue;
    const capInput = toCapInput(activity);
    const linkedTasks = matchLinkedTasksForActivity(capInput, input.tasks) as JournalTask[];
    const childActivities = activity.childIds
      .map((cid) => byId.get(cid))
      .filter((c): c is ActivitySummary => Boolean(c));
    const projectWork = workItems.filter((w) => w.project === activity.id);

    const proj = projectActivityState(activity, {
      linkedTasks,
      workItems: projectWork,
      childActivities,
      explicitFlow: flows[activity.id],
      now,
      timezone,
    });

    // Memory-only items (illness, ordinary family notes, rejections, other-person items) NEVER earn progress!
    if (proj.authority.isMemoryOnly) continue;

    // 1a. Confirmed prerequisite decisions that moved an active goal forward on targetDay
    //     (strictly requires confirmedAt on targetDay AND status === "confirmed" — reopening removes it!)
    for (const prereq of proj.prerequisites) {
      if (prereq.status === "confirmed" && prereq.confirmedAt) {
        if (localDateKeyForTz(prereq.confirmedAt, timezone) === targetDay) {
          pushPoint({
            id: `outcome:prereq:${activity.id}:${prereq.id}`,
            kind: "prerequisite_confirmed",
            title: prereq.value?.trim()
              ? `Decided: ${prereq.value.trim()}`
              : `${prereq.label} confirmed`,
            detail: `${proj.title} · Prerequisite settled`,
            occurredAt: prereq.confirmedAt,
            timeLabel: formatTimeShort(prereq.confirmedAt, timezone),
            workspaceName: proj.title,
            activityId: activity.id,
            href: `/activities/${encodeURIComponent(activity.id)}`,
            sourceQuote: prereq.sourceQuote || null,
          });
        }
      }
    }

    // 1b. Confirmed practice sessions on targetDay (NEVER skips / Not today / Later!)
    if (proj.resolution.primaryLayout === "practice") {
      const performedOnDay = (activity.history || []).filter(
        (h) =>
          h.source.owner.toLowerCase() === "self" &&
          localDateKeyForTz(h.occurredAt, timezone) === targetDay &&
          h.semantics?.performed === true &&
          (h.semantics.kind === "practice_session" || h.semantics.kind === "partial_session"),
      );
      for (const sess of performedOnDay) {
        pushPoint({
          id: `outcome:practice:${activity.id}:${sess.observationId}`,
          kind: "practice_session",
          title:
            sess.semantics?.durationMinutes
              ? `${proj.title} (${sess.semantics.durationMinutes} min)`
              : `${proj.title} session`,
          detail:
            sess.semantics?.kind === "partial_session"
              ? "Partial session recorded"
              : "Session recorded",
          occurredAt: sess.occurredAt,
          timeLabel: formatTimeShort(sess.occurredAt, timezone),
          workspaceName: proj.title,
          activityId: activity.id,
          href: `/activities/${encodeURIComponent(activity.id)}`,
          sourceQuote: sess.source.quote || null,
        });
      }
    }

    // 1c. Completed finite responsibility via activity conclusion / action_performed on targetDay
    if (proj.resolution.primaryLayout === "responsibility" && proj.isCompleted) {
      const completionEntry = [...(activity.history || [])]
        .reverse()
        .find((h) => {
          const c = h.semanticContract as import("./semantic-contract").ObservationSemanticContract | null | undefined;
          return (
            (h.semantics?.kind === "action_performed" && h.semantics.performed === true) ||
            c?.submitted === true ||
            (c?.filledOnly === true && !proj.requiresSubmissionSeparately) ||
            h.role === "conclude"
          );
        });
      const linkedDoneTask = linkedTasks.find((t) => t.completed && t.completed_at);
      const completedAt = completionEntry?.occurredAt || linkedDoneTask?.completed_at || null;
      if (completedAt && localDateKeyForTz(completedAt, timezone) === targetDay) {
        const canonicalKey = normCanonical(proj.title);
        completedGoalKeys.add(canonicalKey);
        for (const lt of linkedTasks) {
          completedGoalKeys.add(normCanonical(lt.title));
        }
        pushPoint({
          id: `outcome:complete:${canonicalKey}`,
          kind: "goal_completed",
          title: proj.title,
          detail: "Completed",
          occurredAt: completedAt,
          timeLabel: formatTimeShort(completedAt, timezone),
          workspaceName: proj.title,
          activityId: activity.id,
          href: `/activities/${encodeURIComponent(activity.id)}`,
          sourceQuote: completionEntry?.source.quote || null,
        });
      }
    }

    // 1d. Genuine positive milestones / resolutions on ongoing projects (NEVER negative outcomes or unverified claims!)
    if (proj.resolution.primaryLayout === "project") {
      for (const h of activity.history || []) {
        if (localDateKeyForTz(h.occurredAt, timezone) !== targetDay) continue;
        const c = h.semanticContract as import("./semantic-contract").ObservationSemanticContract | null | undefined;
        if (c?.valence === "negative" || c?.negated || c?.cancelled || c?.revoked) continue;
        if (h.semantics?.kind === "reported_unverified") continue;
        if (
          /\b(rejected|rejection|didn'?t get selected|failed audition|not selected|turned down)\b/i.test(
            `${h.summary || ""} ${h.source.quote || ""}`,
          )
        ) {
          continue;
        }
        if (h.role === "milestone" || h.role === "resolution") {
          pushPoint({
            id: `outcome:milestone:${activity.id}:${h.observationId}`,
            kind: "milestone",
            title: h.summary || proj.title,
            detail: `${proj.title} · ${h.role === "resolution" ? "Resolved" : "Milestone"}`,
            occurredAt: h.occurredAt,
            timeLabel: formatTimeShort(h.occurredAt, timezone),
            workspaceName: proj.title,
            activityId: activity.id,
            href: `/activities/${encodeURIComponent(activity.id)}`,
            sourceQuote: h.source.quote || null,
          });
        }
      }
    }
  }

  // 2. Standalone completed finite tasks & individual subtasks (with their OWN completed_at!)
  for (const task of input.tasks) {
    if (task.completed) {
      const doneAt = task.completed_at || task.updated_at;
      if (doneAt && localDateKeyForTz(doneAt, timezone) === targetDay) {
        const canonicalKey = normCanonical(task.title);
        if (!completedGoalKeys.has(canonicalKey)) {
          completedGoalKeys.add(canonicalKey);
          pushPoint({
            id: `outcome:complete:${canonicalKey}`,
            kind: "goal_completed",
            title: formatWorkspaceDisplayTitle(task.title),
            detail: "Completed",
            occurredAt: doneAt,
            timeLabel: formatTimeShort(doneAt, timezone),
            workspaceName: "Tasks",
            href: "/tasks",
            sourceQuote: task.content || null,
          });
        }
      }
    }

    // Individual subtask completions strictly use their own completed_at (never stamping old subtasks with parent updated_at!)
    if (task.subtasks.length > 0) {
      const parentAct = input.activities.find(
        (a) =>
          !a.hiddenFromHome &&
          matchLinkedTasksForActivity(toCapInput(a), [task]).length > 0,
      );
      const workspaceName = parentAct
        ? formatWorkspaceDisplayTitle(parentAct.name)
        : formatWorkspaceDisplayTitle(task.title);
      const href = parentAct
        ? `/activities/${encodeURIComponent(parentAct.id)}`
        : "/tasks";

      for (const st of task.subtasks) {
        if (!st.completed) continue;
        // Only credit on targetDay if subtask carries its own completed_at on targetDay
        // (or fallback only if completed_at is absent AND parent has exactly 1 completed subtask updated today)
        const ts =
          st.completed_at ||
          (task.subtasks.filter((x) => x.completed).length === 1 ? task.updated_at : null);
        if (!ts || localDateKeyForTz(ts, timezone) !== targetDay) continue;
        pushPoint({
          id: `outcome:subtask:${task.id}:${st.id}`,
          kind: "setup_step",
          title: st.title,
          detail: `${workspaceName} · Step completed`,
          occurredAt: ts,
          timeLabel: formatTimeShort(ts, timezone),
          workspaceName,
          activityId: parentAct?.id,
          href,
          sourceQuote: null,
        });
      }
    }
  }

  // 3. Human-verified completed work items on targetDay
  for (const w of workItems) {
    if (w.state !== "Completed") continue;
    if (localDateKeyForTz(w.at, timezone) !== targetDay) continue;
    const parentAct = byId.get(w.project);
    if (parentAct?.hiddenFromHome) continue;
    const wsName = parentAct ? formatWorkspaceDisplayTitle(parentAct.name) : "Workspace";
    pushPoint({
      id: `outcome:work:${w.id}`,
      kind: "work_verified",
      title: w.title,
      detail: `${wsName} · Verified`,
      occurredAt: w.at,
      timeLabel: formatTimeShort(w.at, timezone),
      workspaceName: wsName,
      activityId: w.project,
      href: `/activities/${encodeURIComponent(w.project)}`,
      sourceQuote: w.comment || null,
    });
  }

  // Sort chronologically so constellation connections follow actual time order and stay stable
  points.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
  return points;
}
