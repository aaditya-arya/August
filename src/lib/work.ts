export const states = [
  "Planned",
  "In progress",
  "Delegated",
  "Awaiting verification",
  "Blocked",
  "Failed verification",
  "Completed",
] as const;
export const workflows = {
  General: ["Responsibility", "Decision", "Deliverable", "Milestone"],
  Software: ["Feature", "Bug", "Experiment", "Research", "Release", "Decision"],
  Career: [
    "Opportunity",
    "Saved position",
    "Application",
    "Response",
    "Interview",
    "Offer",
    "Rejection",
  ],
  Markets: [
    "Portfolio check",
    "No trade",
    "Research",
    "Observation",
    "Decision",
    "Position",
    "Watchlist",
  ],
  Competition: [
    "Research",
    "Idea",
    "Prototype",
    "Development",
    "Submission",
    "Deliverable",
  ],
  Learning: ["Concept", "Practice", "Demonstration", "Project"],
  Movies: ["Watchlist", "Watched", "Preference"],
  Fitness: ["Session", "Rest", "Result", "Practice"],
};
export type Flow = keyof typeof workflows;
export type CareerUpdateCounts = {
  opportunities: number;
  applications: number;
  responses: number;
  interviews: number;
  offers: number;
};

export function countCareerUpdates(
  history: Array<{
    quickActionLabel?: string;
    attentionCount: number | null;
    summary?: string;
    intent?: string;
    semantics?: {
      kind?: string;
      performed?: boolean;
      quantity?: number | null;
      unit?: string;
    } | null;
  }>,
): CareerUpdateCounts {
  const counts: CareerUpdateCounts = {
    opportunities: 0,
    applications: 0,
    responses: 0,
    interviews: 0,
    offers: 0,
  };
  for (const entry of history) {
    const label = entry.quickActionLabel?.toLowerCase() || "";
    const sem = entry.semantics;
    const rawCount =
      sem?.quantity && sem.quantity > 0
        ? sem.quantity
        : entry.attentionCount && entry.attentionCount > 0
          ? entry.attentionCount
          : 1;
    if (label) {
      if (/\b(found opportunity|opportunity found|saved opportunity)\b/.test(label))
        counts.opportunities += rawCount;
      else if (/\b(applied|application)\b/.test(label))
        counts.applications += rawCount;
      else if (/\b(response|responded)\b/.test(label))
        counts.responses += rawCount;
      else if (/\b(interview)\b/.test(label))
        counts.interviews += rawCount;
      else if (/\b(offer|offered)\b/.test(label))
        counts.offers += rawCount;
      continue;
    }
    if (!sem) continue;
    const unitText = `${sem.unit || ""} ${entry.intent || ""} ${entry.summary || ""}`.toLowerCase();
    if (
      (sem.performed || sem.kind === "action_performed") &&
      /\b(application|applications|applied|companies|company)\b/.test(unitText) &&
      /\b(applied|application|submitted)\b/.test(unitText)
    ) {
      counts.applications += rawCount;
    } else if (
      /\b(opening|openings|opportunit(?:y|ies)|role|roles|position|positions)\b/.test(unitText) &&
      /\b(found|discovered|saved|shortlisted|opening|openings)\b/.test(unitText)
    ) {
      counts.opportunities += rawCount;
    } else if (sem.kind === "outcome" && /\binterview\b/.test(unitText)) {
      counts.interviews += rawCount;
    } else if (sem.kind === "outcome" && /\boffer\b/.test(unitText)) {
      counts.offers += rawCount;
    } else if (sem.kind === "outcome" && /\b(response|reply|replied|callback)\b/.test(unitText)) {
      counts.responses += rawCount;
    }
  }
  return counts;
}

