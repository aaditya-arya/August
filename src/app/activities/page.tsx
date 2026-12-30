"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Archive,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Loader2,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
} from "lucide-react";
import { useBoard } from "@/components/WorkBoard";
import {
  WorkspaceIconPicker,
  type WorkspaceIconSelection,
} from "@/components/WorkspaceIconPicker";
import { runUniverseAction, useActivities } from "@/lib/use-activity-hub";
import { useTasks } from "@/lib/use-tasks";
import {
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
  type WorkspaceCapabilityInput,
} from "@/lib/workspace-capabilities";
import { projectActivityState } from "@/lib/activity-projection";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
import {
  resolveWorkspaceMotif,
  WorkspaceArtThumb,
} from "@/components/WorkspaceArt";
import type { ActivitySummary } from "@august/shared";

const VIEWS = [
  ["active", "Active"],
  ["paused", "Paused & Quiet"],
  ["concluded", "Concluded & Archived"],
  ["universe", "Everything in Universe"],
] as const;

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

function toCapabilityInput(a: ActivitySummary): WorkspaceCapabilityInput {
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

export default function ActivitiesPage() {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("active");
  const { activities, loading, error, refresh } = useActivities(true);
  const { board } = useBoard();
  const { tasks } = useTasks();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [today] = useState(() => new Date());

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  const identityMap = useMemo(
    () => resolveWorkspaceIdentityMap(activities),
    [activities],
  );

  const byId = useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities],
  );

  async function updateWorkspaceIcon(id: string, patch: WorkspaceIconSelection) {
    setBusyId(id);
    try {
      await runUniverseAction("activity_meta", id, JSON.stringify(patch));
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(() => {
    return activities
      .filter((a) => {
        if (view === "universe") return a.lifecycle !== "archived";
        if (view === "concluded") return a.lifecycle === "concluded" || a.lifecycle === "archived";
        if (view === "paused")
          return a.eligibility.eligible && (a.lifecycle === "paused" || a.lifecycle === "dormant");
        const capRes = resolveWorkspaceCapabilities(toCapabilityInput(a), {
          boardItems: board.items,
          explicitFlow: board.flows[a.id],
        });
        if (capRes.primaryLayout === "memory_only") return false;
        return (
          ((a.eligibility.eligible && a.eligibility.tier !== "finite_task") ||
            board.items.some((w) => w.project === a.id)) &&
          a.lifecycle !== "paused" &&
          a.lifecycle !== "dormant" &&
          a.lifecycle !== "concluded" &&
          a.lifecycle !== "archived"
        );
      })
      .sort((a, b) => {
        if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
        const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return b.relevanceScore - a.relevanceScore || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt);
      });
  }, [activities, view, board.items, board.flows]);

  const pinnedList = useMemo(
    () => (view === "active" ? visible.filter((a) => a.pinned) : []),
    [visible, view],
  );
  const otherList = useMemo(
    () => (view === "active" ? visible.filter((a) => !a.pinned) : visible),
    [visible, view],
  );

  async function act(
    action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude" | "promote" | "demote",
    id: string,
  ) {
    setBusyId(id);
    setOpenMenuId(null);
    try {
      await runUniverseAction(action, id, action);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  function renderRow(a: ActivitySummary, idx: number, list: ActivitySummary[]) {
    const capInput = toCapabilityInput(a);
    const projectWork = board.items.filter((w) => w.project === a.id);
    const linkedTasks = matchLinkedTasksForActivity(capInput, tasks);
    const linkedFullTasks = tasks.filter((t) => linkedTasks.some((lt) => lt.id === t.id));
    const childActivities = a.childIds
      .map((cid) => byId.get(cid))
      .filter((c): c is ActivitySummary => Boolean(c));
    const resolution = resolveWorkspaceCapabilities(capInput, {
      boardItems: board.items,
      linkedTasks,
      childActivities,
      explicitFlow: board.flows[a.id],
    });
    const projection = projectActivityState(a, {
      workItems: board.items,
      linkedTasks: linkedFullTasks,
      childActivities,
      explicitFlow: board.flows[a.id],
      timezone,
      now: today,
    });
    const snapshot = summarizeWorkspaceProgress(capInput, {
      resolution,
      workItems: projectWork,
      linkedTasks,
      childActivities,
      timezone,
      now: today,
    });
    const unifiedStatusLine =
      resolution.primaryLayout === "responsibility" || resolution.primaryLayout === "memory_only"
        ? [projection.headline, projection.subline].filter(Boolean).join(" · ") || snapshot.statusLine
        : snapshot.statusLine;

    const badgeCls =
      snapshot.tone === "sage"
        ? "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
        : snapshot.tone === "amber"
          ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
          : snapshot.tone === "accent"
            ? "bg-[var(--accent-soft)] text-accent"
            : "bg-[var(--surface-subtle)] text-muted";

    const motif = resolveWorkspaceMotif({
      layout: resolution.primaryLayout,
      objective: resolution.objective,
      name: a.name,
      kind: a.kind,
      coverTheme: a.coverTheme,
    });
    const emoji = identityMap.get(a.id)?.emoji || null;

    return (
      <div
        key={a.id}
        className="relative py-4 flex items-center justify-between gap-4 group"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <WorkspaceArtThumb motif={motif} emoji={emoji} size={42} />
          <WorkspaceIconPicker
            activity={a}
            resolved={identityMap.get(a.id)}
            size={18}
            compact
            disabled={busyId === a.id}
            onSelect={(patch) => updateWorkspaceIcon(a.id, patch)}
          />
          <Link
            href={`/activities/${encodeURIComponent(a.id)}`}
            className="min-w-0 flex-1"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[16px] font-semibold text-foreground group-hover:text-accent transition-colors truncate">
                {formatWorkspaceDisplayTitle(a.name)}
              </span>
              {a.lifecycle !== "active" && a.lifecycle !== "ongoing" as string && (
                <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] capitalize text-muted shrink-0">
                  {a.lifecycle}
                </span>
              )}
              {snapshot.badgeText && (
                <span className={`hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium shrink-0 ${badgeCls}`}>
                  {snapshot.badgeText}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-0.5 min-w-0">
              <p className="text-sm text-muted truncate">{unifiedStatusLine}</p>
              {snapshot.progressFraction && snapshot.progressFraction.total > 0 && (
                <div
                  aria-hidden="true"
                  className="hidden sm:block h-1.5 w-14 rounded-full bg-[var(--surface-subtle)] overflow-hidden shrink-0"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-300"
                    style={{
                      width: `${Math.round(
                        (snapshot.progressFraction.done / snapshot.progressFraction.total) * 100,
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline text-xs text-muted mr-1 tabular-nums">
            {formatGap(a.gapDays)}
          </span>
          <button
            type="button"
            disabled={busyId === a.id}
            onClick={() => void act(a.pinned ? "unpin" : "pin", a.id)}
            title={a.pinned ? "Unpin from sidebar" : "Pin to sidebar"}
            aria-label={a.pinned ? `Unpin ${a.name}` : `Pin ${a.name}`}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              a.pinned
                ? "text-accent bg-[var(--accent-soft)]"
                : "text-muted/60 hover:text-foreground hover:bg-[var(--surface-subtle)]"
            }`}
          >
            <Pin size={14} />
          </button>
          <button
            type="button"
            aria-label={`Manage ${a.name}`}
            disabled={busyId === a.id}
            onClick={() => setOpenMenuId(openMenuId === a.id ? null : a.id)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <MoreHorizontal size={16} />
          </button>
        </div>

        {openMenuId === a.id && (
          <div className="august-card absolute right-0 top-14 z-20 w-52 rounded-2xl p-1.5 space-y-0.5 text-sm shadow-lg">
            <button
              type="button"
              onClick={() => void act(a.pinned ? "unpin" : "pin", a.id)}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pin size={14} /> {a.pinned ? "Unpin from sidebar" : "Pin to sidebar"}
            </button>
            {idx > 0 && (
              <button
                type="button"
                onClick={async () => {
                  setBusyId(a.id);
                  setOpenMenuId(null);
                  try {
                    await runUniverseAction("reorder", a.id, String(Math.max(0, idx - 1)));
                    await runUniverseAction("reorder", list[idx - 1].id, String(idx));
                    refresh();
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="w-full text-left rounded-lg px-3 py-2 text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Move up
              </button>
            )}
            {idx < list.length - 1 && (
              <button
                type="button"
                onClick={async () => {
                  setBusyId(a.id);
                  setOpenMenuId(null);
                  try {
                    await runUniverseAction("reorder", a.id, String(idx + 1));
                    await runUniverseAction("reorder", list[idx + 1].id, String(idx));
                    refresh();
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="w-full text-left rounded-lg px-3 py-2 text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Move down
              </button>
            )}
            <button
              type="button"
              onClick={() => void act(a.eligibility.eligible ? "demote" : "promote", a.id)}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {a.eligibility.eligible ? (
                <>
                  <ArrowDownCircle size={14} /> Keep in Universe only
                </>
              ) : (
                <>
                  <ArrowUpCircle size={14} /> Show as active workspace
                </>
              )}
            </button>
            {a.lifecycle === "paused" || a.lifecycle === "archived" || a.lifecycle === "dormant" ? (
              <button
                type="button"
                onClick={() => void act("resume", a.id)}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void act("pause", a.id)}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            {a.lifecycle !== "concluded" && (
              <button
                type="button"
                onClick={() => void act("conclude", a.id)}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <CheckCircle2 size={14} /> Mark concluded
              </button>
            )}
            {a.lifecycle !== "archived" && (
              <button
                type="button"
                onClick={() => void act("archive", a.id)}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Archive size={14} /> Archive
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[900px] px-6 py-8 md:px-10 md:py-11 space-y-8">
      <header className="space-y-1">
        <h1 className="text-3xl md:text-[42px] leading-tight font-serif font-medium text-foreground tracking-tight">
          My World
        </h1>
        <p className="text-sm text-muted">
          Everything you&apos;re pursuing, established automatically from your writing and updates.
        </p>
      </header>

      {/* Single clean filter strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Workspace filter">
          {VIEWS.map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={view === val}
              onClick={() => setView(val)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                view === val
                  ? "bg-[var(--accent-soft)] text-accent font-semibold"
                  : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Link
          href="/universe"
          className="text-xs font-medium text-muted hover:text-accent transition-colors"
        >
          Browse Universe collections →
        </Link>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : loading ? (
        <p className="flex items-center gap-2 text-sm text-muted py-8">
          <Loader2 size={16} className="animate-spin text-accent" /> Loading workspaces…
        </p>
      ) : visible.length ? (
        <div className="space-y-8">
          {pinnedList.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                Pinned in sidebar
              </h2>
              <div className="divide-y divide-border/70 border-y border-border/70">
                {pinnedList.map((a, idx) => renderRow(a, idx, pinnedList))}
              </div>
            </section>
          )}

          {otherList.length > 0 && (
            <section className="space-y-2">
              {pinnedList.length > 0 && (
                <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                  Active pursuits
                </h2>
              )}
              <div className="divide-y divide-border/70 border-y border-border/70">
                {otherList.map((a, idx) => renderRow(a, idx, otherList))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted flex flex-col items-center gap-3">
          <Activity size={22} className="text-accent/70" />
          <p>
            Workspaces appear automatically as you write in{" "}
            <Link href="/journal" className="text-accent hover:underline">
              Journal
            </Link>{" "}
            or drop a note in Quick Capture.
          </p>
        </div>
      )}
    </div>
  );
}
