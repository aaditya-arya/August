"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Loader2,
  MoreHorizontal,
  Palette,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Sparkles,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { CustomActionBuilder } from "@/components/CustomActionBuilder";
import { ActivityProgressCard } from "@/components/ActivityProgressCard";
import { LivingWorkspace } from "@/components/LivingWorkspace";
import { PracticeWorkspace } from "@/components/PracticeWorkspace";
import { SetupWorkspace } from "@/components/SetupWorkspace";
import { ResponsibilityWorkspace } from "@/components/ResponsibilityWorkspace";
import { MemoryOnlyWorkspace } from "@/components/MemoryOnlyWorkspace";
import {
  WorkspaceIconPicker,
  type WorkspaceIconSelection,
} from "@/components/WorkspaceIconPicker";
import { useBoard } from "@/components/WorkBoard";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useActivities,
  useActivityDetail,
} from "@/lib/use-activity-hub";
import { inferQuickActionFromLabel, type ActivityQuickAction } from "@/lib/quick-actions";
import {
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
} from "@/lib/workspace-capabilities";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
import {
  resolveWorkspaceMotif,
  WorkspaceArtCover,
  WorkspaceArtPicker,
} from "@/components/WorkspaceArt";
import { blank, inferActivityWorkflow, workflows, type Flow } from "@/lib/work";
import { updateTask, useTasks } from "@/lib/use-tasks";