export type ActivityWorkflowHint = {
  name: string;
  kind: string;
  nature: string;
  paths?: string[][];
  readableSummary?: string;
  quickActions?: string[];
  suggestedQuickActions?: string[];
};
export function inferActivityWorkflow(activity: ActivityWorkflowHint): Flow {
  const identity = [
    activity.name,
    activity.kind,
    ...(activity.paths || []).flat(),
  ]
    .join(" ")
    .toLowerCase();
  const context = [
    identity,
    activity.readableSummary || "",
    ...(activity.quickActions || []),
    ...(activity.suggestedQuickActions || []),
  ]
    .join(" ")
    .toLowerCase();
  // Do not force the job-search Career pipeline onto multi-step profile/account/store setup activities
  const isProfileSetup =
    /\b(profile\s+setup|account\s+setup|store\s+setup|merchant\s+setup|onboarding|creating\s+(?:a\s+|my\s+)?(?:\w+\s+){0,2}(?:profile|account)|setting\s+up\s+(?:a\s+|my\s+)?(?:\w+\s+){0,2}(?:profile|account|store|portfolio))\b/.test(
      identity,
    ) && !/\b(job\s+hunt|job\s+search|applications?|interviews?)\b/.test(identity);
  if (isProfileSetup) return "General";
  if (/\b(job search|job hunt|employment|recruit(?:ment|ing)?|job seeking)\b/.test(context))
    return "Career";
  if (/\b(career)\b/.test(context) && !/\b(profile|setup|verify|showcase|portfolio)\b/.test(identity))
    return "Career";
  if (/\b(portfolio|invest(?:ment|ing)?|trading|stock market|commodit(?:y|ies)|brokerage)\b/.test(context) && !/\b(showcase|3d|design\s+portfolio|creative\s+portfolio)\b/.test(context))
    return "Markets";
  if (/\b(competition|contest|hackathon|tournament|submission|problem statement)\b/.test(context))
    return "Competition";
  if (/\b(fitness|workout|running|gym|training session|yoga|pilates|rehab exercise|physio exercise)\b/.test(context))
    return "Fitness";
  if (/\b(movie|movies|film|films|gaming|video game|watchlist)\b/.test(context))
    return "Movies";
  if (/\b(learning|learn|study|language|lesson|revision|exam|practice|practise|course)\b/.test(context))
    return "Learning";
  if (/\b(linux|software|development|developer|coding|codebase|programming|repository|feature|bug|desktop app(?:lication)?|operating system)\b/.test(context))
    return "Software";
  return "General";
}
export type EventData = {
  id: string;
  project: string;
  title: string;
  kind: string;
  state: string;
  owner: string;
  next: string;
  description: string;
  resource: string;
  deadline: string;
  evidence: string;
  parent: string;
  comment: string;
  operation: string;
  version: number;
};
export type WorkEvent = EventData & { at: string };
export type WorkItem = WorkEvent & { history: WorkEvent[] };
export type Board = { items: WorkItem[]; flows: Record<string, Flow> };
export const empty: Board = { items: [], flows: {} };
export const blank: EventData = {
  id: "",
  project: "",
  title: "",
  kind: "Feature",
  state: "Planned",
  owner: "",
  next: "",
  description: "",
  resource: "",
  deadline: "",
  evidence: "",
  parent: "",
  comment: "",
  operation: "Create",
  version: 0,
};
export const waiting = (w: EventData) =>
  w.state !== "Completed" &&
  (Boolean(w.next) ||
    ["Failed verification", "Blocked", "Awaiting verification"].includes(
      w.state,
    ));
