import type { ActivityEventRole, Fact } from "./universe";
import type {
  OutlineIconId,
  WorkspaceCoverTheme,
  WorkspaceIconMode,
} from "./workspace-identity";

export type QuickActionBehavior =
  | "interaction"
  | "count_increment"
  | "state_transition"
  | "observation"
  | "issue"
  | "milestone"
  | "outcome"
  | "decision"
  | "confirmation";

export const QUICK_ACTION_BEHAVIORS = new Set<QuickActionBehavior>([
  "interaction",
  "count_increment",
  "state_transition",
  "observation",
  "issue",
  "milestone",
  "outcome",
  "decision",
  "confirmation",
]);

export type ActivityQuickAction = {
  id: string;
  label: string;
  behavior: QuickActionBehavior;
  nextState?: string;
  setsVerificationPending?: boolean;
  clearsVerificationPending?: boolean;
  incrementCounter?: boolean;
  requestOptionalNote?: boolean;
  createFollowUp?: boolean;
};

export type ActivityShortcut = {
  id: string;
  label: string;
  url: string;
};

export type ActivityMeta = {
  icon?: string;
  iconMode?: WorkspaceIconMode;
  outlineIcon?: OutlineIconId;
  coverTheme?: WorkspaceCoverTheme;
  color?: string;
  shortcuts?: ActivityShortcut[];
};

function slugId(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "action"
  );
}

/**
 * Infers sensible structured behavior from a plain button label (backwards-compatible with legacy string[]).
 */
export function inferQuickActionFromLabel(label: string): ActivityQuickAction {
  const clean = label.trim().slice(0, 48);
  const lower = clean.toLowerCase();
  const id = slugId(clean);

  if (/\b(awaiting verification|verification pending|needs? testing|testing pending)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "state_transition",
      nextState: "awaiting verification",
      setsVerificationPending: true,
    };
  }
  if (/\b(tested successfully|verified|confirmed working|passed test|mark tested)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "confirmation",
      nextState: "verified",
      clearsVerificationPending: true,
    };
  }
  if (/\b(issue|bug|broken|error|problem|failed|stuck)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "issue",
      requestOptionalNote: true,
    };
  }
  if (/\b(no trade|decision|decided|switched|chose|pass)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "decision",
    };
  }
  if (/\b(applied|application|submitted)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "count_increment",
      incrementCounter: true,
      requestOptionalNote: true,
    };
  }
  if (/\b(response|interview|offer|rejected|outcome|result)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "outcome",
      requestOptionalNote: true,
    };
  }
  if (/\b(lesson completed|milestone|shipped|launched|finished|completed)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "milestone",
    };
  }
  if (/\b(checked|portfolio checked|practiced|reviewed|checked in)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "interaction",
      incrementCounter: true,
    };
  }
  if (/\b(observation|opportunity|resource|learned|insight|research)\b/.test(lower)) {
    return {
      id,
      label: clean,
      behavior: "observation",
      requestOptionalNote: true,
    };
  }
  return {
    id,
    label: clean,
    behavior: "interaction",
  };
}

export function normalizeQuickAction(raw: unknown): ActivityQuickAction | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 48) return null;
    return inferQuickActionFromLabel(trimmed);
  }
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 48) : "";
  if (!label) return null;
  const base = inferQuickActionFromLabel(label);
  const behavior =
    typeof obj.behavior === "string" && QUICK_ACTION_BEHAVIORS.has(obj.behavior as QuickActionBehavior)
      ? (obj.behavior as QuickActionBehavior)
      : base.behavior;
  return {
    id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : base.id,
    label,
    behavior,
    ...(typeof obj.nextState === "string" && obj.nextState.trim()
      ? { nextState: obj.nextState.trim().slice(0, 60) }
      : base.nextState
        ? { nextState: base.nextState }
        : {}),
    ...(typeof obj.setsVerificationPending === "boolean"
      ? { setsVerificationPending: obj.setsVerificationPending }
      : base.setsVerificationPending
        ? { setsVerificationPending: true }
        : {}),
    ...(typeof obj.clearsVerificationPending === "boolean"
      ? { clearsVerificationPending: obj.clearsVerificationPending }
      : base.clearsVerificationPending
        ? { clearsVerificationPending: true }
        : {}),
    ...(typeof obj.incrementCounter === "boolean"
      ? { incrementCounter: obj.incrementCounter }
      : base.incrementCounter
        ? { incrementCounter: true }
        : {}),
    ...(typeof obj.requestOptionalNote === "boolean"
      ? { requestOptionalNote: obj.requestOptionalNote }
      : base.requestOptionalNote
        ? { requestOptionalNote: true }
        : {}),
    ...(typeof obj.createFollowUp === "boolean"
      ? { createFollowUp: obj.createFollowUp }
      : {}),
  };
}

