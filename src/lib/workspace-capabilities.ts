import {
  resolveDailyPracticeState,
  type PracticeActivityInput,
  type PracticeHistoryInput,
} from "./practice-workspace";
import {
  resolveActivityAuthority,
  type ActivityAuthorityDecision,
  type CapabilityId,
} from "./semantic-contract";
import type { TaskSubtask } from "./task-state";
import type { Flow } from "./work";

export type WorkspaceCapability =
  | "memory_only"
  | "deadline_responsibility"
  | "prerequisite_path"
  | "recurring_practice"
  | "setup_checklist"
  | "verification"
  | "creative_deliverable"
  | "application_pipeline"
  | "client_acquisition"
  | "development"
  | "research"
  | "monitoring"
  | "learning"
  | "personal_experience"
  | "maintenance";

export type WorkspaceObjective =
  | "memory_only"
  | "finite_responsibility"
  | "profile_setup"
  | "job_search"
  | "client_acquisition"
  | "personal_habit"
  | "health_exercise"
  | "training"
  | "learning_practice"
  | "software_development"
  | "creative_deliverable"
  | "monitoring"
  | "research_competition"
  | "general";

export type WorkspacePhase =
  | "memory"
  | "setup"
  | "active"
  | "client_acquisition"
  | "ongoing"
  | "concluded";

export type WorkspaceResolution = {
  lifeArea: string;
  objective: WorkspaceObjective;
  phase: WorkspacePhase;
  capabilities: WorkspaceCapability[];
  authoritativeCapabilities: CapabilityId[];
  primaryLayout: "memory_only" | "responsibility" | "setup" | "practice" | "project";
  practiceSubtype: "personal_habit" | "health_exercise" | "training" | "learning_practice" | null;
  hasSetupCompleted: boolean;
  setupTransitionedToClients: boolean;
  authority: ActivityAuthorityDecision;
};

export type SetupStep = {
  id: string;
  group: string;
  title: string;
  completed: boolean;
  source: "task_subtask" | "task" | "checklist" | "history";
  taskId?: string;
  subtaskId?: string;
  sectionId?: string;
  isVerification?: boolean;
};

export type LinkedTaskLike = {
  id: string;
  title: string;
  content: string;
  completed: boolean;
  tags: string[];
  subtasks: TaskSubtask[];
};

export type LinkedChildLike = {
  id: string;
  name: string;
  lifecycle: string;
  currentState: string;
  readableSummary?: string;
  lastInvolvedAt: string;
};

export type WorkspaceSectionLike = {
  id: string;
  title: string;
  kind: string;
  body?: string;
  items?: Array<{ id: string; text: string; done: boolean }>;
};

export type WorkspaceCapabilityInput = PracticeActivityInput & {
  lifecycle?: string;
  workspaceSections?: WorkspaceSectionLike[];
  quickActions?: string[];
  suggestedQuickActions?: string[];
  gapDays?: number | null;
  unresolvedIssueCount?: number;
  awaitingVerificationCount?: number;
};

function normText(s: string): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function haystackForActivity(activity: WorkspaceCapabilityInput): string {
  return [
    activity.name,
    activity.kind,
    activity.description || "",
    activity.readableSummary || "",
    ...activity.paths.flat(),
    ...activity.history.slice(-6).flatMap((h) => [h.summary || "", h.source.quote || ""]),
  ]
    .join(" ")
    .toLowerCase();
}

export function isClientAcquisitionTransition(history: PracticeHistoryInput[]): boolean {
  const recentText = history
    .map((h) => `${h.summary || ""} ${h.source.quote || ""}`)
    .join(" ")
    .toLowerCase();
  return /\b(clients?\s+dhundh|find(?:ing)?\s+(?:freelance\s+)?clients?|pitch(?:ing)?\s+clients?|client\s+acquisition|outreach|send(?:ing)?\s+proposals?|bidding\s+on\s+projects?|profile\s+complete\s+ho\s+gayi|profile\s+(?:is\s+)?(?:complete|ready|live)\b.*\bclient|get(?:ting)?\s+clients?)\b/i.test(
    recentText,
  );
}

/**
 * Authoritative capability resolution — delegates completely to `resolveActivityAuthority()`
 * in `semantic-contract.ts` so Home, My World, Workspace Detail, and Progress NEVER disagree.
 * Conflicting downstream keyword classifiers (`doctor`, `clinic`, `clinical`, `prescribed`,
 * `dizziness`, broad category names, isolated subject keywords) have been retired.
 */