export function nextAction(w: EventData) {
  if (w.state === "Completed") return "History";
  if (w.state === "Failed verification") return "Reassign";
  if (w.state === "Awaiting verification") return "Verify";
  if (w.state === "Blocked") return "Unblock";
  return w.next ? "Continue" : w.state === "Delegated" ? "View" : "Open";
}
export function projectWork(rows: { value: string; created: string }[]): Board {
  const items = new Map<string, WorkItem>(),
    flows: Board["flows"] = {};
  const events: WorkEvent[] = rows.map((row) => ({
    ...JSON.parse(row.value),
    at: row.created,
  }));
  for (const e of events.sort(
    (a, b) => a.at.localeCompare(b.at) || a.version - b.version,
  )) {
    if (e.operation === "Workflow") {
      if (Object.prototype.hasOwnProperty.call(workflows, e.kind))
        flows[e.project] = e.kind as Flow;
      continue;
    }
    const old = items.get(e.id);
    if (old && old.version >= e.version) continue;
    items.set(e.id, { ...e, history: [...(old?.history || []), e] });
  }
  return {
    items: [...items.values()].sort((a, b) => b.at.localeCompare(a.at)),
    flows,
  };
}
export function transition(board: Board, input: EventData) {
  const old = board.items.find((x) => x.id === input.id);
  if (
    typeof input.id !== "string" ||
    !input.id ||
    input.id.length > 100 ||
    !Number.isInteger(input.version) ||
    input.version !== (old?.version ?? 0) ||
    (old && old.project !== input.project)
  )
    throw Error("Refresh this item before editing.");
  const next = { ...blank };
  for (const k of Object.keys(blank) as (keyof EventData)[]) {
    if (k === "version") continue;
    const s = input[k];
    if (
      typeof s !== "string" ||
      s.length > (k === "comment" ? 10000 : k === "description" ? 2500 : 500)
    )
      throw Error("Check the length of the work details.");
    next[k] = s.trim();
  }
  if (next.id !== input.id || !next.title || !next.kind || !next.state)
    throw Error("Enter the work title, type and state.");
  if (next.resource && !/^https?:\/\/[^\s]+$/i.test(next.resource))
    throw Error("Use an HTTP or HTTPS resource link.");
  if (next.deadline && !/^\d{4}-\d\d-\d\d$/.test(next.deadline))
    throw Error("Choose a valid date.");
  if (!next.project || next.project.length > 150 || !next.id.trim())
    throw Error("Choose an activity.");
  if (next.operation === "Workflow") {
    if (old) throw Error("Use a separate workflow identifier.");
    if (!Object.prototype.hasOwnProperty.call(workflows, next.kind))
      throw Error("Unknown workflow.");
    return next;
  }
  let parent = next.parent;
  const visited = new Set([next.id]);
  while (parent) {
    const group = board.items.find(
      (i) => i.id === parent && i.project === next.project,
    );
    if (!group || visited.has(parent))
      throw Error("Choose a parent in this activity without a circular link.");
    visited.add(parent);
    parent = group.parent;
  }
  if (
    next.state === "Completed" &&
    old?.state !== "Completed" &&
    ["Create", "Update"].includes(next.operation) &&
    (old?.state === "Awaiting verification" ||
      old?.state === "Failed verification" ||
      old?.state === "Delegated" ||
      (next.state === "Completed" && next.owner))
  )
    throw Error("Record the implementation and verify it before completion.");
  if (
    next.state === "Delegated" &&
    !next.owner &&
    ["Create", "Update"].includes(next.operation)
  )
    throw Error("Enter an assignee before delegating.");
  if (!old && next.operation === "Log" && next.state !== "Completed")
    throw Error("Log only recorded actions.");
  if (!old && !["Create", "Log"].includes(next.operation))
    throw Error("Select an existing work item.");
  if (old) {
    if (
      old.state === "Completed" &&
      next.state !== "Completed" &&
      next.operation !== "Reopen"
    )
      throw Error("Reopen the item before changing its state.");
    switch (next.operation) {
      case "Report":
        if (!next.comment) throw Error("Include the agent report.");
        next.state = "Awaiting verification";
        next.evidence = "";
        next.next = next.next || "Verify " + next.title;
        break;
      case "Verified":
      case "Failed":
        if (old.state !== "Awaiting verification")
          throw Error("Record the implementation before verification.");
        next.state =
          next.operation === "Verified" ? "Completed" : "Failed verification";
        next.next =
          next.operation === "Verified" ? "" : "Reassign or fix " + next.title;
        break;
      case "Delegate":
        if (!next.owner) throw Error("Enter a person or agent.");
        next.state = "Delegated";
        next.next = "";
        next.evidence = "";
        break;
      case "Reopen":
        if (old.state !== "Completed")
          throw Error("Only completed work can reopen.");
        next.state = "In progress";
        next.evidence = "";
        break;
      case "Update":
        if (old.state === "Completed" && next.kind !== old.kind)
          throw Error("Reopen before changing the type.");
        if (old.state === "Awaiting verification" && next.state !== old.state)
          throw Error("Choose a test result or delegate the item.");
        if (
          old.state === "Failed verification" &&
          next.state === "Awaiting verification"
        )
          throw Error("Record a new implementation before testing again.");
        if (
          old.state === "Failed verification" &&
          next.state === "Delegated" &&
          !next.owner
        )
          throw Error("Choose a new owner.");
        break;
      default:
        throw Error("Unknown work action.");
    }
  }
  if (next.state === "Completed") next.next = "";
  if (
    next.state === "Failed verification" &&
    old?.state !== "Failed verification" &&
    next.operation !== "Failed"
  )
    throw Error("Use Test failed to record a failed verification.");
  if (next.state === "Awaiting verification" && !next.next)
    next.next = "Verify " + next.title;

  next.version = input.version + 1;
  return next;
}