/**
 * Deterministic natural-language custom action parser (Part 8).
 * Example: "Every time I press this button, record that I checked my portfolio."
 * -> { label: "Portfolio checked", behavior: "interaction", incrementCounter: true }
 */
export function parseNaturalQuickAction(sentence: string): ActivityQuickAction {
  const cleaned = sentence.replace(/\s+/g, " ").trim();
  const lower = cleaned.toLowerCase();

  // Strip boilerplate prefixes like "Every time I press this button, record that I ..."
  const stripped = cleaned
    .replace(
      /^(every\s+time\s+i\s+(press|tap|click)\s+(this\s+)?(button|action)[,:]?\s*)/i,
      "",
    )
    .replace(/^(record|log|track|mark|note)\s+(that\s+)?(i\s+)?/i, "")
    .replace(/\s+and\s+(ask|prompt|request)\s+(for\s+)?(an?\s+)?(optional\s+)?(note|details?|company).*$/i, "")
    .replace(/\s+and\s+(create|add|set)\s+(a\s+)?follow[\s-]?up.*$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();

  // Derive a crisp, short button label
  let label = stripped;
  if (/^checked\s+(my\s+)?portfolio$/i.test(stripped)) {
    label = "Portfolio checked";
  } else if (/^applied\b/i.test(stripped)) {
    label = "Applied";
  } else if (/^practiced\b/i.test(stripped)) {
    label = "Practiced";
  } else if (/^no\s+trade\b/i.test(stripped) || /\bdecided\s+no\s+trade\b/i.test(lower)) {
    label = "No trade";
  } else if (/\bawaiting\s+verification\b|\btesting\s+pending\b|\bneeds?\s+verification\b/i.test(lower)) {
    label = "Awaiting verification";
  } else if (/\btested\s+successfully\b|\bverified\b/i.test(lower)) {
    label = "Tested successfully";
  } else if (/\blesson\s+completed\b|\bcompleted\s+(a\s+)?lesson\b/i.test(lower)) {
    label = "Lesson completed";
  } else if (label.length > 36) {
    label = label.split(/\s+/).slice(0, 4).join(" ");
  }
  label = label ? label.charAt(0).toUpperCase() + label.slice(1) : "Quick update";

  const inferred = inferQuickActionFromLabel(label);
  const requestOptionalNote =
    inferred.requestOptionalNote ||
    /\b(ask|prompt|request)\b.*\b(note|details?|company|position|url)\b/i.test(lower);
  const createFollowUp = /\b(follow[\s-]?up|remind|revisit)\b/i.test(lower);
  const incrementCounter =
    inferred.incrementCounter || /\b(count|increment|times|each time|every time)\b/i.test(lower);

  return {
    ...inferred,
    id: slugId(label),
    label: label.slice(0, 48),
    ...(incrementCounter ? { incrementCounter: true } : {}),
    ...(requestOptionalNote ? { requestOptionalNote: true } : {}),
    ...(createFollowUp ? { createFollowUp: true } : {}),
  };
}

/** Plain-English preview explaining exactly what pressing an action does (Part 8). */
export function describeQuickAction(action: ActivityQuickAction): string {
  const parts: string[] = [];
  switch (action.behavior) {
    case "interaction":
      parts.push("Records an interaction with a timestamp");
      break;
    case "count_increment":
      parts.push("Logs an entry and increments today's count");
      break;
    case "state_transition":
      parts.push(
        action.setsVerificationPending
          ? "Marks verification pending (surfaces in Needs Your Attention)"
          : `Updates state${action.nextState ? ` to “${action.nextState}”` : ""}`,
      );
      break;
    case "confirmation":
      parts.push(
        action.clearsVerificationPending
          ? "Confirms verification and clears pending verification (keeps unrelated issues open)"
          : "Records confirmation",
      );
      break;
    case "issue":
      parts.push("Logs an open issue");
      break;
    case "milestone":
      parts.push("Records a milestone");
      break;
    case "outcome":
      parts.push("Records a concrete outcome");
      break;
    case "decision":
      parts.push("Records a decision (neither failure nor achievement)");
      break;
    case "observation":
      parts.push("Logs an observation");
      break;
  }
  if (action.incrementCounter && action.behavior !== "count_increment") {
    parts.push("counts same-day repeats");
  }
  if (action.requestOptionalNote) {
    parts.push("offers optional details");
  }
  if (action.createFollowUp) {
    parts.push("adds a follow-up");
  }
  return parts.join(" · ") + ".";
}

/**
 * Deterministically builds a Fact from a 1-tap quick action press — ZERO LLM calls needed!
 */
export type PracticeCheckInState =
  | "completed"
  | "partial"
  | "intentional_rest"
  | "not_done"
  | "later";

export function buildQuickActionFact(params: {
  activityName: string;
  activityKind: string;
  activityPaths: string[][];
  action: ActivityQuickAction;
  optionalNote?: string;
  count?: number;
  durationMinutes?: number | null;
  isRestDay?: boolean;
  checkInState?: PracticeCheckInState;
  skipReason?: string;
  practiceType?: string;
}): Fact & {
  quickActionId?: string;
  quickActionLabel?: string;
  resolvesVerificationOnly?: boolean;
} {
  const { activityName, activityKind, activityPaths, action, optionalNote, isRestDay, checkInState } = params;
  const durationMinutes =
    typeof params.durationMinutes === "number" &&
    Number.isFinite(params.durationMinutes) &&
    params.durationMinutes >= 1 &&
    params.durationMinutes <= 600
      ? Math.round(params.durationMinutes)
      : null;
  const practiceType = (params.practiceType || "").trim().slice(0, 60);
  const skipReason = (params.skipReason || "").trim().slice(0, 60);
  const count = action.incrementCounter
    ? Math.max(1, Math.min(100, Math.floor(params.count || 1)))
    : 1;
  const note = (optionalNote || "").trim().slice(0, 240);
  const countText = count > 1 ? ` ${count} times` : "";
  const durationText = durationMinutes ? ` (${durationMinutes} min)` : "";
  const typeText = practiceType ? ` · ${practiceType}` : "";
  const reasonText = skipReason ? ` — ${skipReason}` : "";
  const detailSuffix = note ? `${skipReason ? ` · ${note}` : ` — ${note}`}` : "";
  const quote = `${activityName}: ${action.label}${countText}${durationText}${typeText}${reasonText}${detailSuffix}.`;
  const summary = `${action.label}${countText}${durationText}${typeText}${reasonText}${detailSuffix}`;

  let role: ActivityEventRole = "observation";
  let attention = true;
  let progress = false;
  let outcome = false;
  let status = action.nextState || "";
  let verificationPending = Boolean(action.setsVerificationPending);
  let resolvesVerificationOnly = false;

  switch (action.behavior) {
    case "interaction":
      role = "observation";
      attention = true;
      progress = false;
      break;
    case "count_increment":
      if (/\b(applied|application)\b/i.test(action.label)) {
        role = "observation";
        progress = true;
        status = action.nextState || action.label;
      } else {
        role = "observation";
      }
      attention = true;
      break;
    case "state_transition":
      role = "observation";
      attention = true;
      progress = false;
      status = action.nextState || action.label;
      break;
    case "confirmation":
      role = "resolution";
      attention = true;
      progress = true;
      status = action.nextState || "verified";
      verificationPending = false;
      resolvesVerificationOnly = Boolean(action.clearsVerificationPending);
      break;
    case "issue":
      role = "issue";
      attention = true;
      progress = false;
      status = action.nextState || "open issue";
      break;
    case "milestone":
      role = "milestone";
      attention = true;
      progress = true;
      status = action.nextState || action.label;
      break;
    case "outcome":
      role = "outcome";
      attention = true;
      outcome = true;
      status = action.nextState || action.label;
      break;
    case "decision":
      role = "decision";
      attention = true;
      progress = false;
      outcome = false;
      status = action.nextState || action.label;
      break;
    case "observation":
      role = "observation";
      attention = true;
      progress = false;
      break;
  }

  return {
    name: activityName,
    kind: activityKind || "activity",
    alias: activityName,
    quote,
    owner: "self",
    intent: action.label.toLowerCase(),
    status,
    paths: activityPaths.length ? activityPaths : [["Activities", activityName]],
    options: [],
    publicTitle: "",
    related: [],
    style: "timeline",
    role,
    userRelation: "pursuing",
    isStandaloneActivity: true,
    summary,
    verificationPending,
    attention,
    attentionCount: action.incrementCounter ? count : null,
    progress,
    progressSummary: progress ? summary : "",
    outcome,
    outcomeSummary: outcome ? summary : "",
    futureIntention: action.createFollowUp ? `Follow up on ${action.label}` : "",
    quickActionId: action.id,
    quickActionLabel: action.label,
    ...(() => {
      const lbl = action.label.toLowerCase();
      const base = {
        durationMinutes,
        recurrence: null,
        schedulingRequested: false,
        reminderRequested: false,
        scheduledFor: "",
        historical: false,
        certainty: "explicit" as const,
      };
      if (checkInState === "later" || /\b(check in later|deferred today|later today)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            durationMinutes: null,
            kind: "deferred_today" as const,
            performed: false,
            quantity: null,
            unit: "",
          },
        };
      }
      if (checkInState === "not_done" || /\b(not today|did not practise|didn'?t do it|not performed)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            durationMinutes: null,
            kind: "not_performed" as const,
            performed: false,
            quantity: null,
            unit: "",
          },
        };
      }
      if (checkInState === "partial" || /\b(partial|partly|some of it)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            kind: "partial_session" as const,
            performed: true,
            quantity: count,
            unit: "sessions",
          },
        };
      }
      if (checkInState === "intentional_rest" || isRestDay || /\b(rest day|intentional rest|skipped|taking a break)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            durationMinutes: null,
            kind: "skipped" as const,
            performed: false,
            quantity: null,
            unit: "",
          },
        };
      }
      if (
        checkInState === "completed" ||
        /\b(practiced|practised|practice|session|worked out|meditated|i practised|i practiced|logged session|yes)\b/.test(lbl) ||
        (activityKind.toLowerCase() === "learning" && /\blesson completed\b/.test(lbl))
      ) {
        return {
          semantics: {
            ...base,
            kind: "practice_session" as const,
            performed: true,
            quantity: count,
            unit: "sessions",
          },
        };
      }
      if (action.setsVerificationPending) {
        return {
          semantics: {
            ...base,
            kind: "reported_unverified" as const,
            performed: false,
            quantity: null,
            unit: "",
          },
        };
      }
      if (action.behavior === "confirmation" || action.clearsVerificationPending) {
        return {
          semantics: {
            ...base,
            kind: "resolution" as const,
            performed: true,
            quantity: null,
            unit: "",
          },
        };
      }
      if (/\b(applied|application)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            kind: "action_performed" as const,
            performed: true,
            quantity: count,
            unit: "applications",
          },
        };
      }
      if (/\b(found opportunity|opportunity|saved position)\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            kind: "observation" as const,
            performed: true,
            quantity: count,
            unit: "opportunities",
          },
        };
      }
      if (/\bchecked\b/.test(lbl)) {
        return {
          semantics: {
            ...base,
            kind: "action_performed" as const,
            performed: true,
            quantity: count,
            unit: "checks",
          },
        };
      }
      if (action.behavior === "decision") {
        return {
          semantics: {
            ...base,
            kind: "decision" as const,
            performed: false,
            quantity: null,
            unit: "",
          },
        };
      }
      if (action.behavior === "outcome") {
        return {
          semantics: {
            ...base,
            kind: "outcome" as const,
            performed: true,
            quantity: count > 1 ? count : null,
            unit: "",
          },
        };
      }
      return {};
    })(),
    ...(resolvesVerificationOnly ? { resolvesVerificationOnly: true } : {}),
  };
}

