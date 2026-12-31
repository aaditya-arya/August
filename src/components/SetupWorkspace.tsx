"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  Link2,
  MoreHorizontal,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Quote,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import {
  resolveWorkspaceMotif,
  WorkspaceArtCover,
  WorkspaceArtPicker,
} from "@/components/WorkspaceArt";
import {
  WorkspaceIconPicker,
  type WorkspaceIconSelection,
} from "@/components/WorkspaceIconPicker";
import {
  notifyUniverseUpdated,
  runUniverseAction,
} from "@/lib/use-activity-hub";
import { type JournalTask } from "@/lib/tasks";
import { sanitizeHttpUrl } from "@/lib/semantic-contract";
import {
  extractSetupSteps,
  type LinkedChildLike,
  type SetupStep,
  type WorkspaceResolution,
} from "@/lib/workspace-capabilities";
import {
  formatWorkspaceDisplayTitle,
  type ResolvedWorkspaceIdentity,
} from "@/lib/workspace-identity";
import type { ActivityRecord, WorkspaceSection } from "@august/shared";

export function SetupWorkspace({
  activity,
  parent,
  childrenActivities,
  linkedTasks,
  resolution,
  resolvedIdentity,
  onRefresh,
  onTaskToggle,
  onSwitchToProjectLayout,
}: {
  activity: ActivityRecord;
  parent: { id: string; name: string } | null;
  childrenActivities: LinkedChildLike[];
  linkedTasks: JournalTask[];
  resolution: WorkspaceResolution;
  resolvedIdentity?: ResolvedWorkspaceIdentity;
  onRefresh: () => void;
  onTaskToggle: (taskId: string, patch: { completed?: boolean; subtasks?: JournalTask["subtasks"] }) => Promise<void>;
  onSwitchToProjectLayout?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [showCapture, setShowCapture] = useState(false);
  const [showOriginalHeader, setShowOriginalHeader] = useState(false);
  const [addingStep, setAddingStep] = useState(false);
  const [newStepText, setNewStepText] = useState("");
  const [addingLink, setAddingLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const savedLinks = useMemo(
    () => (activity.savedLinks || []).filter((l) => Boolean(sanitizeHttpUrl(l.url))),
    [activity.savedLinks],
  );
  const primaryLink = savedLinks[0] || null;

  const displayTitle = formatWorkspaceDisplayTitle(activity.name);
  const steps = useMemo(
    () => extractSetupSteps(activity, linkedTasks, childrenActivities),
    [activity, linkedTasks, childrenActivities],
  );

  // Group steps cleanly (e.g. "Profile setup", "Portfolio")
  const groupedSteps = useMemo(() => {
    const map = new Map<string, SetupStep[]>();
    for (const step of steps) {
      const group = step.group || "Setup";
      const list = map.get(group) || [];
      list.push(step);
      map.set(group, list);
    }
    return [...map.entries()];
  }, [steps]);

  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const waitingCount = steps.filter((s) => !s.completed && s.isVerification).length;
  const readyCount = steps.filter((s) => !s.completed && !s.isVerification).length;
  const nextStep = steps.find((s) => !s.completed) || null;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  async function saveVerificationLink(e: React.FormEvent) {
    e.preventDefault();
    const clean = sanitizeHttpUrl(linkUrl);
    if (!clean) {
      setError("Enter a valid https:// or http:// link.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = [
        {
          id: `link-${Date.now()}`,
          label: linkLabel.trim() || "Setup destination",
          url: clean,
          kind: "portal" as const,
          addedAt: new Date().toISOString(),
        },
        ...savedLinks.filter((l) => l.url !== clean),
      ];
      await runUniverseAction("activity_links", activity.id, JSON.stringify(next));
      setLinkUrl("");
      setLinkLabel("");
      setAddingLink(false);
      setNotice("Saved destination link.");
      notifyUniverseUpdated();
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save link.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSavedLink(id: string) {
    setBusy(true);
    setError(null);
    try {
      const next = savedLinks.filter((l) => l.id !== id);
      await runUniverseAction("activity_links", activity.id, JSON.stringify(next));
      notifyUniverseUpdated();
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove link.");
    } finally {
      setBusy(false);
    }
  }

  const earliestQuote =
    activity.history.find((h) => !h.quickActionId && h.source.quote?.trim())?.source.quote?.trim() ||
    null;

  const headerSubtitle =
    activity.description?.trim() ||
    (resolution.setupTransitionedToClients
      ? "Setup completed — now focused on finding clients and outreach."
      : resolution.capabilities.includes("creative_deliverable")
        ? "Setting up your professional profile and preparing your showcase."
        : "Setting up your account and completing remaining steps.");

  async function saveMeta(patch: Record<string, unknown>) {
    setBusy(true);
    try {
      await runUniverseAction("activity_meta", activity.id, JSON.stringify(patch));
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleIconSelect(patch: WorkspaceIconSelection) {
    await saveMeta(patch);
  }

  async function actLifecycle(action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude") {
    setBusy(true);
    setMenuOpen(false);
    try {
      await runUniverseAction(action, activity.id, action);
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveTitle() {
    const clean = titleDraft.trim();
    setEditingTitle(false);
    if (!clean || clean === activity.name) return;
    setBusy(true);
    try {
      await runUniverseAction("identify", activity.id, clean);
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleStep(step: SetupStep) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      if (step.source === "task_subtask" && step.taskId && step.subtaskId) {
        const parentTask = linkedTasks.find((t) => t.id === step.taskId);
        if (parentTask) {
          const nextSubtasks = parentTask.subtasks.map((st) =>
            st.id === step.subtaskId ? { ...st, completed: !step.completed } : st,
          );
          await onTaskToggle(parentTask.id, { subtasks: nextSubtasks });
          setNotice(
            !step.completed
              ? `Completed “${step.title}”.`
              : `Reopened “${step.title}”.`,
          );
        }
      } else if (step.source === "task" && step.taskId) {
        await onTaskToggle(step.taskId, { completed: !step.completed });
        setNotice(
          !step.completed
            ? `Completed “${step.title}”.`
            : `Reopened “${step.title}”.`,
        );
      } else {
        // Persist checklist toggle directly inside workspaceSections (idempotent & reversible)
        const existingSections: WorkspaceSection[] = activity.workspaceSections || [];
        const targetId = step.sectionId || "sec-setup-checklist";
        const targetSec = existingSections.find((s) => s.id === targetId);
        const now = new Date().toISOString();

        let nextSections: WorkspaceSection[];
        if (targetSec && targetSec.items) {
          nextSections = existingSections.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  updatedAt: now,
                  items: (s.items || []).map((i) =>
                    step.id === `sec:${s.id}:${i.id}` ? { ...i, done: !step.completed } : i,
                  ),
                }
              : s,
          );
        } else {
          // Promote history-extracted steps into a user-owned checklist on first click
          const items = steps
            .filter((s) => s.source === "history")
            .map((s, idx) => ({
              id: `step-${idx + 1}`,
              text: s.title,
              done: s.id === step.id ? !step.completed : s.completed,
            }));
          nextSections = [
            ...existingSections,
            {
              id: targetId,
              title: "Profile setup",
              kind: "checklist",
              items,
              updatedAt: now,
            },
          ];
        }
        await runUniverseAction("workspace_sections", activity.id, JSON.stringify(nextSections));
        setNotice(
          !step.completed
            ? `Completed “${step.title}”.`
            : `Reopened “${step.title}”.`,
        );
        notifyUniverseUpdated();
        onRefresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function addCustomStep(e: React.FormEvent) {
    e.preventDefault();
    const clean = newStepText.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const existingSections: WorkspaceSection[] = activity.workspaceSections || [];
      const targetSec = existingSections.find((s) => s.kind === "checklist");
      const now = new Date().toISOString();
      const newItem = { id: `step-${Date.now()}`, text: clean, done: false };
      const nextSections: WorkspaceSection[] = targetSec
        ? existingSections.map((s) =>
            s.id === targetSec.id
              ? { ...s, items: [...(s.items || []), newItem], updatedAt: now }
              : s,
          )
        : [
            ...existingSections,
            {
              id: "sec-setup-checklist",
              title: "Profile setup",
              kind: "checklist",
              items: [newItem],
              updatedAt: now,
            },
          ];
      await runUniverseAction("workspace_sections", activity.id, JSON.stringify(nextSections));
      setNewStepText("");
      setAddingStep(false);
      setNotice(`Added “${clean}”.`);
      notifyUniverseUpdated();
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  const timeline = activity.history.slice().reverse();

  return (
    <div className="mx-auto w-full max-w-[820px] px-5 py-6 md:px-10 md:py-9 space-y-7">
      {/* Quiet Top Bar */}
      <div className="relative flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link
            href="/world"
            className="hover:text-accent transition-colors inline-flex items-center gap-1"
          >
            <ArrowLeft size={13} /> My World
          </Link>
          {parent && (
            <>
              <span>/</span>
              <Link
                href={`/activities/${encodeURIComponent(parent.id)}`}
                className="text-accent hover:underline"
              >
                {formatWorkspaceDisplayTitle(parent.name)}
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void actLifecycle(activity.pinned ? "unpin" : "pin")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activity.pinned
                ? "bg-[var(--accent-soft)] text-accent"
                : "border border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            <Pin size={13} /> {activity.pinned ? "Pinned" : "Pin to sidebar"}
          </button>
          <button
            type="button"
            aria-label="Workspace options"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-xl border border-border bg-surface p-1.5 text-muted hover:text-foreground cursor-pointer"
          >
            <MoreHorizontal size={16} />
          </button>
        </div>

        {menuOpen && (
          <div className="august-card absolute right-0 top-10 z-30 w-56 rounded-2xl p-1.5 space-y-0.5 text-sm shadow-lg">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setTitleDraft(displayTitle);
                setEditingTitle(true);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pencil size={14} /> Rename
            </button>
            {onSwitchToProjectLayout && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSwitchToProjectLayout();
                }}
                className="w-full text-left rounded-lg px-3 py-2 text-xs text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                Use project layout instead
              </button>
            )}
            <div className="my-1 border-t border-border/60" />
            {activity.lifecycle === "paused" || activity.lifecycle === "archived" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void actLifecycle("resume")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void actLifecycle("pause")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void actLifecycle("conclude")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <CheckCircle2 size={14} /> Mark concluded
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void actLifecycle("archive")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Archive size={14} /> Archive
            </button>
          </div>
        )}
      </div>

      {/* HEADER — Clear Objective with V2 artwork & picker */}
      <div className="relative">
        <WorkspaceArtCover
          motif={resolveWorkspaceMotif({
            id: activity.id,
            layout: "setup",
            objectiveHint: activity.objectiveHint,
            name: activity.name,
            kind: activity.kind,
            coverTheme: activity.coverTheme,
          })}
          hidden={activity.coverTheme === "none"}
        />
        <div className={activity.coverTheme === "none" ? "" : "absolute left-4 bottom-3 z-20"}>
          <WorkspaceArtPicker
            activityName={displayTitle}
            currentMotif={resolveWorkspaceMotif({
              id: activity.id,
              layout: "setup",
              objectiveHint: activity.objectiveHint,
              name: activity.name,
              kind: activity.kind,
              coverTheme: activity.coverTheme,
            })}
            coverTheme={activity.coverTheme}
            disabled={busy}
            onChangeCoverTheme={async (next) => {
              setBusy(true);
              try {
                await runUniverseAction("activity_meta", activity.id, JSON.stringify({ coverTheme: next }));
                notifyUniverseUpdated();
                onRefresh();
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
      <header className="space-y-2.5">
        <div className="flex items-start gap-3.5">
          <WorkspaceIconPicker
            activity={activity}
            resolved={resolvedIdentity}
            size={24}
            disabled={busy}
            onSelect={handleIconSelect}
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveTitle();
                }}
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
                className="group inline-flex items-baseline gap-2 text-3xl md:text-[40px] leading-[1.12] font-serif font-medium text-foreground tracking-tight cursor-text hover:text-accent/90 transition-colors"
              >
                <span>{displayTitle}</span>
                <Pencil
                  size={14}
                  className="opacity-0 group-hover:opacity-45 transition-opacity shrink-0"
                />
              </h1>
            )}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-[15.5px] text-muted leading-relaxed">{headerSubtitle}</p>
              {earliestQuote && (
                <button
                  type="button"
                  onClick={() => setShowOriginalHeader((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-muted/75 hover:text-accent transition-colors cursor-pointer"
                >
                  <Quote size={11} />
                  {showOriginalHeader ? "Hide note" : "Original note"}
                </button>
              )}
            </div>
            {showOriginalHeader && earliestQuote && (
              <blockquote className="mt-2 rounded-2xl bg-[var(--surface-subtle)]/65 border-l-2 border-accent/60 px-3.5 py-2.5 text-sm text-foreground/85 italic">
                “{earliestQuote}”
              </blockquote>
            )}
          </div>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 px-4 py-2.5 text-sm flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={14} /> {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Phase Evolution Banner when setup transitions to client acquisition */}
      {resolution.setupTransitionedToClients && (
        <section
          aria-label="Client acquisition phase"
          className="rounded-3xl bg-[var(--accent-soft)]/50 border border-accent/20 p-5 md:p-6 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              Next phase · Finding clients
            </p>
            <span className="text-xs text-muted">Setup history preserved</span>
          </div>
          <p className="text-[15px] text-foreground/90 leading-relaxed">
            Your profile setup is moving into client acquisition. Record outreach, inquiries, or proposals whenever they happen — nothing is assumed until you log it.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCapture(true)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
            >
              Record outreach or lead
            </button>
          </div>
        </section>
      )}

      {/* Evidence-Backed Setup Checklists & Completion Indicator (NO double-counting!) */}
      <section aria-label="Setup steps" className="space-y-5">
        {totalCount > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-sm font-medium text-foreground">
                  {completedCount} of {totalCount} {totalCount === 1 ? "step" : "steps"} finished
                </span>
                {readyCount > 0 && (
                  <span className="rounded-full bg-[var(--accent-soft)] text-accent px-2 py-0.5 font-medium">
                    Ready · {readyCount}
                  </span>
                )}
                {waitingCount > 0 && (
                  <span className="rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 px-2 py-0.5 font-medium">
                    Waiting · {waitingCount}
                  </span>
                )}
                {completedCount > 0 && (
                  <span className="rounded-full bg-[var(--sage-soft)] text-[var(--sage-ink)] px-2 py-0.5 font-medium">
                    Finished · {completedCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAddingStep((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                <Plus size={12} /> Add step
              </button>
            </div>
            <div
              className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden"
              role="progressbar"
              aria-valuenow={completedCount}
              aria-valuemin={0}
              aria-valuemax={totalCount}
              aria-label="Setup step completion"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {groupedSteps.map(([groupTitle, items]) => (
          <div
            key={groupTitle}
            className="rounded-3xl border border-border/75 bg-surface/90 p-5 md:p-6 space-y-3"
          >
            <h2 className="text-lg font-serif font-medium text-foreground">{groupTitle}</h2>
            <ul className="divide-y divide-border/55">
              {items.map((step) => {
                const isActiveStep = !step.completed && nextStep?.id === step.id;
                const isAwaitingExternal =
                  step.isVerification &&
                  /\b(wait(?:ing)?|pending|sent|submitted|review|approval|otp|response)\b/i.test(
                    `${step.title} ${activity.readableSummary || ""}`,
                  );
                return (
                  <li key={step.id} className="py-3 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleStep(step)}
                        aria-label={
                          step.completed
                            ? `Reopen ${step.title}`
                            : `Complete ${step.title}`
                        }
                        className={`shrink-0 min-h-[36px] min-w-[36px] inline-flex items-center justify-center cursor-pointer transition-colors ${
                          step.completed
                            ? "text-[var(--sage-ink)]"
                            : "text-muted hover:text-accent"
                        }`}
                      >
                        {step.completed ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <span
                          className={`text-[15px] leading-snug block ${
                            step.completed ? "line-through text-muted" : "text-foreground font-medium"
                          }`}
                        >
                          {step.title}
                        </span>
                      </div>
                      {step.completed ? (
                        <span className="ml-auto rounded-full bg-[var(--sage-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sage-ink)] shrink-0">
                          Finished
                        </span>
                      ) : step.isVerification ? (
                        <span className="ml-auto rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 shrink-0">
                          {isAwaitingExternal ? "Awaiting a response" : "Still need to verify"}
                        </span>
                      ) : (
                        <span className="ml-auto rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-muted shrink-0">
                          Ready
                        </span>
                      )}
                    </div>

                    {/* Active step action rendered ONCE directly on its row (no duplicate card!) */}
                    {isActiveStep && !resolution.setupTransitionedToClients && (
                      <div className="pl-11 flex flex-wrap items-center gap-2">
                        {primaryLink && (
                          <a
                            href={primaryLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-white dark:text-background hover:opacity-95"
                          >
                            <ExternalLink size={13} /> Open {primaryLink.label}
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleStep(step)}
                          className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                            primaryLink
                              ? "border border-border bg-surface text-foreground hover:border-accent/50"
                              : "bg-accent text-white dark:text-background hover:opacity-95"
                          }`}
                        >
                          {step.isVerification ? "Mark verified" : "Mark completed"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingLink((v) => !v)}
                          className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                        >
                          <Link2 size={13} /> {primaryLink ? "Links" : "Add link"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCapture((v) => !v)}
                          className="min-h-[40px] rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                        >
                          Record update
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {addingStep && (
          <form
            onSubmit={addCustomStep}
            className="rounded-2xl border border-border bg-surface p-3.5 flex items-center gap-2"
          >
            <input
              type="text"
              autoFocus
              value={newStepText}
              onChange={(e) => setNewStepText(e.target.value)}
              placeholder="Add a setup step…"
              className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={busy || !newStepText.trim()}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
            >
              Add
            </button>
          </form>
        )}
      </section>

      {/* Link editor panel when toggled from the active step row (no duplicate step card!) */}
      {!resolution.setupTransitionedToClients && nextStep && addingLink && (
        <section aria-label="Saved destination link" className="rounded-3xl bg-surface border border-border/75 p-5 space-y-3">
          {addingLink && (
            <form
              onSubmit={saveVerificationLink}
              className="rounded-2xl border border-border bg-surface p-3.5 space-y-2.5"
            >
              <p className="text-xs text-muted">
                Save a portal or verification link (http/https). Opening a link never marks a step done.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://…"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
                />
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Label (e.g. Verification portal)"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy || !linkUrl.trim()}
                  className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
                >
                  Save link
                </button>
                <button
                  type="button"
                  onClick={() => setAddingLink(false)}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              {savedLinks.length > 0 && (
                <ul className="pt-2 border-t border-border/50 space-y-1.5">
                  {savedLinks.map((link) => (
                    <li key={link.id} className="flex items-center justify-between gap-2 text-xs">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-accent hover:underline truncate"
                      >
                        <ExternalLink size={12} /> {link.label}
                      </a>
                      <button
                        type="button"
                        onClick={() => void removeSavedLink(link.id)}
                        aria-label={`Remove ${link.label}`}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </form>
          )}
        </section>
      )}

      {showCapture && (
        <QuickCapture
          prefix={displayTitle}
          placeholder={`Write a quick update (e.g. "Phone verification ho gaya" or "Profile complete ho gayi ab clients dhundhne hai")…`}
          onSaved={() => {
            setShowCapture(false);
            onRefresh();
          }}
        />
      )}

      {/* Related creative deliverables (linked separately, never double-counted as setup steps) */}
      {childrenActivities.length > 0 && (
        <section aria-label="Related work" className="space-y-3">
          <h2 className="text-lg font-serif font-medium text-foreground">Related work</h2>
          <div className="divide-y divide-border/65 border-y border-border/65">
            {childrenActivities.map((child) => (
              <Link
                key={child.id}
                href={`/activities/${encodeURIComponent(child.id)}`}
                className="py-3.5 flex items-center justify-between gap-4 group"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-foreground group-hover:text-accent transition-colors truncate">
                    {formatWorkspaceDisplayTitle(child.name)}
                  </p>
                  {(child.readableSummary || child.currentState) && (
                    <p className="text-xs text-muted truncate mt-0.5">
                      {child.readableSummary || child.currentState}
                    </p>
                  )}
                </div>
                <ArrowRight size={15} className="text-muted group-hover:text-accent shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* History */}
      <section aria-label="History" className="space-y-3 pt-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-serif font-medium text-foreground">History</h2>
          {!showCapture && (
            <button
              type="button"
              onClick={() => setShowCapture(true)}
              className="text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              + Record update
            </button>
          )}
        </div>
        <ol className="divide-y divide-border/65 border-t border-border/65">
          {timeline.slice(0, 20).map((h) => {
            const quoteOpen = openQuoteId === h.observationId;
            const showToggle = Boolean(
              h.source.quote?.trim() &&
                h.summary?.trim() &&
                h.source.quote.trim() !== h.summary.trim(),
            );
            return (
              <li key={h.observationId} className="py-3.5 space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm text-foreground leading-relaxed">
                    {h.summary || h.source.quote}
                  </p>
                  <time className="text-xs text-muted shrink-0 tabular-nums">
                    {format(new Date(h.occurredAt), "d MMM")}
                  </time>
                </div>
                {showToggle && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenQuoteId(quoteOpen ? null : h.observationId)}
                      className="inline-flex items-center gap-1 text-xs text-muted hover:text-accent cursor-pointer"
                    >
                      {quoteOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      {quoteOpen ? "Hide original note" : "Original note"}
                    </button>
                    {quoteOpen && (
                      <blockquote className="mt-2 rounded-xl bg-[var(--surface-subtle)]/70 border-l-2 border-accent/60 px-3 py-2 text-xs text-foreground/85 italic">
                        “{h.source.quote}”
                      </blockquote>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
