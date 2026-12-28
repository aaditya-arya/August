"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  ExternalLink,
  FileText,
  FolderPlus,
  Link2,
  Plus,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useBoard } from "@/components/WorkBoard";
import {
  blank,
  countCareerUpdates,
  inferActivityWorkflow,
  parseReport,
  states,
  waiting,
  workflows,
  type EventData,
  type Flow,
  type WorkItem,
} from "@/lib/work";
import { runUniverseAction } from "@/lib/use-activity-hub";
import type {
  ActivityRecord,
  ResumeContext,
  WorkspaceChecklistItem,
  WorkspaceResourceItem,
  WorkspaceSection,
} from "@august/shared";

function formatRelativeDay(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const now = new Date();
  const d = new Date(ms);
  const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startNow - startThen) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 14) return `${diff} days ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

type StatusVisual = {
  dot: string;
  label: string;
  pillCls: string;
};

function statusVisual(flow: Flow, item: WorkItem): StatusVisual {
  if (flow === "Career") {
    switch (item.kind) {
      case "Offer":
        return { dot: "bg-emerald-500", label: "Offer", pillCls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" };
      case "Interview":
        return { dot: "bg-sky-500", label: "Interview", pillCls: "bg-sky-500/12 text-sky-700 dark:text-sky-300" };
      case "Response":
        return { dot: "bg-violet-500", label: "Response", pillCls: "bg-violet-500/12 text-violet-700 dark:text-violet-300" };
      case "Application":
        return { dot: "bg-amber-500", label: "Applied", pillCls: "bg-amber-500/12 text-amber-700 dark:text-amber-300" };
      case "Rejection":
        return { dot: "bg-zinc-400", label: "Rejected", pillCls: "bg-[var(--surface-subtle)] text-muted" };
      default:
        return { dot: "bg-rose-400", label: "Saved", pillCls: "bg-[var(--accent-soft)] text-accent" };
    }
  }
  switch (item.state) {
    case "Completed":
      return { dot: "bg-emerald-500", label: "Working", pillCls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" };
    case "Awaiting verification":
      return { dot: "bg-amber-500", label: "Needs testing", pillCls: "bg-amber-500/12 text-amber-700 dark:text-amber-300" };
    case "Failed verification":
    case "Blocked":
      return { dot: "bg-rose-500", label: "Issue open", pillCls: "bg-rose-500/12 text-rose-700 dark:text-rose-300" };
    case "Delegated":
      return { dot: "bg-sky-500", label: item.owner ? `With ${item.owner}` : "Delegated", pillCls: "bg-sky-500/12 text-sky-700 dark:text-sky-300" };
    case "In progress":
      return { dot: "bg-sky-500", label: "In progress", pillCls: "bg-sky-500/12 text-sky-700 dark:text-sky-300" };
    default:
      return { dot: "bg-zinc-400", label: "Paused / Planned", pillCls: "bg-[var(--surface-subtle)] text-muted" };
  }
}

const CAREER_STAGES = [
  "Saved position",
  "Application",
  "Response",
  "Interview",
  "Offer",
  "Rejection",
] as const;

const FLOW_HEADINGS: Record<Flow, { title: string; itemLabel: string; addLabel: string; placeholder: string }> = {
  Software: {
    title: "Currently building",
    itemLabel: "Feature",
    addLabel: "Add feature",
    placeholder: "e.g. Voice commands, Window management, AWS deployment…",
  },
  Career: {
    title: "Applications & opportunities",
    itemLabel: "Company & role",
    addLabel: "Add opportunity",
    placeholder: "e.g. Stripe — Backend Engineer Intern",
  },
  Markets: {
    title: "Watchlist & positions",
    itemLabel: "Ticker / Idea",
    addLabel: "Add ticker or idea",
    placeholder: "e.g. Tata Elxsi — waiting for breakout above support",
  },
  Competition: {
    title: "Milestones & deliverables",
    itemLabel: "Deliverable",
    addLabel: "Add deliverable",
    placeholder: "e.g. Problem Statement 3 validation schema",
  },
  Learning: {
    title: "Topics & practice",
    itemLabel: "Topic",
    addLabel: "Add topic",
    placeholder: "e.g. Separable verbs, Everyday train phrases",
  },
  Movies: {
    title: "Watchlist",
    itemLabel: "Title",
    addLabel: "Add title",
    placeholder: "e.g. Movie or game title…",
  },
  Fitness: {
    title: "Sessions & targets",
    itemLabel: "Session",
    addLabel: "Add session",
    placeholder: "e.g. 5km tempo run",
  },
  General: {
    title: "Tracked items",
    itemLabel: "Item",
    addLabel: "Add item",
    placeholder: "What are you tracking here?",
  },
};

export function LivingWorkspace({
  activity,
  resumeContext,
  onRefresh,
  onNotice,
}: {
  activity: ActivityRecord;
  resumeContext: ResumeContext | null;
  onRefresh: () => void;
  onNotice: (text: string) => void;
}) {
  const { board, load: reloadBoard } = useBoard();
  const [busy, setBusy] = useState(false);

  // Structured table add/edit state
  const [addingRow, setAddingRow] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState("");
  const [newState, setNewState] = useState<string>("In progress");
  const [newResource, setNewResource] = useState("");
  const [newNext, setNewNext] = useState("");
  const [expandedWorkId, setExpandedWorkId] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteTargetId, setPasteTargetId] = useState("");

  // User-owned living sections (decisions, problems, resources, custom notes/checklists)
  const [addingDecision, setAddingDecision] = useState(false);
  const [decisionInput, setDecisionInput] = useState("");
  const [addingProblem, setAddingProblem] = useState(false);
  const [problemInput, setProblemInput] = useState("");
  const [addingResource, setAddingResource] = useState(false);
  const [resourceLabel, setResourceLabel] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionKind, setNewSectionKind] = useState<"notes" | "checklist">("checklist");
  const [sectionItemDrafts, setSectionItemDrafts] = useState<Record<string, string>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteBody, setEditingNoteBody] = useState("");

  const flow: Flow = board.flows[activity.id] || inferActivityWorkflow(activity);
  const flowMeta = FLOW_HEADINGS[flow];

  const projectItems = useMemo(
    () => board.items.filter((w) => w.project === activity.id),
    [board.items, activity.id],
  );

  // Hero checkpoint: top item awaiting verification / failed / blocked
  const heroItem = useMemo(
    () =>
      projectItems.find((w) => w.state === "Awaiting verification") ||
      projectItems.find((w) => w.state === "Failed verification" || w.state === "Blocked") ||
      projectItems.find(waiting) ||
      null,
    [projectItems],
  );

  // Career funnel counts combining tracked work rows + logged quick actions + NL semantics
  const careerCounts = useMemo(() => {
    if (flow !== "Career") return null;
    const fromHistory = countCareerUpdates(activity.history);
    const saved = projectItems.filter((w) => ["Opportunity", "Saved position"].includes(w.kind)).length;
    const applied = projectItems.filter((w) => w.kind === "Application").length;
    const responses = projectItems.filter((w) => w.kind === "Response").length;
    const interviews = projectItems.filter((w) => w.kind === "Interview").length;
    const offers = projectItems.filter((w) => w.kind === "Offer").length;
    return {
      saved: saved + fromHistory.opportunities,
      applied: applied + fromHistory.applications,
      responses: responses + fromHistory.responses,
      interviews: interviews + fromHistory.interviews,
      offers: offers + fromHistory.offers,
    };
  }, [flow, projectItems, activity.history]);

  // Recurring / flexible practice stats (zero fabricated missed days)
  const practiceSummary = useMemo(() => {
    let sessions = 0;
    let minutes = 0;
    const days = new Set<string>();
    for (const h of activity.history) {
      if (h.semantics?.kind === "practice_session" && h.semantics.performed && h.source.owner === "self") {
        sessions += h.semantics.unit === "sessions" ? h.semantics.quantity || 1 : 1;
        if (h.semantics.durationMinutes && h.semantics.durationMinutes > 0) {
          minutes += h.semantics.durationMinutes;
        }
        days.add(h.day);
      }
    }
    return { sessions, minutes, practiceDays: days.size };
  }, [activity.history]);

  const sections: WorkspaceSection[] = useMemo(
    () => activity.workspaceSections || [],
    [activity.workspaceSections],
  );

  const userDecisionsSection = sections.find((s) => s.kind === "decisions");
  const userProblemsSection = sections.find((s) => s.kind === "problems");
  const userResourcesSection = sections.find((s) => s.kind === "resources");
  const customSections = sections.filter(
    (s) => s.kind === "notes" || s.kind === "checklist",
  );

  const aiDecisions = resumeContext?.decisions || [];
  const aiProblems = resumeContext?.notWorking || [];
  const aiResources = resumeContext?.relevantResources || [];

  async function saveSections(next: WorkspaceSection[], toast?: string) {
    setBusy(true);
    try {
      await runUniverseAction("workspace_sections", activity.id, JSON.stringify(next));
      if (toast) onNotice(toast);
      onRefresh();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Could not save section.");
    } finally {
      setBusy(false);
    }
  }

  async function postWork(event: EventData, toast: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not update item.");
      }
      window.dispatchEvent(new Event("august-work"));
      await reloadBoard();
      onNotice(toast);
      onRefresh();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Could not save update.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRow(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const defaultKind =
      flow === "Career"
        ? newKind || "Saved position"
        : newKind || workflows[flow][0];
    const targetState =
      flow === "Career"
        ? defaultKind === "Offer" || defaultKind === "Rejection"
          ? "Completed"
          : "In progress"
        : newState;

    await postWork(
      {
        ...blank,
        id: `wk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        project: activity.id,
        title,
        kind: defaultKind,
        state: targetState,
        next: newNext.trim(),
        resource: /^https?:\/\//i.test(newResource.trim()) ? newResource.trim() : "",
        comment: `Added ${defaultKind.toLowerCase()}`,
        operation: "Create",
        version: 0,
      },
      `Added “${title}”.`,
    );
    setNewTitle("");
    setNewKind("");
    setNewNext("");
    setNewResource("");
    setAddingRow(false);
  }

  async function cycleRowStatus(item: WorkItem) {
    if (flow === "Career") {
      const idx = CAREER_STAGES.indexOf(item.kind as (typeof CAREER_STAGES)[number]);
      const nextKind = CAREER_STAGES[(idx + 1) % CAREER_STAGES.length];
      const nextState =
        nextKind === "Offer" || nextKind === "Rejection" ? "Completed" : "In progress";
      await postWork(
        {
          id: item.id,
          project: item.project,
          title: item.title,
          kind: nextKind,
          state: nextState,
          owner: item.owner,
          next: item.next,
          description: item.description,
          resource: item.resource,
          deadline: item.deadline,
          evidence: item.evidence,
          parent: item.parent,
          comment: `Stage changed to ${nextKind}`,
          operation: nextState === "Completed" ? "Complete" : "Update",
          version: item.version,
        },
        `${item.title} → ${nextKind}`,
      );
      return;
    }

    // Software / general quick status cycle: Planned -> In progress -> Awaiting verification -> Completed -> Blocked -> In progress
    if (item.state === "Awaiting verification") {
      await postWork(
        {
          id: item.id,
          project: item.project,
          title: item.title,
          kind: item.kind,
          state: "Completed",
          owner: item.owner,
          next: "",
          description: item.description,
          resource: item.resource,
          deadline: item.deadline,
          evidence: item.evidence,
          parent: item.parent,
          comment: "Verified working",
          operation: "Verified",
          version: item.version,
        },
        `Marked “${item.title}” as working.`,
      );
      return;
    }

    const cycleOrder: Array<{ state: string; op: string; label: string }> = [
      { state: "In progress", op: "Update", label: "In progress" },
      { state: "Awaiting verification", op: "Reported", label: "Needs testing" },
      { state: "Blocked", op: "Update", label: "Issue open" },
      { state: "Planned", op: "Update", label: "Paused / Planned" },
    ];
    if (item.state === "Completed") {
      await postWork(
        {
          id: item.id,
          project: item.project,
          title: item.title,
          kind: item.kind,
          state: "In progress",
          owner: item.owner,
          next: item.next,
          description: item.description,
          resource: item.resource,
          deadline: item.deadline,
          evidence: item.evidence,
          parent: item.parent,
          comment: "Reopened for more work",
          operation: "Reopen",
          version: item.version,
        },
        `Reopened “${item.title}”.`,
      );
      return;
    }
    const cur = cycleOrder.findIndex((c) => c.state === item.state);
    const nextStep = cycleOrder[(cur + 1) % cycleOrder.length];
    await postWork(
      {
        id: item.id,
        project: item.project,
        title: item.title,
        kind: item.kind,
        state: nextStep.state,
        owner: item.owner,
        next: item.next,
        description: item.description,
        resource: item.resource,
        deadline: item.deadline,
        evidence: item.evidence,
        parent: item.parent,
        comment: `Status set to ${nextStep.label}`,
        operation: nextStep.op,
        version: item.version,
      },
      `${item.title} → ${nextStep.label}`,
    );
  }

  async function handlePasteReport(e: React.FormEvent) {
    e.preventDefault();
    const raw = pasteText.trim();
    if (!raw) return;
    const parsedList = parseReport(raw, projectItems);
    const parsed = parsedList[0];
    const target =
      projectItems.find((w) => w.id === pasteTargetId) ||
      (parsed?.id ? projectItems.find((w) => w.id === parsed.id) : undefined);
    const evidence = [parsed?.tests, parsed?.commits].filter(Boolean).join(" · ").slice(0, 480);
    if (target) {
      await postWork(
        {
          id: target.id,
          project: target.project,
          title: target.title,
          kind: target.kind,
          state: "Awaiting verification",
          owner: target.owner || "Agent",
          next: (parsed?.next || target.next || "Test and verify the reported change.").slice(0, 480),
          description: target.description,
          resource: target.resource,
          deadline: target.deadline,
          evidence: evidence || target.evidence,
          parent: target.parent,
          comment: raw,
          operation: "Report",
          version: target.version,
        },
        `Attached report to “${target.title}” — ready for verification.`,
      );
    } else {
      const title = raw.split(/\n/)[0].trim().slice(0, 72) || "Agent update";
      await postWork(
        {
          ...blank,
          id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          project: activity.id,
          title,
          kind: workflows[flow][0],
          state: "Awaiting verification",
          owner: "Agent",
          next: (parsed?.next || "Verify the reported implementation.").slice(0, 480),
          evidence,
          comment: raw,
          operation: "Report",
          version: 0,
        },
        `Captured report “${title}” — awaiting verification.`,
      );
    }
    setPasteText("");
    setPasteTargetId("");
    setPasteOpen(false);
  }

  function upsertBuiltinSection(
    kind: "decisions" | "problems",
    title: string,
    updater: (items: WorkspaceChecklistItem[]) => WorkspaceChecklistItem[],
  ) {
    const existing = sections.find((s) => s.kind === kind);
    const updatedItems = updater(existing?.items || []);
    const now = new Date().toISOString();
    const next = existing
      ? sections.map((s) => (s.id === existing.id ? { ...s, items: updatedItems, updatedAt: now } : s))
      : [...sections, { id: `sec-${kind}`, title, kind, items: updatedItems, updatedAt: now }];
    void saveSections(next);
  }

  function upsertResourcesSection(
    updater: (items: WorkspaceResourceItem[]) => WorkspaceResourceItem[],
  ) {
    const existing = sections.find((s) => s.kind === "resources");
    const updated = updater(existing?.resources || []);
    const now = new Date().toISOString();
    const next = existing
      ? sections.map((s) => (s.id === existing.id ? { ...s, resources: updated, updatedAt: now } : s))
      : [...sections, { id: "sec-resources", title: "Resources", kind: "resources" as const, resources: updated, updatedAt: now }];
    void saveSections(next);
  }

  return (
    <div id="work" className="space-y-9">
      {/* 1. Hero Active Checkpoint Card (Screenshot 6 style — only when something needs verification/attention) */}
      {heroItem && (
        <section
          aria-label="Current checkpoint"
          className="rounded-3xl bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 md:p-7 space-y-4"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            {heroItem.kind.toUpperCase()} ·{" "}
            {heroItem.state === "Awaiting verification"
              ? "READY TO TEST"
              : heroItem.state.toUpperCase()}
          </p>
          <div className="space-y-1.5">
            <h2 className="text-2xl md:text-[26px] font-serif font-medium text-foreground leading-snug">
              {heroItem.title}
            </h2>
            {(heroItem.next || heroItem.comment || heroItem.description) && (
              <p className="text-[15px] text-muted leading-relaxed">
                {heroItem.next || heroItem.comment || heroItem.description}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {heroItem.state === "Awaiting verification" ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postWork(
                      {
                        id: heroItem.id,
                        project: heroItem.project,
                        title: heroItem.title,
                        kind: heroItem.kind,
                        state: "Completed",
                        owner: heroItem.owner,
                        next: "",
                        description: heroItem.description,
                        resource: heroItem.resource,
                        deadline: heroItem.deadline,
                        evidence: heroItem.evidence,
                        parent: heroItem.parent,
                        comment: "Verified directly from workspace.",
                        operation: "Verified",
                        version: heroItem.version,
                      },
                      `Verified “${heroItem.title}”.`,
                    )
                  }
                  className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                >
                  Works now · Mark verified
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postWork(
                      {
                        id: heroItem.id,
                        project: heroItem.project,
                        title: heroItem.title,
                        kind: heroItem.kind,
                        state: "Failed verification",
                        owner: heroItem.owner,
                        next: heroItem.next,
                        description: heroItem.description,
                        resource: heroItem.resource,
                        deadline: heroItem.deadline,
                        evidence: heroItem.evidence,
                        parent: heroItem.parent,
                        comment: "Still broken on verification.",
                        operation: "Failed",
                        version: heroItem.version,
                      },
                      `Marked “${heroItem.title}” as still broken.`,
                    )
                  }
                  className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/50 cursor-pointer disabled:opacity-50"
                >
                  Still broken
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void postWork(
                    {
                      id: heroItem.id,
                      project: heroItem.project,
                      title: heroItem.title,
                      kind: heroItem.kind,
                      state: "Completed",
                      owner: heroItem.owner,
                      next: "",
                      description: heroItem.description,
                      resource: heroItem.resource,
                      deadline: heroItem.deadline,
                      evidence: heroItem.evidence,
                      parent: heroItem.parent,
                      comment: "Completed from checkpoint",
                      operation: heroItem.owner ? "Verified" : "Complete",
                      version: heroItem.version,
                    },
                    `Completed “${heroItem.title}”.`,
                  )
                }
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                Mark resolved
              </button>
            )}
          </div>
        </section>
      )}

      {/* 1b. Flexible Recurrence & Practice Strip (for recurring habits/practices) */}
      {(activity.recurrencePreference || practiceSummary.sessions > 0) && (
        <section
          aria-label="Practice cadence"
          className="rounded-2xl bg-[var(--surface-subtle)]/70 border border-border/60 px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
        >
          <div className="space-y-0.5">
            {activity.recurrencePreference && (
              <p className="font-medium text-foreground">
                Preference: <span className="capitalize">{activity.recurrencePreference.frequency}</span>
                {activity.recurrencePreference.flexible ? " (flexible)" : ""}
              </p>
            )}
            {activity.recurrencePreference?.flexibilityNote && (
              <p className="text-xs text-muted">{activity.recurrencePreference.flexibilityNote}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
            <span className="rounded-xl bg-surface px-3 py-1.5 text-foreground border border-border/60 tabular-nums">
              {practiceSummary.sessions === 0
                ? "0 sessions recorded yet"
                : `${practiceSummary.sessions} ${practiceSummary.sessions === 1 ? "session" : "sessions"}`}
            </span>
            {practiceSummary.minutes > 0 && (
              <span className="rounded-xl bg-[var(--sage-soft)] px-3 py-1.5 text-[var(--sage-ink)] tabular-nums">
                {practiceSummary.minutes} min total
              </span>
            )}
            {practiceSummary.practiceDays > 0 && (
              <span className="rounded-xl bg-surface px-3 py-1.5 text-muted border border-border/60 tabular-nums">
                {practiceSummary.practiceDays} {practiceSummary.practiceDays === 1 ? "practice day" : "practice days"}
              </span>
            )}
          </div>
        </section>
      )}

      {/* 2. Career Funnel Strip (only for Career workspaces with real numbers) */}
      {careerCounts &&
        careerCounts.saved +
          careerCounts.applied +
          careerCounts.responses +
          careerCounts.interviews +
          careerCounts.offers >
          0 && (
          <section aria-label="Application funnel" className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { label: "Saved", val: careerCounts.saved },
              { label: "Applied", val: careerCounts.applied },
              { label: "Responses", val: careerCounts.responses },
              { label: "Interviews", val: careerCounts.interviews },
              { label: "Offers", val: careerCounts.offers },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-[var(--surface-subtle)]/70 border border-border/60 px-4 py-3"
              >
                <p className="text-2xl font-serif font-medium text-foreground tabular-nums">
                  {stat.val}
                </p>
                <p className="text-xs text-muted mt-0.5">{stat.label}</p>
              </div>
            ))}
          </section>
        )}

      {/* 3. Living Structured Tracker Table (Notion-calm, 1-click status cycle, inline add) */}
      <section aria-labelledby="living-table-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="living-table-heading"
            className="text-xl font-serif font-medium text-foreground tracking-tight"
          >
            {flowMeta.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPasteOpen((v) => !v);
                setAddingRow(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground hover:border-accent/50 transition-colors cursor-pointer"
            >
              <ClipboardPaste size={13} /> Paste report
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingRow((v) => !v);
                setPasteOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white dark:hover:text-background transition-colors cursor-pointer"
            >
              <Plus size={13} /> {flowMeta.addLabel}
            </button>
          </div>
        </div>

        {/* Paste Agent Report / Screenshot Summary Drawer */}
        {pasteOpen && (
          <form
            onSubmit={handlePasteReport}
            className="rounded-2xl border border-border bg-surface p-4 space-y-3"
          >
            <p className="text-xs text-muted">
              Paste an AI agent report, commit summary, or update — August extracts what changed and marks it ready to verify.
            </p>
            {projectItems.length > 0 && (
              <select
                value={pasteTargetId}
                onChange={(e) => setPasteTargetId(e.target.value)}
                aria-label="Attach report to item"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none"
              >
                <option value="">Create a new tracked item from this report</option>
                {projectItems
                  .filter((w) => w.state !== "Completed")
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      Attach to: {w.title} ({w.state})
                    </option>
                  ))}
              </select>
            )}
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="e.g. Fixed maximize window command in Firefox. Pending manual test on Debian XFCE…"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy || !pasteText.trim()}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
              >
                Save as ready to test
              </button>
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-xl px-3 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Inline Add Row Form */}
        {addingRow && (
          <form
            onSubmit={handleCreateRow}
            className="rounded-2xl border border-border bg-surface p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                autoFocus
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={flowMeta.placeholder}
                className="sm:col-span-6 rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
              {flow === "Career" ? (
                <select
                  value={newKind || "Saved position"}
                  onChange={(e) => setNewKind(e.target.value)}
                  aria-label="Stage"
                  className="sm:col-span-3 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none"
                >
                  {CAREER_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={newState}
                  onChange={(e) => setNewState(e.target.value)}
                  aria-label="Status"
                  className="sm:col-span-3 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none"
                >
                  <option value="In progress">In progress</option>
                  <option value="Awaiting verification">Needs testing</option>
                  <option value="Completed">Working</option>
                  <option value="Blocked">Issue open</option>
                  <option value="Planned">Paused / Planned</option>
                </select>
              )}
              <input
                type="url"
                value={newResource}
                onChange={(e) => setNewResource(e.target.value)}
                placeholder="Link (optional)"
                className="sm:col-span-3 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                value={newNext}
                onChange={(e) => setNewNext(e.target.value)}
                placeholder="Next step or note (optional)…"
                className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy || !newTitle.trim()}
                  className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setAddingRow(false)}
                  className="rounded-xl px-3 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Borderless Notion-calm Table */}
        {projectItems.length > 0 ? (
          <div className="overflow-x-auto border-y border-border/70">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/60 text-xs font-medium text-muted">
                  <th className="py-2.5 pr-4 font-medium">{flowMeta.itemLabel}</th>
                  <th className="py-2.5 px-3 font-medium whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-3 font-medium text-right whitespace-nowrap">Last change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-[15px]">
                {projectItems.map((item) => {
                  const vis = statusVisual(flow, item);
                  const isOpen = expandedWorkId === item.id;
                  return (
                    <tr key={item.id} className="group align-top">
                      <td colSpan={3} className="p-0">
                        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-3">
                          <div className="min-w-0 pr-2">
                            <button
                              type="button"
                              onClick={() => setExpandedWorkId(isOpen ? null : item.id)}
                              className="inline-flex items-center gap-2 text-left font-medium text-foreground hover:text-accent transition-colors cursor-pointer max-w-full"
                            >
                              {isOpen ? (
                                <ChevronDown size={14} className="shrink-0 text-muted" />
                              ) : (
                                <ChevronRight size={14} className="shrink-0 text-muted/60" />
                              )}
                              <span className="truncate">{item.title}</span>
                            </button>
                            {item.next && !isOpen && (
                              <p className="pl-5.5 text-xs text-muted truncate mt-0.5">
                                {item.next}
                              </p>
                            )}
                          </div>

                          <div className="px-1">
                            <button
                              type="button"
                              disabled={busy}
                              title="Click to advance status"
                              onClick={() => void cycleRowStatus(item)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-85 cursor-pointer ${vis.pillCls}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${vis.dot}`} />
                              {vis.label}
                            </button>
                          </div>

                          <div className="pl-2 text-right text-xs text-muted whitespace-nowrap">
                            {formatRelativeDay(item.at)}
                          </div>
                        </div>

                        {isOpen && (
                          <div className="pb-4 pl-6 pr-2 space-y-3 text-sm border-t border-border/40 pt-3">
                            {item.next && (
                              <p className="text-foreground/85">
                                <span className="text-xs font-medium text-muted mr-2">Next:</span>
                                {item.next}
                              </p>
                            )}
                            {item.resource && (
                              <a
                                href={item.resource}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
                              >
                                <ExternalLink size={12} /> {item.resource}
                              </a>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {states.map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={busy || item.state === st}
                                  onClick={() =>
                                    void postWork(
                                      {
                                        id: item.id,
                                        project: item.project,
                                        title: item.title,
                                        kind: item.kind,
                                        state: st,
                                        owner:
                                          st === "Delegated"
                                            ? item.owner || "Agent"
                                            : item.owner,
                                        next: st === "Completed" ? "" : item.next,
                                        description: item.description,
                                        resource: item.resource,
                                        deadline: item.deadline,
                                        evidence: item.evidence,
                                        parent: item.parent,
                                        comment: `Moved to ${st}`,
                                        operation:
                                          st === "Completed"
                                            ? "Verified"
                                            : st === "Failed verification"
                                              ? "Failed"
                                              : st === "Awaiting verification"
                                                ? "Reported"
                                                : item.state === "Completed"
                                                  ? "Reopen"
                                                  : "Update",
                                        version: item.version,
                                      },
                                      `${item.title} → ${st}`,
                                    )
                                  }
                                  className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                                    item.state === st
                                      ? "bg-[var(--accent-soft)] text-accent"
                                      : "bg-[var(--surface-subtle)] text-muted hover:text-foreground"
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border/80 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {flow === "Career"
                ? "Track specific companies, saved roles, interviews and links right here."
                : flow === "Markets"
                  ? "Keep your active tickers, setups and watchlist ideas in one clean table."
                  : `Nothing tracked in ${flowMeta.title.toLowerCase()} yet — add your first item or paste an agent report.`}
            </p>
            <button
              type="button"
              onClick={() => setAddingRow(true)}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer"
            >
              + {flowMeta.addLabel}
            </button>
          </div>
        )}
      </section>

      {/* 4. Living Editable Decisions, Unresolved Problems & Resources */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Recent decisions (AI-extracted + user-added) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-serif font-medium text-foreground">Decisions</h2>
            <button
              type="button"
              onClick={() => setAddingDecision((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent cursor-pointer"
            >
              <Plus size={13} /> Add
            </button>
          </div>
          {addingDecision && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = decisionInput.trim();
                if (!text) return;
                upsertBuiltinSection("decisions", "Decisions", (items) => [
                  ...items,
                  { id: `dec-${Date.now()}`, text, done: false },
                ]);
                setDecisionInput("");
                setAddingDecision(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={decisionInput}
                onChange={(e) => setDecisionInput(e.target.value)}
                placeholder="e.g. Switched to a local language model…"
                className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                Add
              </button>
            </form>
          )}
          {aiDecisions.length > 0 || (userDecisionsSection?.items?.length ?? 0) > 0 ? (
            <ul className="space-y-2 text-[14.5px] text-foreground/90">
              {(userDecisionsSection?.items || []).map((item) => (
                <li key={item.id} className="group flex items-start justify-between gap-2">
                  <span className="leading-snug">· {item.text}</span>
                  <button
                    type="button"
                    aria-label="Remove decision"
                    onClick={() =>
                      upsertBuiltinSection("decisions", "Decisions", (list) =>
                        list.filter((x) => x.id !== item.id),
                      )
                    }
                    className="opacity-0 group-hover:opacity-100 text-muted hover:text-foreground cursor-pointer p-0.5"
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
              {aiDecisions.slice(-5).map((d, i) => (
                <li key={`ai-dec-${i}`} className="leading-snug text-foreground/85">
                  · {d.summary}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No decisions recorded yet.</p>
          )}
        </section>

        {/* Unresolved problems (AI-extracted + user-added with 1-click resolve) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-1.5">
              Unresolved problems
            </h2>
            <button
              type="button"
              onClick={() => setAddingProblem((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent cursor-pointer"
            >
              <Plus size={13} /> Add
            </button>
          </div>
          {addingProblem && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = problemInput.trim();
                if (!text) return;
                upsertBuiltinSection("problems", "Unresolved problems", (items) => [
                  ...items,
                  { id: `prob-${Date.now()}`, text, done: false },
                ]);
                setProblemInput("");
                setAddingProblem(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={problemInput}
                onChange={(e) => setProblemInput(e.target.value)}
                placeholder="e.g. Maximize command fails on Hinglish…"
                className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                Add
              </button>
            </form>
          )}
          {aiProblems.length > 0 || (userProblemsSection?.items?.length ?? 0) > 0 ? (
            <ul className="space-y-2 text-[14.5px]">
              {(userProblemsSection?.items || []).map((item) => (
                <li key={item.id} className="group flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      upsertBuiltinSection("problems", "Unresolved problems", (list) =>
                        list.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)),
                      )
                    }
                    className={`inline-flex items-start gap-2 text-left cursor-pointer ${
                      item.done ? "line-through text-muted" : "text-foreground/90"
                    }`}
                  >
                    {item.done ? (
                      <CheckSquare size={15} className="mt-0.5 shrink-0 text-[var(--sage-ink)]" />
                    ) : (
                      <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-500" />
                    )}
                    <span className="leading-snug">{item.text}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Remove problem"
                    onClick={() =>
                      upsertBuiltinSection("problems", "Unresolved problems", (list) =>
                        list.filter((x) => x.id !== item.id),
                      )
                    }
                    className="opacity-0 group-hover:opacity-100 text-muted hover:text-foreground cursor-pointer p-0.5"
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
              {aiProblems.map((p, i) => (
                <li key={`ai-prob-${i}`} className="flex items-start gap-2 text-foreground/85">
                  <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-500" />
                  <span className="leading-snug">{p.summary}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No open problems right now.</p>
          )}
        </section>
      </div>

      {/* 5. Resources & Links (user-owned + shortcuts + AI-extracted) */}
      <section className="space-y-3 pt-2 border-t border-border/60">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-serif font-medium text-foreground">Resources</h2>
          <button
            type="button"
            onClick={() => setAddingResource((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent cursor-pointer"
          >
            <Plus size={13} /> Add link or resource
          </button>
        </div>

        {addingResource && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const label = resourceLabel.trim();
              if (!label) return;
              const url = /^https?:\/\//i.test(resourceUrl.trim()) ? resourceUrl.trim() : undefined;
              upsertResourcesSection((list) => [
                ...list,
                { id: `res-${Date.now()}`, label, ...(url ? { url } : {}) },
              ]);
              setResourceLabel("");
              setResourceUrl("");
              setAddingResource(false);
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2"
          >
            <input
              type="text"
              autoFocus
              required
              value={resourceLabel}
              onChange={(e) => setResourceLabel(e.target.value)}
              placeholder="Label (e.g. GitHub Repo, Broker, Docs)"
              className="sm:col-span-5 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
            />
            <input
              type="url"
              value={resourceUrl}
              onChange={(e) => setResourceUrl(e.target.value)}
              placeholder="https://… (optional)"
              className="sm:col-span-5 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
            >
              Save
            </button>
          </form>
        )}

        {(activity.shortcuts?.length || 0) > 0 ||
        (userResourcesSection?.resources?.length || 0) > 0 ||
        aiResources.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {(activity.shortcuts || []).map((sc) => (
              <a
                key={`sc-${sc.id}`}
                href={sc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-foreground hover:border-accent hover:text-accent transition-colors"
              >
                <ExternalLink size={13} className="text-accent" /> {sc.label}
              </a>
            ))}
            {(userResourcesSection?.resources || []).map((r) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-foreground"
              >
                {r.url ? (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-accent"
                  >
                    <Link2 size={13} className="text-accent" /> {r.label}
                  </a>
                ) : (
                  <span>{r.label}</span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${r.label}`}
                  onClick={() =>
                    upsertResourcesSection((list) => list.filter((x) => x.id !== r.id))
                  }
                  className="text-muted hover:text-foreground cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            {aiResources.map((r) => (
              <span
                key={`ai-res-${r}`}
                className="rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-muted"
              >
                {r}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Add repositories, docs, job portals or notes here.</p>
        )}
      </section>

      {/* 6. Custom User-Owned Sections (Notes & Checklists) */}
      {customSections.map((sec) => (
        <section key={sec.id} className="space-y-3 pt-4 border-t border-border/60">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
              {sec.kind === "notes" ? (
                <FileText size={15} className="text-muted" />
              ) : (
                <CheckSquare size={15} className="text-muted" />
              )}
              {sec.title}
            </h2>
            <button
              type="button"
              aria-label={`Delete ${sec.title}`}
              onClick={() =>
                void saveSections(
                  sections.filter((s) => s.id !== sec.id),
                  `Removed “${sec.title}”.`,
                )
              }
              className="text-xs text-muted hover:text-rose-500 cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 size={12} /> Remove
            </button>
          </div>

          {sec.kind === "notes" ? (
            editingNoteId === sec.id ? (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  autoFocus
                  value={editingNoteBody}
                  onChange={(e) => setEditingNoteBody(e.target.value)}
                  placeholder="Write anything you want to keep on this workspace…"
                  className="w-full rounded-2xl border border-border bg-surface p-4 text-[15px] leading-relaxed text-foreground outline-none focus:border-accent"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const next = sections.map((s) =>
                        s.id === sec.id
                          ? { ...s, body: editingNoteBody, updatedAt: new Date().toISOString() }
                          : s,
                      );
                      void saveSections(next, "Saved note.");
                      setEditingNoteId(null);
                    }}
                    className="rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNoteId(null)}
                    className="rounded-xl px-3 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => {
                  setEditingNoteId(sec.id);
                  setEditingNoteBody(sec.body || "");
                }}
                className="rounded-2xl bg-[var(--surface-subtle)]/50 px-4 py-3.5 text-[15px] leading-relaxed text-foreground/90 whitespace-pre-wrap cursor-text hover:bg-[var(--surface-subtle)] transition-colors"
              >
                {sec.body?.trim() ? sec.body : <span className="text-muted">Click to write notes…</span>}
              </div>
            )
          ) : (
            <div className="space-y-2.5">
              <ul className="space-y-2">
                {(sec.items || []).map((item) => (
                  <li key={item.id} className="group flex items-start justify-between gap-2 text-[15px]">
                    <button
                      type="button"
                      onClick={() => {
                        const next = sections.map((s) =>
                          s.id === sec.id
                            ? {
                                ...s,
                                items: (s.items || []).map((x) =>
                                  x.id === item.id ? { ...x, done: !x.done } : x,
                                ),
                                updatedAt: new Date().toISOString(),
                              }
                            : s,
                        );
                        void saveSections(next);
                      }}
                      className={`inline-flex items-start gap-2.5 text-left cursor-pointer ${
                        item.done ? "line-through text-muted" : "text-foreground"
                      }`}
                    >
                      {item.done ? (
                        <Check size={16} className="mt-0.5 shrink-0 text-[var(--sage-ink)]" />
                      ) : (
                        <Square size={15} className="mt-0.5 shrink-0 text-muted" />
                      )}
                      <span>{item.text}</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => {
                        const next = sections.map((s) =>
                          s.id === sec.id
                            ? {
                                ...s,
                                items: (s.items || []).filter((x) => x.id !== item.id),
                                updatedAt: new Date().toISOString(),
                              }
                            : s,
                        );
                        void saveSections(next);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-muted hover:text-foreground cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = (sectionItemDrafts[sec.id] || "").trim();
                  if (!text) return;
                  const next = sections.map((s) =>
                    s.id === sec.id
                      ? {
                          ...s,
                          items: [...(s.items || []), { id: `ci-${Date.now()}`, text, done: false }],
                          updatedAt: new Date().toISOString(),
                        }
                      : s,
                  );
                  setSectionItemDrafts((prev) => ({ ...prev, [sec.id]: "" }));
                  void saveSections(next);
                }}
                className="flex gap-2 pt-1"
              >
                <input
                  type="text"
                  value={sectionItemDrafts[sec.id] || ""}
                  onChange={(e) =>
                    setSectionItemDrafts((prev) => ({ ...prev, [sec.id]: e.target.value }))
                  }
                  placeholder={`Add item to ${sec.title}…`}
                  className="flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-foreground hover:text-accent cursor-pointer"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </section>
      ))}

      {/* + Add Custom Section Control */}
      <div className="pt-2">
        {!addingSection ? (
          <button
            type="button"
            onClick={() => setAddingSection(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent transition-colors cursor-pointer"
          >
            <FolderPlus size={14} /> Add section (notes or checklist)
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const title = newSectionTitle.trim();
              if (!title) return;
              const created: WorkspaceSection = {
                id: `custom-${Date.now()}`,
                title,
                kind: newSectionKind,
                ...(newSectionKind === "notes" ? { body: "" } : { items: [] }),
                updatedAt: new Date().toISOString(),
              };
              void saveSections([...sections, created], `Added section “${title}”.`);
              setNewSectionTitle("");
              setAddingSection(false);
              if (newSectionKind === "notes") {
                setEditingNoteId(created.id);
                setEditingNoteBody("");
              }
            }}
            className="rounded-2xl border border-border bg-surface p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              autoFocus
              required
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="Section title (e.g. Architecture notes, Pre-submission checklist)"
              className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-sm outline-none focus:border-accent"
            />
            <select
              value={newSectionKind}
              onChange={(e) => setNewSectionKind(e.target.value as "notes" | "checklist")}
              aria-label="Section type"
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none"
            >
              <option value="checklist">Checklist</option>
              <option value="notes">Notes</option>
            </select>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setAddingSection(false)}
                className="rounded-xl px-3 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