/**
 * Calm, grounded, specific acknowledgement after a 1-tap action (Part 10).
 * Reserves stronger milestone emphasis only for genuine milestones/outcomes;
 * never produces fake percentages, XP, streaks, or childish hype.
 */
export function buildActionAcknowledgement(params: {
  activityName: string;
  action: ActivityQuickAction;
  todayCountIncludingThis: number;
  priorMilestoneCount: number;
  hadPendingVerification: boolean;
  optionalNote?: string;
}): { text: string; isMajorMilestone: boolean } {
  const {
    activityName,
    action,
    todayCountIncludingThis,
    priorMilestoneCount,
    hadPendingVerification,
    optionalNote,
  } = params;
  const note = (optionalNote || "").trim();

  if (action.behavior === "milestone") {
    const first = priorMilestoneCount === 0;
    return {
      text: first
        ? `First milestone recorded for ${activityName}: ${note || action.label}.`
        : `Milestone recorded for ${activityName}: ${note || action.label}.`,
      isMajorMilestone: true,
    };
  }

  if (action.behavior === "outcome") {
    return {
      text: `${action.label} recorded for ${activityName}${note ? ` — ${note}` : ""}.`,
      isMajorMilestone: true,
    };
  }

  if (action.behavior === "confirmation" && action.clearsVerificationPending) {
    return {
      text: hadPendingVerification
        ? `${action.label}. Pending verification cleared.`
        : `${action.label} recorded for ${activityName}.`,
      isMajorMilestone: hadPendingVerification,
    };
  }

  if (action.behavior === "decision") {
    return {
      text: `Decision recorded: ${action.label}${note ? ` — ${note}` : ""}.`,
      isMajorMilestone: false,
    };
  }

  if (action.behavior === "issue") {
    return {
      text: `Open issue logged for ${activityName}${note ? `: ${note}` : ""}.`,
      isMajorMilestone: false,
    };
  }

  if (action.behavior === "state_transition" && action.setsVerificationPending) {
    return {
      text: `${activityName} marked awaiting verification.`,
      isMajorMilestone: false,
    };
  }

  if (todayCountIncludingThis >= 2) {
    const isApplied = /\bapplied|application\b/i.test(action.label);
    return {
      text: isApplied
        ? `Application recorded. That’s ${todayCountIncludingThis} today.`
        : `${action.label}. That’s ${todayCountIncludingThis} times today.`,
      isMajorMilestone: false,
    };
  }

  return {
    text: `${action.label} recorded for ${activityName}${note ? ` — ${note}` : ""}.`,
    isMajorMilestone: false,
  };
}

export function sanitizeShortcuts(raw: unknown): ActivityShortcut[] {
  if (!Array.isArray(raw)) return [];
  const out: ActivityShortcut[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 40) : "";
    const url = typeof obj.url === "string" ? obj.url.trim().slice(0, 300) : "";
    if (!label || !/^https?:\/\/\S+$/i.test(url)) continue;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 40) : slugId(label);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label, url });
    if (out.length >= 6) break;
  }
  return out;
}
