"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Palette,
  Pause,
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
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useActivityDetail,
} from "@/lib/use-activity-hub";
import { inferQuickActionFromLabel, type ActivityQuickAction } from "@/lib/quick-actions";
import { Workspace } from "@/components/WorkBoard";
import { updateTask, useTasks } from "@/lib/use-tasks";

const COLOR_SWATCHES = [
  { key: "rose", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  { key: "emerald", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  { key: "sky", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { key: "amber", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { key: "violet", cls: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  { key: "teal", cls: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
];

const ICON_PRESETS = ["🚀", "📈", "💼", "🧠", "⚡", "📚", "🎯", "🛠️"];

function badgeTone(color?: string) {
  return (
    COLOR_SWATCHES.find((c) => c.key === color)?.cls ||
    "bg-[var(--accent-soft)] text-accent"
  );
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
  const { tasks } = useTasks();

  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [addingAction, setAddingAction] = useState(false);
  const [removingActions, setRemovingActions] = useState(false);

  // Optional note prompt for actions with requestOptionalNote (NEVER forced!)
  const [pendingAction, setPendingAction] = useState<ActivityQuickAction | null>(null);
  const [optionalNote, setOptionalNote] = useState("");
  const [actionCount, setActionCount] = useState(1);
  const [receipt, setReceipt] = useState<TapReceipt | null>(null);

  // Identity & shortcuts editor state
  const [shortcutLabel, setShortcutLabel] = useState("");
  const [shortcutUrl, setShortcutUrl] = useState("");

  // Timeline expand state for repeated same-day actions & quotes
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);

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

  // Group repeated same-day identical quick-action presses cleanly (Part 7 Example 2)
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

  async function saveMeta(patch: { icon?: string; color?: string; shortcuts?: Array<{ id: string; label: string; url: string }> }) {
    if (!activity) return;
    setBusy(true);
    try {
      await runUniverseAction("activity_meta", activity.id, JSON.stringify(patch));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-12 text-base text-muted flex items-center gap-2.5">
        <Loader2 size={18} className="animate-spin text-accent" /> Loading context…
      </div>
    );
  }

  if (error || !detail || !activity) {
    return (
      <div className="mx-auto max-w-[1320px] px-6 py-12 space-y-4">
        <Link href="/world" className="inline-flex items-center gap-2 text-base text-accent hover:underline">
          <ArrowLeft size={16} /> Back to My World
        </Link>
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">
          {error || "Activity not found."}
        </p>
      </div>
    );
  }

  const { parent, children, resumeContext } = detail;
  const shortcuts = activity.shortcuts || [];

  return (
    <div className="mx-auto w-full max-w-[1320px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      {/* Top navigation & tucked Manage menu */}
      <div className="relative flex items-center justify-between gap-4">
        <Link href="/world" className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent">
          <ArrowLeft size={16} /> My World
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => act(activity.pinned ? "unpin" : "pin")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium cursor-pointer ${
              activity.pinned ? "bg-[var(--accent-soft)] text-accent" : "august-pill"
            }`}
          >
            <Pin size={14} /> {activity.pinned ? "Pinned" : "Pin"}
          </button>
          <button
            type="button"
            aria-label="Manage activity"
            onClick={() => setMenuOpen((v) => !v)}
            className="august-pill rounded-xl p-2 cursor-pointer"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        {menuOpen && (
          <div className="august-card absolute right-0 top-12 z-20 w-56 rounded-xl p-1.5 space-y-0.5 text-sm">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setCustomizeOpen((v) => !v);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Palette size={14} /> Icon, color &amp; shortcuts
            </button>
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
              {activity.hiddenFromHome ? "Show on Home again" : "Hide from Home (sensitive)"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setMenuOpen(false);
                setBusy(true);
                try {
                  await runUniverseAction(
                    "exclude_discovery",
                    activity.id,
                    activity.excludedFromDiscovery ? "off" : "on",
                  );
                  refresh();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {activity.excludedFromDiscovery ? "Include in Discover" : "Exclude from Discover"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act(activity.eligibility.eligible ? "demote" : "promote")}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {activity.eligibility.eligible ? "Keep in Universe only" : "Show on Home"}
            </button>
            {activity.lifecycle === "paused" || activity.lifecycle === "archived" || activity.lifecycle === "dormant" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => act("resume")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume activity
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => act("pause")}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => act("conclude")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <CheckCircle2 size={14} /> Mark concluded
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act("archive")}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Archive size={14} /> Archive
            </button>
          </div>
        )}
      </div>

      {/* Header with personal identity */}
      <header className="space-y-2">
        {parent && (
          <Link
            href={`/activities/${encodeURIComponent(parent.id)}`}
            className="text-sm font-medium text-accent hover:underline"
          >
            Part of {parent.name}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-3.5">
          <span
            aria-hidden="true"
            className={`flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-semibold ${badgeTone(
              activity.color,
            )}`}
          >
            {activity.icon || activity.name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-3xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
                {activity.name}
              </h1>
              {activity.lifecycle !== "active" && (
                <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs capitalize text-muted">
                  {activity.lifecycle}
                </span>
              )}
            </div>
            {activity.todayActionSummary && (
              <p className="text-sm font-medium text-accent">{activity.todayActionSummary}</p>
            )}
          </div>
        </div>
      </header>
      <Workspace
        key={activity.id}
        activity={activity}
        tasks={associatedTasks}
        history={activity.history}
      />

      {/* Optional tucked Identity & Shortcuts drawer */}
      {customizeOpen && (
        <section className="august-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Identity &amp; external shortcuts</h2>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted">Icon</p>
              <div className="flex flex-wrap gap-1.5">
                {ICON_PRESETS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => void saveMeta({ icon: ic })}
                    className={`h-9 w-9 rounded-xl text-base flex items-center justify-center cursor-pointer ${
                      activity.icon === ic ? "bg-[var(--accent-soft)] ring-1 ring-accent" : "august-pill"
                    }`}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-muted">Color</p>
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
          </div>

          <div className="space-y-2.5 pt-2 border-t border-border/60">
            <p className="text-xs text-muted">Saved external shortcuts (e.g. Open broker, GitHub, Portal)</p>
            {shortcuts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {shortcuts.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs"
                  >
                    {s.label}
                    <button
                      type="button"
                      aria-label={`Remove ${s.label}`}
                      onClick={() =>
                        void saveMeta({ shortcuts: shortcuts.filter((x) => x.id !== s.id) })
                      }
                      className="text-muted hover:text-foreground cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const lbl = shortcutLabel.trim();
                const url = shortcutUrl.trim();
                if (!lbl || !/^https?:\/\//i.test(url)) return;
                setShortcutLabel("");
                setShortcutUrl("");
                void saveMeta({
                  shortcuts: [
                    ...shortcuts,
                    { id: `sc-${Date.now()}`, label: lbl.slice(0, 40), url },
                  ],
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <input
                type="text"
                value={shortcutLabel}
                onChange={(e) => setShortcutLabel(e.target.value)}
                placeholder="Label (e.g. Open broker)"
                className="rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
              />
              <input
                type="url"
                value={shortcutUrl}
                onChange={(e) => setShortcutUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={!shortcutLabel.trim() || !/^https?:\/\//i.test(shortcutUrl.trim())}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background disabled:opacity-40 cursor-pointer"
              >
                Add shortcut
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Main workspace: Context Continuation + 1-Tap Actions + Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-5 space-y-6">
          {resumeContext && (
            <section className="august-card rounded-2xl p-6 space-y-5">
              <h2 className="text-xl font-serif font-medium text-foreground">Where you left off</h2>
              <div className="space-y-4 text-[15px]">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">Latest</p>
                  <p className="text-foreground mt-1 leading-relaxed">
                    {resumeContext.lastDoing?.summary || "Nothing recorded yet."}
                  </p>
                </div>
                {resumeContext.lastAccomplished && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[var(--sage-ink)]">
                      Last win
                    </p>
                    <p className="text-foreground mt-1 leading-relaxed">
                      {resumeContext.lastAccomplished.summary}
                    </p>
                  </div>
                )}
                {resumeContext.plannedNext.status === "specified" && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-accent">
                      Planned next
                    </p>
                    <p className="text-foreground mt-1 leading-relaxed">
                      {resumeContext.plannedNext.summary}
                    </p>
                  </div>
                )}
              </div>

              {resumeContext.notWorking.length > 0 && (
                <div className="pt-4 border-t border-border/70 space-y-2">
                  <p className="text-sm font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertCircle size={15} /> Still open
                  </p>
                  <ul className="space-y-1.5 text-sm text-foreground/90">
                    {resumeContext.notWorking.map((n, i) => (
                      <li key={i}>· {n.summary}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resumeContext.decisions.length > 0 && (
                <div className="pt-4 border-t border-border/70 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">Decisions</p>
                  <ul className="space-y-1.5 text-sm text-foreground/90">
                    {resumeContext.decisions.slice(-3).map((d, i) => (
                      <li key={i}>· {d.summary}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resumeContext.relevantResources.length > 0 && (
                <div className="pt-4 border-t border-border/70 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted">Resources</p>
                  <div className="flex flex-wrap gap-1.5">
                    {resumeContext.relevantResources.map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs text-muted"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {detail.progressProfile && (
            <ActivityProgressCard
              profile={detail.progressProfile}
              activityName={activity.name}
            />
          )}

          {associatedTasks.length > 0 && (
            <section className="august-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Associated tasks</h2>
                <Link href="/tasks" className="text-xs text-accent hover:underline">
                  All tasks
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
                      <Circle size={17} />
                    </button>
                    <span className="text-foreground leading-snug">{t.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {children.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-serif font-medium text-foreground">Nested activities</h2>
              <div className="space-y-2.5">
                {children.map((c) => (
                  <Link
                    key={c.id}
                    href={`/activities/${encodeURIComponent(c.id)}`}
                    className="august-card august-card-interactive block rounded-2xl p-4 space-y-1"
                  >
                    <span className="text-base font-medium text-foreground block truncate">
                      {c.name}
                    </span>
                    <p className="text-sm text-muted line-clamp-2">
                      {c.readableSummary || c.currentState}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: 1-tap instant actions + Shortcuts + Quick update + Expandable Timeline */}
        <div className="xl:col-span-7 space-y-6">
          <section className="august-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">Quick actions</h2>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setAddingAction((v) => !v)}
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline cursor-pointer"
                >
                  <Plus size={13} /> Custom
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
              {shortcuts.map((sc) => (
                <a
                  key={sc.id}
                  href={sc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:border-accent transition-colors"
                >
                  <ExternalLink size={13} className="text-accent" /> {sc.label}
                </a>
              ))}

              {activeQuickActionDefs.filter(def=>removingActions || !(def.setsVerificationPending||def.clearsVerificationPending||/^(progress made|awaiting verification|tested successfully|issue discovered|progress reported|tested successfully)$/i.test(def.label.trim()))).map((def) => (
                <div
                  key={def.id + def.label}
                  className="inline-flex items-center rounded-full bg-[var(--surface-subtle)] overflow-hidden"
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-foreground hover:bg-[var(--accent-soft)] hover:text-accent transition-colors cursor-pointer"
                  >
                    <Zap size={13} className="opacity-70" />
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
                      className="pr-3 py-2 text-muted hover:text-foreground cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Optional lightweight detail prompt (never mandatory!) */}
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
                className="rounded-xl bg-[var(--surface-subtle)]/70 p-3.5 space-y-2.5 border border-border/60"
              >
                <p className="text-xs font-medium text-foreground">
                  Logging “{pendingAction.label}” — add details if you want (optional):
                </p>
                {pendingAction.incrementCounter && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted">How many?</span>
                    {[1, 2, 3, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={actionCount === count}
                        onClick={() => setActionCount(count)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                          actionCount === count
                            ? "bg-accent text-white dark:text-background"
                            : "august-pill"
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                    <label className="inline-flex items-center gap-2 text-xs text-muted">
                      Other
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={actionCount}
                        aria-label="Other count"
                        onChange={(e) =>
                          setActionCount(
                            Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          )
                        }
                        className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-foreground"
                      />
                    </label>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={optionalNote}
                    onChange={(e) => setOptionalNote(e.target.value)}
                    placeholder="Company, link, or quick note (optional)…"
                    className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
                    >
                      {optionalNote.trim() ? "Save with note" : "Log now"}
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

            {/* Instant zero-LLM grounded acknowledgement + Undo */}
            {receipt && (
              <div
                role="status"
                className={`rounded-xl px-4 py-2.5 text-sm font-medium flex flex-wrap items-center justify-between gap-2 ${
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
          </section>

          <QuickCapture
            prefix={activity.name}
            placeholder={`Add a note or update for ${activity.name}…`}
            onSaved={refresh}
          />

          {/* Expandable Chronological History */}
          <section className="space-y-3">
            <h2 className="text-xl font-serif font-medium text-foreground">History</h2>
            <div className="august-card rounded-2xl divide-y divide-border/60">
              {groupedTimeline.map((row) => {
                if (row.kind === "repeat") {
                  const isExpanded = Boolean(expandedGroups[row.key]);
                  return (
                    <div key={row.key} className="p-5 space-y-2.5">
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
                  <article key={h.observationId} className="p-5 space-y-2">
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
                      <div className="flex items-center gap-2">
                        {h.eventCategory === "effort" && !h.progress && (
                          <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-amber-700 dark:text-amber-300 font-medium">
                            Effort
                          </span>
                        )}
                        {h.progress && (
                          <span className="rounded-full bg-[var(--sage-soft)] px-2.5 py-0.5 text-[var(--sage-ink)] font-medium">
                            {h.eventCategory === "milestone" ? "Milestone" : "Progress"}
                          </span>
                        )}
                        {h.outcome && (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-accent font-medium">
                            Outcome
                          </span>
                        )}
                        {h.role === "decision" && (
                          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-muted font-medium">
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
          </section>
        </div>
      </div>
    </div>
  );
}
