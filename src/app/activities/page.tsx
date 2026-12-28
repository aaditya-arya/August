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
  Plus,
} from "lucide-react";
import { useBoard } from "@/components/WorkBoard";
import {
  WorkspaceIconPicker,
  type WorkspaceIconSelection,
} from "@/components/WorkspaceIconPicker";
import { runUniverseAction, useActivities } from "@/lib/use-activity-hub";
import { inferActivityWorkflow, waiting } from "@/lib/work";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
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

function shorten(text: string, max = 96) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.55 ? cut.slice(0, idx) : cut).trim() + "…";
}

export default function ActivitiesPage({
  initialCreating = false,
}: {
  initialCreating?: boolean;
}) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("active");
  const { activities, loading, error, refresh } = useActivities(true);
  const { board } = useBoard();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState(initialCreating);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newNature, setNewNature] = useState("project");
  const identityMap = useMemo(() => resolveWorkspaceIdentityMap(activities), [activities]);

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
        return (
          (a.eligibility.eligible || board.items.some((w) => w.project === a.id)) &&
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
  }, [activities, view, board.items]);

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
    const projectWork = board.items.filter((w) => w.project === a.id && w.state !== "Completed");
    const needsCheck = projectWork.filter(waiting).length;
    const flow = board.flows[a.id] || inferActivityWorkflow(a);

    const statusLine =
      needsCheck > 0
        ? `${needsCheck} ${needsCheck === 1 ? "item" : "items"} waiting for verification · ${projectWork.length} open`
        : projectWork.length > 0
          ? `${projectWork[0].title}${projectWork.length > 1 ? ` · +${projectWork.length - 1} more` : ""}`
          : a.todayActionSummary ||
            (a.description?.trim() ? shorten(a.description) : shorten(a.readableSummary || a.currentState || ""));

    return (
      <div
        key={a.id}
        className="relative py-4 flex items-center justify-between gap-4 group"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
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
              {a.lifecycle !== "active" && (
                <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] capitalize text-muted shrink-0">
                  {a.lifecycle}
                </span>
              )}
              {flow !== "General" && (
                <span className="hidden sm:inline text-[11px] text-muted/75 shrink-0">
                  {flow}
                </span>
              )}
            </div>
            {statusLine && (
              <p className="text-sm text-muted truncate mt-0.5">{statusLine}</p>
            )}
          </Link>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline text-xs text-muted mr-1">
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
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl md:text-[42px] leading-tight font-serif font-medium text-foreground tracking-tight">
            My World
          </h1>
          <p className="text-sm text-muted">
            Your living workspaces. Pin the ones you use daily to keep them in the sidebar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white dark:text-background cursor-pointer hover:opacity-95"
        >
          <Plus size={15} /> New workspace
        </button>
      </header>

      {creating && (
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <p className="text-sm font-semibold text-foreground">Create a living workspace</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              setBusyId("create");
              try {
                await runUniverseAction(
                  "create_activity",
                  "",
                  JSON.stringify({
                    name: newName.trim(),
                    description: newDesc.trim(),
                    nature: newNature,
                  }),
                );
                setNewName("");
                setNewDesc("");
                setCreating(false);
                refresh();
              } finally {
                setBusyId(null);
              }
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Workspace name (e.g. GestureOS, Job search)"
              maxLength={80}
              required
              className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="One-line purpose (optional)"
              maxLength={240}
              className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
            />
            <div className="flex gap-2">
              <select
                value={newNature}
                onChange={(e) => setNewNature(e.target.value)}
                aria-label="Workspace type"
                className="flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none"
              >
                <option value="project">Project</option>
                <option value="ongoing_activity">Ongoing activity</option>
                <option value="long_term_ambition">Ambition</option>
                <option value="temporary_responsibility">Responsibility</option>
                <option value="research">Research / Learning</option>
                <option value="interest">Personal interest</option>
              </select>
              <button
                type="submit"
                disabled={busyId === "create" || !newName.trim()}
                className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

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
                  Other active workspaces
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
          <p>Nothing here yet. Mention a project in Quick Capture or create a workspace above.</p>
        </div>
      )}
    </div>
  );
}