const COLOR_SWATCHES = [
  { key: "rose", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  { key: "emerald", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  { key: "sky", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { key: "amber", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { key: "violet", cls: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  { key: "teal", cls: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
];

function normalizeCompare(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

type TapReceipt = {
  noteId?: string;
  text: string;
  isMajorMilestone?: boolean;
};

export default function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { detail, loading, error, refresh } = useActivityDetail(decodeURIComponent(id));
  const { activities: allActivities } = useActivities(true);
  const { tasks } = useTasks();
  const { board, load: reloadBoard } = useBoard();
  const identityMap = useMemo(
    () => resolveWorkspaceIdentityMap(allActivities),
    [allActivities],
  );

  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [addingAction, setAddingAction] = useState(false);
  const [removingActions, setRemovingActions] = useState(false);

  // Inline editable title & subtitle (User Ownership!)
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingSubtitle, setEditingSubtitle] = useState(false);
  const [subtitleDraft, setSubtitleDraft] = useState("");

  // Optional note prompt for actions with requestOptionalNote (NEVER forced!)
  const [pendingAction, setPendingAction] = useState<ActivityQuickAction | null>(null);
  const [optionalNote, setOptionalNote] = useState("");
  const [actionCount, setActionCount] = useState(1);
  const [receipt, setReceipt] = useState<TapReceipt | null>(null);

  // Timeline expand state for repeated same-day actions & quotes
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);
  const [today] = useState(() => new Date());

  const activity = detail?.activity;

  const activeQuickActionDefs: ActivityQuickAction[] = useMemo(() => {
    if (!activity) return [];
    if (activity.quickActionDefs?.length) return activity.quickActionDefs;
    if (activity.quickActions?.length) return activity.quickActions.map(inferQuickActionFromLabel);
    if (activity.suggestedQuickActionDefs?.length) return activity.suggestedQuickActionDefs;
    return (activity.suggestedQuickActions || []).map(inferQuickActionFromLabel);
  }, [activity]);

  const associatedTasks = useMemo(() => {
    if (!activity) return [];
    const token = activity.name.toLowerCase().trim();
    if (!token) return [];
    return tasks
      .filter(
        (t) =>
          !t.completed &&
          (t.title.toLowerCase().includes(token) ||
            t.content.toLowerCase().includes(token) ||
            t.tags.some((tag) => tag.toLowerCase() === token)),
      )
      .slice(0, 5);
  }, [activity, tasks]);

  // Group repeated same-day identical quick-action presses cleanly
  const groupedTimeline = useMemo(() => {
    if (!activity) return [];
    const reversed = activity.history.slice().reverse();
    const result: Array<
      | { kind: "single"; entry: (typeof reversed)[number] }
      | {
          kind: "repeat";
          key: string;
          label: string;
          day: string;
          entries: typeof reversed;
        }
    > = [];

    for (const entry of reversed) {
      const prev = result.at(-1);
      const actionLabel = entry.quickActionLabel?.trim();
      if (
        actionLabel &&
        !entry.progress &&
        !entry.outcome &&
        prev &&
        ((prev.kind === "repeat" && prev.label === actionLabel && prev.day === entry.day) ||
          (prev.kind === "single" &&
            prev.entry.quickActionLabel?.trim() === actionLabel &&
            prev.entry.day === entry.day &&
            !prev.entry.progress &&
            !prev.entry.outcome))
      ) {
        if (prev.kind === "repeat") {
          prev.entries.push(entry);
        } else {
          result[result.length - 1] = {
            kind: "repeat",
            key: `${entry.day}:${actionLabel}:${prev.entry.observationId}`,
            label: actionLabel,
            day: entry.day,
            entries: [prev.entry, entry],
          };
        }
      } else {
        result.push({ kind: "single", entry });
      }
    }
    return result;
  }, [activity]);

  async function act(
    action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude" | "promote" | "demote",
  ) {
    if (!activity) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      await runUniverseAction(action, activity.id, action);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveTitle() {
    if (!activity) return;
    const clean = titleDraft.trim();
    setEditingTitle(false);
    if (!clean || clean === activity.name) return;
    setBusy(true);
    try {
      await runUniverseAction("identify", activity.id, clean);
      setReceipt({ text: `Renamed workspace to “${clean}”.` });
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveSubtitle() {
    if (!activity) return;
    const clean = subtitleDraft.trim();
    setEditingSubtitle(false);
    if (!clean || clean === (activity.description || "")) return;
    setBusy(true);
    try {
      await runUniverseAction("description", activity.id, clean.slice(0, 260));
      setReceipt({ text: "Updated workspace description." });
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function switchWorkflow(nextFlow: Flow) {
    if (!activity) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      const res = await fetch("/api/work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...blank,
          id: `flow-${activity.id}-${Date.now()}`,
          project: activity.id,
          title: nextFlow,
          kind: nextFlow,
          state: "Completed",
          operation: "Workflow",
          version: 0,
        }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event("august-work"));
        await reloadBoard();
        setReceipt({ text: `Workspace layout set to ${nextFlow}.` });
      }
    } finally {
      setBusy(false);
    }
  }

  async function executeQuickAction(
    actionDef: ActivityQuickAction,
    noteText = "",
    count = 1,
  ) {
    if (!activity || busy) return;
    setBusy(true);
    setPendingAction(null);
    setOptionalNote("");
    try {
      const eventId = `${activity.id}:${actionDef.id}:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const res = await runUniverseAction(
        "quick_action_log",
        activity.id,
        JSON.stringify({
          actionId: actionDef.id,
          label: actionDef.label,
          behavior: actionDef.behavior,
          nextState: actionDef.nextState,
          setsVerificationPending: actionDef.setsVerificationPending,
          clearsVerificationPending: actionDef.clearsVerificationPending,
          incrementCounter: actionDef.incrementCounter,
          createFollowUp: actionDef.createFollowUp,
          count: actionDef.incrementCounter ? count : 1,
          note: noteText.trim() || undefined,
          eventId,
          occurredAt: new Date().toISOString(),
        }),
      );
      const ack =
        typeof res?.acknowledgement === "string" && res.acknowledgement.trim()
          ? res.acknowledgement.trim()
          : noteText.trim()
            ? `Logged “${actionDef.label}” — ${noteText.trim()}`
            : `Logged “${actionDef.label}”`;
      setReceipt({
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        text: ack,
        isMajorMilestone: Boolean(res?.isMajorMilestone),
      });
      notifyUniverseUpdated();
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function undoLastTap() {
    if (!receipt?.noteId || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(receipt.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setReceipt(null);
        notifyUniverseUpdated();
        refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveQuickActions(next: ActivityQuickAction[]) {
    if (!activity) return;
    setBusy(true);
    try {
      await runUniverseAction("quick_actions", activity.id, JSON.stringify(next));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveMeta(patch: Record<string, unknown>) {
    if (!activity) return;
    setBusy(true);
    try {
      await runUniverseAction("activity_meta", activity.id, JSON.stringify(patch));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleIconSelect(patch: WorkspaceIconSelection) {
    await saveMeta(patch);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[920px] px-6 py-12 text-sm text-muted flex items-center gap-2.5">
        <Loader2 size={16} className="animate-spin text-accent" /> Opening workspace…
      </div>
    );
  }

  if (error || !detail || !activity) {
    return (
      <div className="mx-auto max-w-[920px] px-6 py-12 space-y-4">
        <Link href="/world" className="inline-flex items-center gap-2 text-sm text-accent hover:underline">
          <ArrowLeft size={15} /> Back to My World
        </Link>
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">
          {error || "Workspace not found."}
        </p>
      </div>
    );
  }

  const { parent, children, resumeContext } = detail;
  const activeFlow = board.flows[activity.id] || inferActivityWorkflow(activity);
  const resolvedIdentity = identityMap.get(activity.id);

  // Separate life area, objective, phase, and composable capabilities (never category-only!)
  const linkedTasks = matchLinkedTasksForActivity(activity, tasks);
  const resolution = resolveWorkspaceCapabilities(activity, {
    boardItems: board.items,
    linkedTasks,
    childActivities: children,
    explicitFlow: board.flows[activity.id],
  });

  if (resolution.primaryLayout === "memory_only") {
    return (
      <MemoryOnlyWorkspace
        activity={activity}
        onRefresh={refresh}
      />
    );
  }

  if (resolution.primaryLayout === "responsibility") {
    return (
      <ResponsibilityWorkspace
        activity={activity}
        linkedTasks={linkedTasks as typeof tasks}
        resolvedIdentity={resolvedIdentity}
        onRefresh={refresh}
        onTaskToggle={async (taskId, patch) => {
          await updateTask(taskId, patch);
          refresh();
        }}
      />
    );
  }

  if (resolution.primaryLayout === "setup") {
    return (
      <SetupWorkspace
        activity={activity}
        parent={parent}
        childrenActivities={children}
        linkedTasks={linkedTasks as typeof tasks}
        resolution={resolution}
        resolvedIdentity={resolvedIdentity}
        onRefresh={refresh}
        onTaskToggle={async (taskId, patch) => {
          await updateTask(taskId, patch);
          refresh();
        }}
        onSwitchToProjectLayout={() => void switchWorkflow("Software")}
      />
    );
  }

  if (resolution.primaryLayout === "practice") {
    return (
      <PracticeWorkspace
        activity={activity}
        parent={parent}
        resolvedIdentity={resolvedIdentity}
        onRefresh={refresh}
        onSwitchToProjectLayout={() => void switchWorkflow("General")}
      />
    );
  }

  const displayTitle = formatWorkspaceDisplayTitle(activity.name);
  const subtitle =
    activity.description?.trim() ||
    activity.readableSummary ||
    activity.currentState ||
    "";

  // Deduplicate "Planned next" so it NEVER repeats the subtitle verbatim!
  const showPlannedNext =
    resumeContext?.plannedNext.status === "specified" &&
    Boolean(resumeContext.plannedNext.summary) &&
    !normalizeCompare(subtitle).includes(normalizeCompare(resumeContext.plannedNext.summary || ""));

  // Check if history only has 1 entry that is identical to the subtitle (prevent 3x repetition!)
  const isSingleIntroHistory =
    groupedTimeline.length === 1 &&
    groupedTimeline[0].kind === "single" &&
    normalizeCompare(groupedTimeline[0].entry.summary || groupedTimeline[0].entry.source.quote) ===
      normalizeCompare(subtitle);

  return (
    <div className="mx-auto w-full max-w-[920px] px-6 py-8 md:px-10 md:py-11 space-y-9">
      {/* Top quiet breadcrumb & controls */}
      <div className="relative flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link href="/world" className="hover:text-accent transition-colors inline-flex items-center gap-1">
            <ArrowLeft size={13} /> My World
          </Link>
          {parent && (
            <>
              <span>/</span>
              <Link
                href={`/activities/${encodeURIComponent(parent.id)}`}
                className="text-accent hover:underline"
              >
                {parent.name}
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(activity.pinned ? "unpin" : "pin")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activity.pinned
                ? "bg-[var(--accent-soft)] text-accent"
                : "border border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            <Pin size={13} /> {activity.pinned ? "Pinned in sidebar" : "Pin to sidebar"}
          </button>
          <button
            type="button"
            aria-label="Workspace settings"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-xl border border-border bg-surface p-1.5 text-muted hover:text-foreground cursor-pointer"
          >
            <MoreHorizontal size={16} />
          </button>
        </div>

        {menuOpen && (
          <div className="august-card absolute right-0 top-10 z-20 w-60 rounded-2xl p-1.5 space-y-0.5 text-sm shadow-lg">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setCustomizeOpen((v) => !v);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Palette size={14} /> Icon, color &amp; template
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setTitleDraft(activity.name);
                setEditingTitle(true);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pencil size={14} /> Rename workspace
            </button>
            <div className="my-1 border-t border-border/60" />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setMenuOpen(false);
                setBusy(true);
                try {
                  await runUniverseAction(
                    "hide_from_home",
                    activity.id,
                    activity.hiddenFromHome ? "off" : "on",
                  );
                  refresh();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {activity.hiddenFromHome ? "Show on Home again" : "Hide from Home"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(activity.eligibility.eligible ? "demote" : "promote")}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {activity.eligibility.eligible ? "Keep in Universe only" : "Promote to active workspace"}
            </button>
            {activity.lifecycle === "paused" || activity.lifecycle === "archived" || activity.lifecycle === "dormant" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void act("resume")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume workspace
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void act("pause")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void act("conclude")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <CheckCircle2 size={14} /> Mark concluded
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act("archive")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Archive size={14} /> Archive
            </button>
          </div>
        )}
      </div>

      {/* Consistent V2 Local Art Cover + Clickable Artwork Picker */}
      {(() => {
        const projectMotif = resolveWorkspaceMotif({
          id: activity.id,
          layout: resolution.primaryLayout,
          objectiveHint: activity.objectiveHint,
          nature: activity.nature,
          name: activity.name,
          kind: activity.kind,
          coverTheme: activity.coverTheme,
        });
        return (
          <div className="relative">
            <WorkspaceArtCover motif={projectMotif} hidden={activity.coverTheme === "none"} />
            <div className={activity.coverTheme === "none" ? "" : "absolute left-4 bottom-3 z-20"}>
              <WorkspaceArtPicker
                activityName={formatWorkspaceDisplayTitle(activity.name)}
                currentMotif={projectMotif}
                coverTheme={activity.coverTheme}
                disabled={busy}
                onChangeCoverTheme={async (next) => {
                  setBusy(true);
                  try {
                    await runUniverseAction("activity_meta", activity.id, JSON.stringify({ coverTheme: next }));
                    notifyUniverseUpdated();
                    refresh();
                  } finally {
                    setBusy(false);
                  }
                }}
                trigger={
                  <span className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-surface/90 backdrop-blur-sm border border-border/75 px-3 py-1 text-xs font-medium text-foreground hover:border-accent/50 shadow-xs">
                    {activity.coverTheme === "none" ? "+ Add artwork" : "Change artwork"}
                  </span>
                }
              />
            </div>
          </div>
        );
      })()}

      {/* Inline Editable Workspace Header (Screenshot 6 calm editorial typography) */}
      <header className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
          {activity.lifecycle !== "active" ? ` · ${activity.lifecycle.toUpperCase()}` : ""}
        </p>

        <div className="flex items-start gap-3.5">
          <div className="mt-1">
            <WorkspaceIconPicker
              activity={activity}
              resolved={resolvedIdentity}
              size={22}
              disabled={busy}
              onSelect={handleIconSelect}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveTitle();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => void saveTitle()}
                  maxLength={80}
                  className="w-full text-3xl md:text-4xl font-serif font-medium text-foreground bg-transparent border-b border-accent outline-none"
                />
              </form>
            ) : (
              <h1
                onClick={() => {
                  setTitleDraft(displayTitle);
                  setEditingTitle(true);
                }}
                title="Click to rename"
                className="group inline-flex items-baseline gap-2.5 text-3xl md:text-[42px] leading-[1.15] font-serif font-medium text-foreground tracking-tight cursor-text hover:text-accent/90 transition-colors"
              >
                <span>{displayTitle}</span>
                <Pencil size={15} className="opacity-0 group-hover:opacity-50 transition-opacity shrink-0" />
              </h1>
            )}

            {editingSubtitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveSubtitle();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={subtitleDraft}
                  onChange={(e) => setSubtitleDraft(e.target.value)}
                  onBlur={() => void saveSubtitle()}
                  maxLength={240}
                  placeholder="Add a short one-line purpose for this workspace…"
                  className="w-full text-[15px] text-muted bg-transparent border-b border-accent outline-none py-0.5"
                />
              </form>
            ) : (
              <p
                onClick={() => {
                  setSubtitleDraft(subtitle);
                  setEditingSubtitle(true);
                }}
                title="Click to edit description"
                className="text-[15.5px] text-muted leading-relaxed cursor-text hover:text-foreground/85 transition-colors"
              >
                {subtitle || "Click to add a short description for this workspace…"}
              </p>
            )}

            {activity.todayActionSummary && (
              <p className="text-xs font-semibold text-accent pt-0.5">
                {activity.todayActionSummary}
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Optional tucked Identity & Template Drawer */}
      {customizeOpen && (
        <section className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Workspace identity &amp; layout</h2>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Done
            </button>
          </div>
          <div className="flex flex-wrap gap-6">
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Accent</p>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => void saveMeta({ color: c.key })}
                    className={`rounded-xl px-3 py-1.5 text-xs capitalize font-medium cursor-pointer ${c.cls} ${
                      activity.color === c.key ? "ring-1 ring-accent" : ""
                    }`}
                  >
                    {c.key}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Table template</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(workflows) as Flow[]).map((fl) => (
                  <button
                    key={fl}
                    type="button"
                    onClick={() => void switchWorkflow(fl)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      activeFlow === fl
                        ? "bg-[var(--accent-soft)] text-accent font-semibold"
                        : "bg-[var(--surface-subtle)] text-muted hover:text-foreground"
                    }`}
                  >
                    {fl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Instant feedback receipt with Undo */}
      {receipt && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2 ${
            receipt.isMajorMilestone
              ? "bg-[var(--accent-soft)] text-accent ring-1 ring-accent/30"
              : "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
          }`}
        >
          <span className="flex items-center gap-2">
            {receipt.isMajorMilestone ? <Sparkles size={15} /> : <Check size={15} />}
            {receipt.text}
          </span>
          <div className="flex items-center gap-3 text-xs">
            {receipt.noteId && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void undoLastTap()}
                className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
              >
                <Undo2 size={12} /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Quiet Planned Next callout ONLY if distinct from the subtitle */}
      {showPlannedNext && resumeContext?.plannedNext.summary && (
        <div className="rounded-2xl bg-[var(--surface-subtle)]/65 px-4 py-3 text-sm flex items-baseline gap-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent shrink-0">
            Next
          </span>
          <span className="text-foreground/90">{resumeContext.plannedNext.summary}</span>
        </div>
      )}

      {/* Living Editable Workspace Core: Hero Checkpoint + Structured Table + Decisions/Problems/Resources/Custom Sections */}
      <LivingWorkspace
        activity={activity}
        resumeContext={resumeContext}
        onRefresh={refresh}
        onNotice={(text) => setReceipt({ text })}
      />

      {/* Low-Effort 1-Tap Actions & Quick Update Strip */}
      <section className="space-y-4 pt-4 border-t border-border/60">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-serif font-medium text-foreground">Quick log</h2>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setAddingAction((v) => !v)}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline cursor-pointer"
            >
              <Plus size={13} /> Custom button
            </button>
            <button
              type="button"
              onClick={() => setRemovingActions((v) => !v)}
              className="text-muted hover:text-foreground cursor-pointer"
            >
              {removingActions ? "Done" : "Edit"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeQuickActionDefs.map((def) => (
            <div
              key={def.id + def.label}
              className="inline-flex items-center rounded-xl border border-border bg-surface overflow-hidden"
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (def.requestOptionalNote) {
                    setPendingAction(def);
                    setOptionalNote("");
                    setActionCount(1);
                  } else {
                    void executeQuickAction(def);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-foreground hover:bg-[var(--accent-soft)] hover:text-accent transition-colors cursor-pointer"
              >
                <Zap size={13} className="opacity-65" />
                {def.label}
              </button>
              {removingActions && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove ${def.label}`}
                  onClick={() =>
                    void saveQuickActions(
                      activeQuickActionDefs.filter((x) => x.label !== def.label),
                    )
                  }
                  className="pr-2.5 py-2 text-muted hover:text-foreground cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))}
        </div>

        {pendingAction && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeQuickAction(
                pendingAction,
                optionalNote,
                pendingAction.incrementCounter ? actionCount : 1,
              );
            }}
            className="rounded-2xl bg-[var(--surface-subtle)]/70 p-4 space-y-2.5 border border-border/60"
          >
            <p className="text-xs font-medium text-foreground">
              Logging “{pendingAction.label}” — optional note:
            </p>
            {pendingAction.incrementCounter && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">Count:</span>
                {[1, 2, 3, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={actionCount === count}
                    onClick={() => setActionCount(count)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      actionCount === count
                        ? "bg-accent text-white dark:text-background"
                        : "august-pill"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                autoFocus
                value={optionalNote}
                onChange={(e) => setOptionalNote(e.target.value)}
                placeholder="Company, ticker, or quick note (optional)…"
                className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
                >
                  {optionalNote.trim() ? "Save" : "Log now"}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="rounded-xl px-3 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {addingAction && (
          <CustomActionBuilder
            onAdd={async (newAction) => {
              const deduped = activeQuickActionDefs.filter(
                (a) => a.label.toLowerCase() !== newAction.label.toLowerCase(),
              );
              await saveQuickActions([...deduped, newAction]);
            }}
            onClose={() => setAddingAction(false)}
          />
        )}

        <QuickCapture
          prefix={activity.name}
          placeholder={`Drop a quick update, decision or note for ${activity.name}…`}
          onSaved={refresh}
        />
      </section>

      {/* Progress over time — ONLY renders when real milestones/progress/outcomes/actions exist (never "1 Interactions"!) */}
      {detail.progressProfile && (
        <ActivityProgressCard profile={detail.progressProfile} activityName={activity.name} />
      )}

      {/* Associated finite tasks & nested workspaces */}
      {associatedTasks.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-border/60">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-serif font-medium text-foreground">Open tasks</h2>
            <Link href="/tasks" className="text-xs text-accent hover:underline">
              All tasks →
            </Link>
          </div>
          <ul className="space-y-2">
            {associatedTasks.map((t) => (
              <li key={t.id} className="flex items-start gap-2.5 text-sm">
                <button
                  type="button"
                  onClick={() => void updateTask(t.id, { completed: true })}
                  aria-label={`Complete ${t.title}`}
                  className="mt-0.5 text-accent hover:opacity-80 cursor-pointer shrink-0"
                >
                  <Circle size={16} />
                </button>
                <span className="text-foreground leading-snug">{t.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {children.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-border/60">
          <h2 className="text-lg font-serif font-medium text-foreground">Sub-areas</h2>
          <div className="divide-y divide-border/60 border-y border-border/60">
            {children.map((c) => (
              <Link
                key={c.id}
                href={`/activities/${encodeURIComponent(c.id)}`}
                className="py-3 flex items-center justify-between gap-4 group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground group-hover:text-accent truncate">
                    {c.name}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {c.readableSummary || c.currentState}
                  </p>
                </div>
                <span className="text-xs text-muted shrink-0">Open →</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Chronological History & Evolution — zero repetition when only the origin intro exists */}
      <section className="space-y-3 pt-4 border-t border-border/60">
        <h2 className="text-xl font-serif font-medium text-foreground">History</h2>
        {isSingleIntroHistory && groupedTimeline[0].kind === "single" ? (
          <p className="text-sm text-muted">
            First captured on{" "}
            {new Date(groupedTimeline[0].entry.occurredAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
            . New updates, decisions and verified work will appear here chronologically.
          </p>
        ) : (
          <div className="divide-y divide-border/60 border-t border-border/60">
            {groupedTimeline.map((row) => {
              if (row.kind === "repeat") {
                const isExpanded = Boolean(expandedGroups[row.key]);
                return (
                  <div key={row.key} className="py-4 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[15px] font-medium text-foreground">
                        {row.label} {row.entries.length} times{" "}
                        <span className="font-normal text-muted">
                          on{" "}
                          {new Date(`${row.day}T00:00:00Z`).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [row.key]: !prev[row.key],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            Hide <ChevronUp size={13} />
                          </>
                        ) : (
                          <>
                            Expand ({row.entries.length}) <ChevronDown size={13} />
                          </>
                        )}
                      </button>
                    </div>
                    {isExpanded && (
                      <ul className="space-y-1.5 pl-3 border-l-2 border-border text-sm text-muted">
                        {row.entries.map((e) => (
                          <li key={e.observationId}>
                            <span className="text-xs font-mono mr-2">
                              {new Date(e.occurredAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            <span className="text-foreground/90">{e.summary || e.source.quote}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              }

              const h = row.entry;
              return (
                <article key={h.observationId} className="py-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {new Date(h.occurredAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {" · "}
                      {new Date(h.occurredAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {h.eventCategory === "effort" && !h.progress && (
                        <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-amber-700 dark:text-amber-300 font-medium">
                          Effort
                        </span>
                      )}
                      {h.progress && (
                        <span className="rounded-full bg-[var(--sage-soft)] px-2 py-0.5 text-[var(--sage-ink)] font-medium">
                          {h.eventCategory === "milestone" ? "Milestone" : "Progress"}
                        </span>
                      )}
                      {h.outcome && (
                        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-accent font-medium">
                          Outcome
                        </span>
                      )}
                      {h.role === "decision" && (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-muted font-medium">
                          Decision
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[15px] leading-relaxed text-foreground">
                    {h.summary || h.source.quote}
                  </p>
                  {h.source.quote && h.summary && h.source.quote.trim() !== h.summary.trim() && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenQuoteId(openQuoteId === h.observationId ? null : h.observationId)
                        }
                        className="text-xs text-muted hover:text-accent cursor-pointer"
                      >
                        {openQuoteId === h.observationId ? "Hide original note" : "Original note"}
                      </button>
                      {openQuoteId === h.observationId && (
                        <blockquote className="mt-2 text-sm text-muted border-l-2 border-accent pl-3">
                          {h.source.quote}
                        </blockquote>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