export function resolveWorkspaceCapabilities(
  activity: WorkspaceCapabilityInput,
  options: {
    boardItems?: ReadonlyArray<{ project: string; kind?: string; state?: string }>;
    linkedTasks?: ReadonlyArray<LinkedTaskLike>;
    childActivities?: ReadonlyArray<LinkedChildLike>;
    explicitFlow?: Flow;
  } = {},
): WorkspaceResolution {
  const fullText = haystackForActivity(activity);
  const linkedTasks = options.linkedTasks || [];
  const childActivities = options.childActivities || [];

  const authority = resolveActivityAuthority(
    {
      ...activity,
      owner: activity.history[0]?.source.owner || "self",
    },
    {
      boardItems: options.boardItems,
      linkedTasks,
      childCount: childActivities.length,
      explicitFlow: options.explicitFlow,
    },
  );

  // 1. Memory-only invariant
  if (authority.layout === "memory_only") {
    return {
      lifeArea: activity.paths[0]?.[0] || "Memories",
      objective: "memory_only",
      phase: "memory",
      capabilities: ["memory_only"],
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "memory_only",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }

  // 2. Finite responsibility / bounded goal
  if (authority.layout === "responsibility") {
    const caps: WorkspaceCapability[] = ["deadline_responsibility"];
    if (authority.capabilities.includes("prerequisite_path")) {
      caps.push("prerequisite_path");
    }
    return {
      lifeArea: activity.paths[0]?.[0] || "Responsibilities",
      objective: "finite_responsibility",
      phase: authority.isCompleted ? "concluded" : "active",
      capabilities: caps,
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "responsibility",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }

  // 3. Setup & onboarding tracking
  if (authority.layout === "setup") {
    const transitionedToClients = isClientAcquisitionTransition(activity.history);
    const hasChildDeliverable =
      childActivities.length > 0 ||
      /\b(video|showcase|3d|portfolio|demo|asset|reel|sample|design)\b/i.test(fullText);
    const hasVerification = /\b(verif\w*|phone|email|otp|kyc|identity|approve|confirm)\b/i.test(
      `${fullText} ${linkedTasks.map((t) => `${t.title} ${t.subtasks.map((s) => s.title).join(" ")}`).join(" ")}`,
    );
    const caps: WorkspaceCapability[] = ["setup_checklist"];
    if (hasVerification) caps.push("verification");
    if (hasChildDeliverable) caps.push("creative_deliverable");
    if (transitionedToClients) caps.push("client_acquisition");

    return {
      lifeArea: activity.paths[0]?.[0] || "Setup",
      objective: transitionedToClients ? "client_acquisition" : "profile_setup",
      phase: transitionedToClients ? "client_acquisition" : "setup",
      capabilities: caps,
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "setup",
      practiceSubtype: null,
      hasSetupCompleted: transitionedToClients,
      setupTransitionedToClients: transitionedToClients,
      authority,
    };
  }

  // 4. Grounded intentional recurring practice
  if (authority.layout === "practice") {
    const sub = authority.practiceSubtype || "personal_habit";
    const objective: WorkspaceObjective =
      sub === "health_exercise"
        ? "health_exercise"
        : sub === "training"
          ? "training"
          : sub === "learning_practice"
            ? "learning_practice"
            : "personal_habit";
    const caps: WorkspaceCapability[] = ["recurring_practice"];
    if (sub === "learning_practice") caps.push("learning");
    if (sub === "health_exercise") caps.push("maintenance");
    return {
      lifeArea: sub === "learning_practice" ? "Learning" : "Health & Wellbeing",
      objective,
      phase: "ongoing",
      capabilities: caps,
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "practice",
      practiceSubtype: sub,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }

  // 5. Ongoing project / job search / monitoring / creative / general
  if (authority.capabilities.includes("application_pipeline")) {
    return {
      lifeArea: "Career",
      objective: "job_search",
      phase: "active",
      capabilities: ["application_pipeline", "research", "verification"],
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "project",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }
  if (authority.capabilities.includes("monitoring")) {
    return {
      lifeArea: "Finance",
      objective: "monitoring",
      phase: "ongoing",
      capabilities: ["monitoring", "research", "maintenance"],
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "project",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }
  if (activity.objectiveHint === "creative_project") {
    return {
      lifeArea: activity.paths[0]?.[0] || "Creative",
      objective: "creative_deliverable",
      phase: "active",
      capabilities: ["creative_deliverable", "research"],
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "project",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }
  if (authority.capabilities.includes("work_board")) {
    return {
      lifeArea: options.explicitFlow === "Competition" ? "Competitions" : "Projects",
      objective: options.explicitFlow === "Competition" ? "research_competition" : "software_development",
      phase: "active",
      capabilities: ["development", "verification", "research"],
      authoritativeCapabilities: authority.capabilities,
      primaryLayout: "project",
      practiceSubtype: null,
      hasSetupCompleted: false,
      setupTransitionedToClients: false,
      authority,
    };
  }

  return {
    lifeArea: activity.paths[0]?.[0] || "Personal",
    objective: "general",
    phase: "active",
    capabilities: ["personal_experience", "research"],
    authoritativeCapabilities: authority.capabilities,
    primaryLayout: "project",
    practiceSubtype: null,
    hasSetupCompleted: false,
    setupTransitionedToClients: false,
    authority,
  };
}

/**
 * Matches linked finite tasks that belong to this workspace without hardcoding names.
 */
export function matchLinkedTasksForActivity(
  activity: Pick<WorkspaceCapabilityInput, "id" | "name" | "kind" | "paths">,
  tasks: ReadonlyArray<LinkedTaskLike>,
): LinkedTaskLike[] {
  const stopWords = new Set(["the", "and", "for", "with", "my", "to", "a", "an", "in", "on", "of", "setting", "up", "setup", "profile"]);
  const nameClean = normText(activity.name);
  const nameWords = nameClean.split(/\s+/).filter((w) => w.length >= 3 && !stopWords.has(w));
  if (!nameClean) return [];

  return tasks.filter((t) => {
    const combined = normText(`${t.title} ${t.content} ${t.tags.join(" ")}`);
    if (nameClean.length >= 4 && combined.includes(nameClean)) return true;
    if (t.tags.some((tag) => normText(tag) === nameClean)) return true;
    if (nameWords.length >= 1 && nameWords.every((w) => combined.includes(w))) return true;
    return false;
  });
}

function classifyStepGroup(text: string): string {
  if (/\b(video|showcase|3d|portfolio|reel|demo|case study|sample|trailer)\b/i.test(text)) {
    return "Portfolio";
  }
  return "Profile setup";
}

function isVerificationStep(text: string): boolean {
  return /\b(verif\w*|phone|email|otp|kyc|identity|document|approve)\b/i.test(text);
}

/**
 * Extracts evidence-backed setup steps WITHOUT double-counting parent tasks and subtasks.
 * If a task has subtasks, ONLY the subtasks become steps.
 */
export function extractSetupSteps(
  activity: WorkspaceCapabilityInput,
  linkedTasks: ReadonlyArray<LinkedTaskLike>,
  childActivities: ReadonlyArray<LinkedChildLike> = [],
): SetupStep[] {
  const steps: SetupStep[] = [];
  const seenTitles = new Set<string>();
  const childNamesNorm = childActivities.map((c) => normText(c.name)).filter(Boolean);

  // Check natural language completion evidence in activity history
  const completedEvidence = activity.history
    .filter((h) => h.role === "resolution" || h.role === "milestone" || h.semantics?.performed || /\b(ho gaya|ho gayi|done|completed|finished|verified|final kar diya|selected)\b/i.test(`${h.summary || ""} ${h.source.quote || ""}`))
    .map((h) => normText(`${h.summary || ""} ${h.source.quote || ""}`));

  const looksCompletedInHistory = (stepTitle: string): boolean => {
    const keyWords = normText(stepTitle)
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !["your", "main", "with", "that", "from", "into", "create", "fill", "select", "choose"].includes(w));
    if (keyWords.length === 0) return false;
    return completedEvidence.some((ev) => {
      if (/\b(abhi baaki|baaki hai|still pending|not done|remaining|pending)\b/i.test(ev)) return false;
      const matches = keyWords.filter((w) => ev.includes(w));
      return matches.length >= Math.min(2, keyWords.length);
    });
  };

  const addStep = (step: SetupStep) => {
    const norm = normText(step.title);
    if (!norm || seenTitles.has(norm)) return;
    // Skip duplicate step if it literally duplicates a linked child deliverable with identical name
    if (step.source === "history" && childNamesNorm.some((c) => c === norm)) return;
    seenTitles.add(norm);
    steps.push({
      ...step,
      completed: step.completed || looksCompletedInHistory(step.title),
      isVerification: step.isVerification ?? isVerificationStep(step.title),
    });
  };

  // 1. User-owned checklist sections first (highest fidelity!)
  for (const sec of activity.workspaceSections || []) {
    if (sec.kind !== "checklist" || !Array.isArray(sec.items)) continue;
    for (const item of sec.items) {
      if (!item.text?.trim()) continue;
      addStep({
        id: `sec:${sec.id}:${item.id}`,
        group: sec.title || classifyStepGroup(item.text),
        title: item.text.trim(),
        completed: Boolean(item.done),
        source: "checklist",
        sectionId: sec.id,
      });
    }
  }

  // 2. Linked tasks & subtasks (NEVER count both parent task and its subtasks!)
  for (const task of linkedTasks) {
    if (task.subtasks && task.subtasks.length > 0) {
      for (const st of task.subtasks) {
        if (!st.title?.trim()) continue;
        addStep({
          id: `sub:${task.id}:${st.id}`,
          group: classifyStepGroup(st.title),
          title: st.title.trim(),
          completed: Boolean(st.completed || task.completed),
          source: "task_subtask",
          taskId: task.id,
          subtaskId: st.id,
        });
      }
    } else if (task.title?.trim()) {
      addStep({
        id: `task:${task.id}`,
        group: classifyStepGroup(task.title),
        title: task.title.trim(),
        completed: Boolean(task.completed),
        source: "task",
        taskId: task.id,
      });
    }
  }

  // 3. Only if NO checklist/task steps exist yet, parse explicit bullet/clause steps from the activity's own history quotes
  if (steps.length === 0) {
    for (const entry of activity.history) {
      const raw = entry.source.quote || entry.summary || "";
      const lines = raw
        .split(/\r?\n|;|(?:\s*,\s*(?=(?:select|choose|verify|create|fill|add|upload|complete|set|prepare|build)\b))/i)
        .map((l) => l.replace(/^[-*•☐☑✓\d.)\s]+/, "").trim())
        .filter((l) => l.length >= 6 && l.length <= 120);
      for (const line of lines) {
        if (/^(fill|select|choose|verify|create|add|upload|complete|set up|prepare|build)\b/i.test(line)) {
          const clean = line.replace(/[.]+$/, "").trim();
          addStep({
            id: `hist:${entry.observationId}:${steps.length}`,
            group: classifyStepGroup(clean),
            title: clean.charAt(0).toUpperCase() + clean.slice(1),
            completed: false,
            source: "history",
          });
        }
      }
    }
  }

  return steps;
}

export type WorkspaceProgressSnapshot = {
  statusLine: string;
  badgeText?: string;
  progressFraction?: { done: number; total: number };
  tone: "sage" | "amber" | "accent" | "neutral";
  nextActionLabel?: string;
};

/**
 * Computes an activity-specific, zero-clutter status line for My World & Home
 * instead of repeating static origin descriptions.
 */
export function summarizeWorkspaceProgress(
  activity: WorkspaceCapabilityInput,
  options: {
    resolution: WorkspaceResolution;
    workItems?: ReadonlyArray<{ state: string; kind: string; title: string }>;
    linkedTasks?: ReadonlyArray<LinkedTaskLike>;
    childActivities?: ReadonlyArray<LinkedChildLike>;
    timezone?: string;
    now?: Date;
  },
): WorkspaceProgressSnapshot {
  const { resolution } = options;
  const workItems = options.workItems || [];
  const linkedTasks = options.linkedTasks || [];
  const childActivities = options.childActivities || [];
  const now = options.now || new Date();
  const tz = options.timezone || "UTC";

  const todayKey = formatLocalDate(now, tz);

  // Setup & verification workspace (e.g. Freelancer Profile)
  if (resolution.primaryLayout === "setup") {
    const steps = extractSetupSteps(activity, linkedTasks, childActivities);
    const done = steps.filter((s) => s.completed).length;
    const pending = steps.filter((s) => !s.completed);
    if (resolution.setupTransitionedToClients) {
      return {
        statusLine: "Profile setup complete · Ready to find clients",
        badgeText: steps.length ? `${done}/${steps.length} done` : "Next phase",
        progressFraction: steps.length ? { done, total: steps.length } : undefined,
        tone: "sage",
        nextActionLabel: "Open",
      };
    }
    if (steps.length > 0) {
      const pendingLabels = pending.slice(0, 2).map((s) => shortPendingHint(s.title));
      const hint =
        done === steps.length
          ? "All setup steps completed"
          : done === 0
            ? `${pendingLabels.join(" and ")} pending`
            : `${done} of ${steps.length} steps done · ${pendingLabels[0] || "more"} pending`;
      return {
        statusLine: `${resolution.objective === "profile_setup" ? "Profile setup" : "Setup"} · ${hint}`,
        badgeText: `${done}/${steps.length}`,
        progressFraction: { done, total: steps.length },
        tone: done === steps.length ? "sage" : "amber",
        nextActionLabel: done === steps.length ? "View" : "Continue",
      };
    }
    return {
      statusLine: "Setup in progress",
      tone: "neutral",
      nextActionLabel: "Continue",
    };
  }

  // Finite responsibility / deadline obligation
  if (resolution.primaryLayout === "responsibility") {
    const isCompleted =
      activity.lifecycle === "concluded" ||
      linkedTasks.some((t) => t.completed);
    if (isCompleted) {
      return {
        statusLine: "Completed",
        badgeText: "Done ✓",
        tone: "sage",
        nextActionLabel: "View",
      };
    }
    const dueLabel = activity.dueAt
      ? `Due ${new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          timeZone: tz,
        }).format(new Date(activity.dueAt))}`
      : "Open responsibility";
    return {
      statusLine: activity.priority === "high" ? `${dueLabel} · Priority` : dueLabel,
      badgeText: activity.priority === "high" ? "Priority" : undefined,
      tone: activity.priority === "high" ? "accent" : "amber",
      nextActionLabel: "Open",
    };
  }

  // Recurring practice subtypes — strictly driven by shared resolveDailyPracticeState
  if (resolution.primaryLayout === "practice") {
    const daily = resolveDailyPracticeState(activity, { now, timezone: tz });
    const performed = activity.history.filter(
      (h) =>
        h.source.owner.toLowerCase() === "self" &&
        ((h.semantics?.kind === "practice_session" && h.semantics.performed === true) ||
          h.semantics?.kind === "partial_session"),
    );
    const days = new Set(performed.map((h) => formatLocalDate(h.occurredAt, tz)));
    const weekStart = new Date(now.getTime() - 6 * 86_400_000);
    const weekDays = new Set(
      performed
        .filter((h) => Date.parse(h.occurredAt) >= weekStart.getTime())
        .map((h) => formatLocalDate(h.occurredAt, tz)),
    );

    if (daily.status === "practised" || daily.status === "partial") {
      if (performed.length === 1) {
        return {
          statusLine: "First session completed",
          badgeText: "Today ✓",
          tone: "sage",
          nextActionLabel: "View",
        };
      }
      return {
        statusLine:
          resolution.practiceSubtype === "health_exercise"
            ? `${performed.length} recorded sessions`
            : `Practised on ${weekDays.size} ${weekDays.size === 1 ? "day" : "days"} this week`,
        badgeText: "Today ✓",
        tone: "sage",
        nextActionLabel: "View",
      };
    }

    if (daily.status === "not_done") {
      return {
        statusLine: daily.reason
          ? `Not practised today · ${daily.reason}`
          : "Not practised today",
        tone: "neutral",
        nextActionLabel: "Change",
      };
    }

    if (daily.status === "rest") {
      return {
        statusLine: "Rest day recorded today",
        tone: "neutral",
        nextActionLabel: "Change",
      };
    }

    if (daily.status === "later") {
      return {
        statusLine: "Checking in later today",
        tone: "neutral",
        nextActionLabel: "Check in",
      };
    }

    if (performed.length === 0) {
      if (resolution.practiceSubtype === "health_exercise") {
        return {
          statusLine: "No sessions recorded yet",
          tone: "neutral",
          nextActionLabel: "Log session",
        };
      }
      return {
        statusLine: activity.recurrencePreference
          ? "Habit started · First practice pending"
          : "Started · First session pending",
        tone: "neutral",
        nextActionLabel: "Check in",
      };
    }

    return {
      statusLine:
        resolution.practiceSubtype === "health_exercise"
          ? `${performed.length} ${performed.length === 1 ? "session" : "sessions"} across ${days.size} ${days.size === 1 ? "day" : "days"}`
          : `Practised on ${weekDays.size} ${weekDays.size === 1 ? "day" : "days"} this week`,
      tone: weekDays.size > 0 ? "sage" : "neutral",
      nextActionLabel: "Check in",
    };
  }

  // Genuine job search
  if (resolution.objective === "job_search") {
    const appliedWork = workItems.filter((w) => w.kind === "Application").length;
    const savedWork = workItems.filter((w) => ["Opportunity", "Saved position"].includes(w.kind)).length;
    const weekMs = now.getTime() - 7 * 86_400_000;
    let appliedHist = 0;
    for (const h of activity.history) {
      if (Date.parse(h.occurredAt) < weekMs) continue;
      if (
        (h.semantics?.kind === "action_performed" && h.semantics.performed && /appl/i.test(`${h.semantics.unit} ${h.summary}`)) ||
        /\bapplied\b/i.test(h.quickActionLabel || "")
      ) {
        appliedHist += h.semantics?.quantity || 1;
      }
    }
    const totalApplied = appliedWork + appliedHist;
    if (totalApplied > 0) {
      return {
        statusLine: `${totalApplied} ${totalApplied === 1 ? "application" : "applications"} submitted${savedWork ? ` · ${savedWork} saved` : ""}`,
        badgeText: `${totalApplied} applied`,
        tone: "sage",
        nextActionLabel: "+ Applied",
      };
    }
    if (savedWork > 0) {
      return {
        statusLine: `${savedWork} saved ${savedWork === 1 ? "role" : "roles"} to review`,
        tone: "amber",
        nextActionLabel: "Review",
      };
    }
    return {
      statusLine: "Ready to track applications",
      tone: "neutral",
      nextActionLabel: "+ Applied",
    };
  }

  // Financial monitoring
  if (resolution.objective === "monitoring") {
    const latestDay = activity.history.at(-1)
      ? formatLocalDate(activity.history.at(-1)!.occurredAt, tz)
      : "";
    return {
      statusLine:
        latestDay === todayKey
          ? "Last checked today"
          : activity.gapDays === 1
            ? "Last checked yesterday"
            : activity.gapDays !== null
              ? `Last checked ${activity.gapDays}d ago`
              : "Portfolio & watchlist",
      tone: "neutral",
      nextActionLabel: "Checked · No trade",
    };
  }

  // Software development / projects / competitions
  const openIssuesFromWork = workItems.filter(
    (w) => w.state === "Blocked" || w.state === "Failed verification",
  ).length;
  const openIssues = Math.max(openIssuesFromWork, activity.unresolvedIssueCount || 0);
  const awaitingFromWork = workItems.filter((w) => w.state === "Awaiting verification").length;
  const awaiting = Math.max(awaitingFromWork, activity.awaitingVerificationCount || 0);

  if (openIssues > 0 || awaiting > 0) {
    const parts: string[] = [];
    if (openIssues > 0) {
      parts.push(`${openIssues} unresolved ${openIssues === 1 ? "issue" : "issues"}`);
    }
    if (awaiting > 0) {
      parts.push(`${awaiting} ${awaiting === 1 ? "implementation" : "implementations"} awaiting testing`);
    }
    return {
      statusLine: parts.join(" · "),
      badgeText: awaiting > 0 ? "Needs testing" : `${openIssues} open`,
      tone: awaiting > 0 ? "amber" : "accent",
      nextActionLabel: awaiting > 0 ? "Verify" : "Resume",
    };
  }

  const latestProgress = [...activity.history]
    .reverse()
    .find((h) => h.role === "milestone" || h.role === "resolution" || (h.summary && h.role !== "mention"));
  if (latestProgress?.summary) {
    return {
      statusLine: `Last development · ${shortenStatus(latestProgress.summary, 64)}`,
      tone: "sage",
      nextActionLabel: "Open",
    };
  }

  if (activity.description?.trim()) {
    return {
      statusLine: shortenStatus(activity.description, 72),
      tone: "neutral",
      nextActionLabel: "Open",
    };
  }

  return {
    statusLine: shortenStatus(activity.readableSummary || "Active workspace", 72),
    tone: "neutral",
    nextActionLabel: "Open",
  };
}

function shortPendingHint(title: string): string {
  const lower = title.toLowerCase();
  if (/phone|email|verif/.test(lower)) return "Verification";
  if (/video|showcase|3d/.test(lower)) return "showcase video";
  if (/title/.test(lower)) return "profile title";
  if (/detail/.test(lower)) return "profile details";
  const words = title.split(/\s+/).slice(0, 3).join(" ");
  return words;
}

function shortenStatus(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.55 ? cut.slice(0, idx) : cut).trim() + "…";
}

const capDtfCache = new Map<string, Intl.DateTimeFormat>();

function formatLocalDate(isoOrDate: string | Date, timezone: string): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (!Number.isFinite(dt.getTime())) return String(isoOrDate).slice(0, 10);
  try {
    const tz = timezone || "UTC";
    let fmt = capDtfCache.get(tz);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
      capDtfCache.set(tz, fmt);
    }
    return fmt.format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

export type ContinuitySuggestion = {
  id: string;
  activityId: string;
  activityName: string;
  kind: "verification_open" | "habit_pattern" | "setup_step" | "stale_commitment";
  title: string;
  detail: string;
  reason: string;
  primaryLabel: string;
  secondaryLabel?: string;
  taskId?: string;
  subtaskId?: string;
};

/**
 * Computes explainable, evidence-backed in-app continuity suggestions
 * (e.g. open phone verification while working on showcase video, or voluntary
 * "Forgot" pattern on a habit). NEVER invents deadlines or reminders.
 */
export function computeContinuitySuggestions(
  activities: ReadonlyArray<{
    activity: WorkspaceCapabilityInput;
    resolution: WorkspaceResolution;
    linkedTasks: LinkedTaskLike[];
    childActivities: LinkedChildLike[];
  }>,
  options: { now?: Date; dismissedIds?: ReadonlySet<string> } = {},
): ContinuitySuggestion[] {
  const now = options.now || new Date();
  const dismissed = options.dismissedIds || new Set<string>();
  const out: ContinuitySuggestion[] = [];

  for (const item of activities) {
    const { activity, resolution, linkedTasks, childActivities } = item;

    // 1. Setup activity with an open verification step (especially while working on a related deliverable)
    if (resolution.primaryLayout === "setup" && !resolution.setupTransitionedToClients) {
      const steps = extractSetupSteps(activity, linkedTasks, childActivities);
      const openVerify = steps.find((s) => !s.completed && s.isVerification);
      const openFirst = openVerify || steps.find((s) => !s.completed);
      if (openFirst) {
        const sid = `cont:${activity.id}:step:${openFirst.id}`;
        if (!dismissed.has(sid)) {
          const activeChild = childActivities.find((c) => c.lifecycle === "active");
          out.push({
            id: sid,
            activityId: activity.id,
            activityName: activity.name,
            kind: openVerify ? "verification_open" : "setup_step",
            title: openFirst.title,
            detail: activeChild
              ? `While you're working on ${activeChild.name}, this step in ${activity.name} is still open.`
              : `This step in ${activity.name} is still unfinished.`,
            reason: activeChild
              ? `Related deliverable “${activeChild.name}” is active while this setup step remains unchecked.`
              : "Listed as an open step in your setup checklist.",
            primaryLabel: openVerify ? "Continue verification" : "Continue setup",
            secondaryLabel: "Already done",
            taskId: openFirst.taskId,
            subtaskId: openFirst.subtaskId,
          });
        }
      }
    }

    // 2. Voluntary "Forgot" pattern detection on recurring habits (>= 3 times in last 30 days)
    if (resolution.primaryLayout === "practice" && resolution.practiceSubtype === "personal_habit") {
      const monthMs = now.getTime() - 30 * 86_400_000;
      const forgotCount = activity.history.filter(
        (h) =>
          Date.parse(h.occurredAt) >= monthMs &&
          h.semantics?.kind === "not_performed" &&
          /\bforgot\b/i.test(`${h.summary || ""} ${h.source.quote || ""}`),
      ).length;
      if (forgotCount >= 3) {
        const sid = `cont:${activity.id}:forgot-pattern`;
        if (!dismissed.has(sid)) {
          out.push({
            id: sid,
            activityId: activity.id,
            activityName: activity.name,
            kind: "habit_pattern",
            title: `You mentioned forgetting ${activity.name} ${forgotCount} times this month.`,
            detail: "Would a reminder at a time you choose help?",
            reason: `Based strictly on ${forgotCount} voluntary “Forgot” entries in the past 30 days.`,
            primaryLabel: "Open workspace",
          });
        }
      }
    }
  }

  return out.slice(0, 4);
}