export function parseReport(report: string, items: WorkItem[]) {
  const open = items.filter((w) => w.state !== "Completed");
  const lines = report
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const mentions = (line: string) =>
    open.filter((w) => {
      const normalized = line.toLowerCase(),
        title = w.title.toLowerCase();
      const index = normalized.indexOf(title);
      return (
        index >= 0 &&
        !/[a-z0-9]/i.test(normalized[index - 1] || "") &&
        !/[a-z0-9]/i.test(normalized[index + title.length] || "")
      );
    });
  const shared = lines.filter((l) => !mentions(l).length).join("\n");
  const matches = open.filter((w) =>
    lines.some((l) => mentions(l).includes(w)),
  );
  return (matches.length ? matches : [undefined]).map((item) => {
    const detail = item
      ? lines.filter((l) => mentions(l).includes(item)).join("\n")
      : report;
    const source = item ? [detail, shared].filter(Boolean).join("\n") : report;
    const fields = (pattern: RegExp) =>
      source
        .split("\n")
        .filter((l) => pattern.test(l))
        .join("\n");
    const concerns = fields(
      /\b(not completed|not ready|did not|not finished|failed|failing|blocked|broken|incomplete|not implemented|todo|pending implementation|unfinished)\b/i,
    );
    return {
      id: item?.id || "",
      change: detail,
      tests: fields(/\b(test\w*|checks?|passed)\b/i),
      limits: fields(
        /\b(limit\w*|remaining|known|issue|still|fail\w*|blocked)\b/i,
      ),
      next:
        fields(/\b(next|verify|manual|todo|please|human)\b/i) ||
        (item ? "Verify " + item.title : ""),
      commits: [...new Set(source.match(/\b[a-f\d]{7,40}\b/gi))].join(", "),
      ready: Boolean(
        item &&
        !concerns &&
        !lines.some(
          (l) => mentions(l).includes(item) && mentions(l).length > 1,
        ) &&
        /\b(implemented|fixed|finished|completed|shipped|added|built)\b/i.test(
          detail,
        ),
      ),
    };
  });
}
export function counts(items: WorkItem[], since: Date) {
  const totals = new Map<string, number>();
  for (const w of items) {
    const counted = new Set<string>();
    for (const [i, e] of w.history.entries()) {
      if (new Date(e.at) < since) continue;
      if (
        e.operation === "Failed" ||
        e.operation === "Delegate" ||
        e.operation === "Report"
      )
        continue;
      if (
        [
          "Submitted",
          "Applied",
          "Offered",
          "Interview scheduled",
          "Response received",
          "Rejected",
          "Understood",
        ].includes(e.state) &&
        !counted.has(e.state)
      ) {
        const outcome =
          e.state === "Applied" ? "Application submitted" : e.state;
        totals.set(outcome, (totals.get(outcome) || 0) + 1);
        counted.add(e.state);
      }
      if (e.state !== "Completed" || w.history[i - 1]?.state === "Completed")
        continue;
      if (e.kind === "Application" && counted.has("Applied")) continue;
      const label =
        e.operation === "Verified"
          ? e.kind + " verified"
          : e.kind === "Portfolio check"
            ? "Portfolio check recorded"
            : e.kind === "Application"
              ? "Application submitted"
              : e.kind === "Decision"
                ? "Decision recorded"
                : e.kind === "Bug"
                  ? "Issue resolved"
                  : e.kind + " completed";
      if (!counted.has(label)) totals.set(label, (totals.get(label) || 0) + 1);
      counted.add(label);
    }
  }
  return [...totals].map(([label, count]): [string, number] => [
    count > 1
      ? label
          .replace(
            /^(\S+)(?= (?:completed|verified|resolved|submitted|recorded)$)/,
            "$1s",
          )
          .replace("Portfolio check recorded", "Portfolio checks recorded")
      : label,
    count,
  ]);
}
