"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Archive,
  ArrowLeft,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  MessageSquare,
  MoreHorizontal,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Quote,
  Undo2,
} from "lucide-react";
import { PracticeGarden } from "@/components/PracticeGarden";
import { QuickCapture } from "@/components/QuickCapture";
import {
  WorkspaceIconPicker,
  type WorkspaceIconSelection,
} from "@/components/WorkspaceIconPicker";
import {
  notifyUniverseUpdated,
  runUniverseAction,
} from "@/lib/use-activity-hub";
import {
  buildPracticeGardenModel,
  SKIP_REASON_OPTIONS,
  type PracticeGardenModel,
} from "@/lib/practice-workspace";
import {
  formatWorkspaceDisplayTitle,
  type ResolvedWorkspaceIdentity,
  type WorkspaceCoverTheme,
} from "@/lib/workspace-identity";
import type { ActivityRecord } from "@august/shared";

const DURATION_CHIPS = [5, 10, 15, 20, 30] as const;

const COVER_OPTIONS: Array<{ key: WorkspaceCoverTheme; label: string }> = [
  { key: "sunrise", label: "Sunrise hills" },
  { key: "forest", label: "Quiet forest" },
  { key: "dusk", label: "Botanical dusk" },
  { key: "linen", label: "Warm linen" },
  { key: "none", label: "No cover" },
];

function PracticeCoverArt({ theme }: { theme: WorkspaceCoverTheme }) {
  if (theme === "none") return null;

  if (theme === "sunrise") {
    return (
      <svg
        viewBox="0 0 960 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id="pg-sunrise-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5e6d8" />
            <stop offset="55%" stopColor="#f0d5c3" />
            <stop offset="100%" stopColor="#e5c1b5" />
          </linearGradient>
          <radialGradient id="pg-sunrise-sun" cx="72%" cy="46%" r="28%">
            <stop offset="0%" stopColor="#fff8ee" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#f7dcc2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f7dcc2" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="960" height="180" fill="url(#pg-sunrise-sky)" />
        <rect width="960" height="180" fill="url(#pg-sunrise-sun)" />
        <circle cx="690" cy="82" r="24" fill="#fff7ea" opacity="0.88" />
        <path
          d="M0 132 Q180 86 380 118 T760 106 T960 124 L960 180 L0 180 Z"
          fill="#c9a59d"
          opacity="0.48"
        />
        <path
          d="M0 148 Q240 112 500 140 T960 126 L960 180 L0 180 Z"
          fill="#9e747a"
          opacity="0.42"
        />
        <path
          d="M0 162 Q310 138 620 156 T960 148 L960 180 L0 180 Z"
          fill="#704a57"
          opacity="0.35"
        />
      </svg>
    );
  }

  if (theme === "forest") {
    return (
      <svg
        viewBox="0 0 960 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id="pg-forest-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#dde9e2" />
            <stop offset="60%" stopColor="#c5d9cf" />
            <stop offset="100%" stopColor="#aac4b7" />
          </linearGradient>
        </defs>
        <rect width="960" height="180" fill="url(#pg-forest-sky)" />
        <path
          d="M0 130 Q210 92 430 124 T840 104 T960 122 L960 180 L0 180 Z"
          fill="#7fa18f"
          opacity="0.45"
        />
        <path
          d="M0 148 Q280 120 560 145 T960 134 L960 180 L0 180 Z"
          fill="#4f7462"
          opacity="0.42"
        />
        <path
          d="M0 165 Q350 142 700 160 T960 150 L960 180 L0 180 Z"
          fill="#2d4c3e"
          opacity="0.38"
        />
      </svg>
    );
  }

  if (theme === "dusk") {
    return (
      <svg
        viewBox="0 0 960 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id="pg-dusk-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#dfd8e7" />
            <stop offset="55%" stopColor="#d8c7d8" />
            <stop offset="100%" stopColor="#c9b5c8" />
          </linearGradient>
        </defs>
        <rect width="960" height="180" fill="url(#pg-dusk-sky)" />
        <circle cx="220" cy="64" r="16" fill="#fff7f0" opacity="0.72" />
        <path
          d="M0 126 Q240 94 480 122 T960 112 L960 180 L0 180 Z"
          fill="#997f9b"
          opacity="0.4"
        />
        <path
          d="M0 152 Q300 124 620 150 T960 138 L960 180 L0 180 Z"
          fill="#674e6b"
          opacity="0.38"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 960 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="w-full h-full block"
    >
      <defs>
        <linearGradient id="pg-linen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3ede4" />
          <stop offset="100%" stopColor="#e6ddd1" />
        </linearGradient>
      </defs>
      <rect width="960" height="180" fill="url(#pg-linen)" />
      <path
        d="M0 142 Q260 114 520 138 T960 126 L960 180 L0 180 Z"
        fill="#cfc1b1"
        opacity="0.45"
      />
    </svg>
  );
}

type JustLoggedSession = {
  observationId: string;
  noteId?: string;
  dayKey: string;
  kind: "completed" | "partial" | "intentional_rest" | "not_done" | "later";
  reason: string;
  durationMinutes: number | null;
  note: string;
  acknowledgement: string;
};

export function PracticeWorkspace({
  activity,
  parent,
  resolvedIdentity,
  onRefresh,
  onSwitchToProjectLayout,
}: {
  activity: ActivityRecord;
  parent: { id: string; name: string } | null;
  resolvedIdentity?: ResolvedWorkspaceIdentity;
  onRefresh: () => void;
  onSwitchToProjectLayout?: () => void;
}) {
  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  const [monthOffset, setMonthOffset] = useState(0);
  const [today] = useState(() => new Date());

  const model: PracticeGardenModel = useMemo(
    () => buildPracticeGardenModel(activity, { now: today, timezone, monthOffset }),
    [activity, today, timezone, monthOffset],
  );

  const [viewModeOverride, setViewModeOverride] = useState<"week" | "month" | null>(null);
  const viewMode =
    viewModeOverride || (model.stage === "established" ? "month" : "week");

  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingIntention, setEditingIntention] = useState(false);
  const [intentionDraft, setIntentionDraft] = useState("");
  const [showOriginalHeaderQuote, setShowOriginalHeaderQuote] = useState(false);

  const [justLogged, setJustLogged] = useState<JustLoggedSession | null>(null);
  const [recentlyBloomedDay, setRecentlyBloomedDay] = useState<string | null>(null);
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const [customDurationInput, setCustomDurationInput] = useState("");
  const [sessionNoteDraft, setSessionNoteDraft] = useState("");
  const [feelingOpen, setFeelingOpen] = useState(false);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [earlierDate, setEarlierDate] = useState(() => model.todayKey);
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null);
  const [showSecondaryCapture, setShowSecondaryCapture] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissedPattern, setDismissedPattern] = useState(false);

  const coverTheme: WorkspaceCoverTheme =
    activity.coverTheme || model.metaphor.defaultCover;
  const displayTitle = formatWorkspaceDisplayTitle(activity.name);
  const isHealth = model.metaphor.isHealthRoutine;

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

  async function saveIntention() {
    const clean = intentionDraft.trim();
    setEditingIntention(false);
    if (!clean || clean === model.intention.subtitle) return;
    setBusy(true);
    try {
      await runUniverseAction("description", activity.id, clean.slice(0, 240));
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  function occurredAtForDayKey(dayKey: string): string {
    if (dayKey === model.todayKey) return new Date().toISOString();
    return `${dayKey}T12:00:00.000Z`;
  }

  async function recordCheckIn(
    mode: "completed" | "partial" | "intentional_rest" | "not_done" | "later",
    targetDayKey = model.todayKey,
    skipReason?: string,
  ) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setEarlierOpen(false);
    setFeelingOpen(false);
    try {
      const label =
        mode === "completed"
          ? isHealth
            ? "Session recorded"
            : "Practised"
          : mode === "partial"
            ? "Partial session"
            : mode === "intentional_rest"
              ? "Rest day"
              : mode === "later"
                ? "Later"
                : "Not today";

      const eventId = `${activity.id}:${mode}:${targetDayKey}:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const res = await runUniverseAction(
        "quick_action_log",
        activity.id,
        JSON.stringify({
          actionId: mode === "completed" ? "practice_session" : mode,
          label,
          behavior: mode === "completed" || mode === "partial" ? "interaction" : "observation",
          incrementCounter: mode === "completed" || mode === "partial",
          checkInState: mode,
          skipReason,
          count: 1,
          eventId,
          occurredAt: occurredAtForDayKey(targetDayKey),
        }),
      );

      if (mode === "completed" || mode === "partial") {
        setRecentlyBloomedDay(targetDayKey);
      } else {
        setRecentlyBloomedDay(null);
      }

      const ack =
        mode === "completed"
          ? model.totalSessions === 0
            ? isHealth
              ? "First session recorded."
              : "First practice recorded."
            : targetDayKey === model.todayKey
              ? "Session recorded for today."
              : `Session recorded for ${targetDayKey}.`
          : mode === "partial"
            ? "Partial session recorded."
            : mode === "intentional_rest"
              ? "Rest day recorded."
              : mode === "later"
                ? "Left open for later today."
                : targetDayKey === model.todayKey
                  ? "No practice recorded for today."
                  : `Marked not practised for ${targetDayKey}.`;

      setJustLogged({
        observationId: typeof res?.observationId === "string" ? res.observationId : "",
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        dayKey: targetDayKey,
        kind: mode,
        reason: skipReason || "",
        durationMinutes: null,
        note: "",
        acknowledgement: ack,
      });
      setSessionNoteDraft("");
      setCustomDurationOpen(false);
      setCustomDurationInput("");
      notifyUniverseUpdated();
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function updateEntryDetails(
    observationId: string,
    patch: {
      durationMinutes?: number | null;
      note?: string;
      checkInState?: "completed" | "partial" | "intentional_rest" | "not_done" | "later";
      skipReason?: string;
    },
    ackText?: string,
  ) {
    if (!observationId || busy) return;
    setBusy(true);
    try {
      await runUniverseAction("update_quick_action", observationId, JSON.stringify(patch));
      if (justLogged && justLogged.observationId === observationId) {
        setJustLogged((prev) =>
          prev
            ? {
                ...prev,
                kind: patch.checkInState || prev.kind,
                reason: patch.skipReason ?? prev.reason,
                durationMinutes:
                  patch.durationMinutes !== undefined ? patch.durationMinutes : prev.durationMinutes,
                note: patch.note !== undefined ? patch.note : prev.note,
                acknowledgement: ackText || prev.acknowledgement,
              }
            : null,
        );
      } else if (ackText) {
        setNotice(ackText);
      }
      setCustomDurationOpen(false);
      notifyUniverseUpdated();
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function undoJustLogged() {
    if (!justLogged?.noteId || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(justLogged.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setJustLogged(null);
        setRecentlyBloomedDay(null);
        setNotice("Entry undone.");
        notifyUniverseUpdated();
        onRefresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const showCumulativeSection =
    !isHealth && (model.stage === "repeated" || model.stage === "established");

  // Clear responsibility per section:
  // Header = why it exists | Today = what happened today | Progress = over time | History = events | Original note = verbatim quote
  const todayHeading = isHealth
    ? model.practisedToday
      ? model.totalSessions === 1
        ? "You recorded your first session today."
        : `Today's sessions — ${model.todaySessionCount}`
      : model.notDoneToday
        ? model.todayReason
          ? `Not done today · ${model.todayReason}`
          : "No session recorded today."
        : model.laterToday
          ? "Checking in later today."
          : model.metaphor.promptTitle
    : model.practisedToday
      ? "Practised today."
      : model.partialToday
        ? "Partial session recorded today."
        : model.restedToday
          ? "Rest day recorded today."
          : model.notDoneToday
            ? model.todayReason
              ? `Not practised today · ${model.todayReason}`
              : "Not practised today."
            : model.laterToday
              ? "Checking in later today."
              : model.metaphor.promptTitle;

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
                setCoverPickerOpen((v) => !v);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <ImageIcon size={14} /> {coverTheme === "none" ? "Add cover" : "Change cover"}
            </button>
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
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setIntentionDraft(model.intention.subtitle);
                setEditingIntention(true);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pencil size={14} /> Edit purpose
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
            {activity.lifecycle === "paused" ||
            activity.lifecycle === "archived" ||
            activity.lifecycle === "dormant" ? (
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

      {/* Optional Compact Panoramic Cover */}
      {coverTheme !== "none" && (
        <div className="group relative h-24 sm:h-28 w-full overflow-hidden rounded-3xl border border-border/60">
          <div className="w-full h-full dark:opacity-75 transition-opacity">
            <PracticeCoverArt theme={coverTheme} />
          </div>
          <button
            type="button"
            onClick={() => setCoverPickerOpen((v) => !v)}
            className="absolute right-3 bottom-2.5 rounded-xl bg-surface/85 backdrop-blur-sm border border-border/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            Change cover
          </button>
        </div>
      )}

      {coverPickerOpen && (
        <div className="rounded-2xl border border-border bg-surface p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {COVER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={busy}
                onClick={() => {
                  void saveMeta({ coverTheme: opt.key });
                  setCoverPickerOpen(false);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  coverTheme === opt.key
                    ? "bg-[var(--accent-soft)] text-accent font-semibold"
                    : "bg-[var(--surface-subtle)] text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCoverPickerOpen(false)}
            className="text-xs text-muted hover:text-foreground cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* HEADER — Why this activity exists (single activity-specific line) */}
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

            {editingIntention ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveIntention();
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={intentionDraft}
                  onChange={(e) => setIntentionDraft(e.target.value)}
                  onBlur={() => void saveIntention()}
                  maxLength={240}
                  className="w-full text-[15.5px] text-muted bg-transparent border-b border-accent outline-none py-0.5"
                />
              </form>
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p
                  onClick={() => {
                    setIntentionDraft(model.intention.subtitle);
                    setEditingIntention(true);
                  }}
                  title="Click to edit purpose"
                  className="text-[15.5px] text-muted leading-relaxed cursor-text hover:text-foreground/85 transition-colors"
                >
                  {model.intention.subtitle}
                </p>
                {model.intention.originalQuote && (
                  <button
                    type="button"
                    onClick={() => setShowOriginalHeaderQuote((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-muted/75 hover:text-accent transition-colors cursor-pointer"
                  >
                    <Quote size={11} />
                    {showOriginalHeaderQuote ? "Hide note" : "Original note"}
                  </button>
                )}
              </div>
            )}

            {showOriginalHeaderQuote && model.intention.originalQuote && (
              <blockquote className="mt-2 rounded-2xl bg-[var(--surface-subtle)]/65 border-l-2 border-accent/60 px-3.5 py-2.5 text-sm text-foreground/85 italic">
                “{model.intention.originalQuote}”
              </blockquote>
            )}
          </div>
        </div>
      </header>

      {/* State E: Welcome Back Banner after absence (non-health habits only or calm wording) */}
      {model.isReturningAfterAbsence && model.welcomeBackMessage && (
        <section
          aria-label="Welcome back"
          className="rounded-3xl bg-[var(--accent-soft)]/50 dark:bg-[var(--surface-subtle)] border border-accent/20 px-5 py-4 space-y-1"
        >
          <p className="text-base font-serif font-medium text-foreground">Welcome back.</p>
          <p className="text-sm text-muted leading-relaxed">{model.welcomeBackMessage}</p>
        </section>
      )}

      {/* Voluntary Forgot-Pattern Insight (ONLY when user explicitly picked "Forgot" >= 3 times) */}
      {model.patternNotice && !dismissedPattern && (
        <section
          aria-label="Pattern observation"
          className="rounded-3xl bg-[var(--accent-soft)]/45 border border-accent/20 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">{model.patternNotice.headline}</p>
            <p className="text-xs text-muted">{model.patternNotice.suggestion}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/tasks"
              className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background"
            >
              Set reminder
            </Link>
            <button
              type="button"
              onClick={() => setDismissedPattern(true)}
              className="rounded-xl px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Not now
            </button>
          </div>
        </section>
      )}

      {/* TODAY — What happened today & immediate primary action */}
      <section
        aria-label="Today"
        className="rounded-3xl border border-border/80 bg-surface p-5 md:p-6 shadow-[var(--paper-shadow)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-muted">
              Today · {format(today, "d MMMM")}
            </p>
            <h2 className="text-xl md:text-[22px] font-serif font-medium text-foreground">
              {todayHeading}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHealth ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void recordCheckIn("completed", model.todayKey)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Plus size={14} />
                  {model.practisedToday ? "Log another session" : "Log session"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setFeelingOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-border bg-[var(--surface-subtle)]/70 px-4 py-2.5 text-sm font-medium text-foreground/85 hover:border-accent/45 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <MessageSquare size={14} /> Record how I felt
                </button>
              </>
            ) : model.practisedToday || model.partialToday ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void recordCheckIn("completed", model.todayKey)}
                className="inline-flex items-center gap-2 rounded-2xl border border-border bg-[var(--surface-subtle)]/80 px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/45 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} /> Log another session
              </button>
            ) : model.notDoneToday || model.restedToday ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void recordCheckIn("completed", model.todayKey)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-border bg-[var(--surface-subtle)]/80 px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/45 transition-colors cursor-pointer disabled:opacity-50"
              >
                Log a session
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void recordCheckIn("completed", model.todayKey)}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
                >
                  {model.metaphor.practisedLabel}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void recordCheckIn("not_done", model.todayKey)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-border bg-[var(--surface-subtle)]/70 px-4 py-2.5 text-sm font-medium text-foreground/85 hover:border-accent/45 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                >
                  {model.metaphor.notTodayLabel}
                </button>
                {!model.laterToday && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void recordCheckIn("later", model.todayKey)}
                    className="inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {model.metaphor.laterLabel}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Optional "Record how I felt" drawer for health exercises */}
        {feelingOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!sessionNoteDraft.trim()) return;
              if (model.todayObservationId && model.practisedToday) {
                await updateEntryDetails(
                  model.todayObservationId,
                  { note: sessionNoteDraft.trim() },
                  "Observation saved.",
                );
              } else {
                const res = await runUniverseAction(
                  "quick_action_log",
                  activity.id,
                  JSON.stringify({
                    actionId: "observation",
                    label: "Observation",
                    behavior: "observation",
                    note: sessionNoteDraft.trim(),
                    eventId: `${activity.id}:obs:${Date.now()}`,
                    occurredAt: new Date().toISOString(),
                  }),
                );
                if (res?.ok) {
                  setNotice("Observation saved.");
                  notifyUniverseUpdated();
                  onRefresh();
                }
              }
              setSessionNoteDraft("");
              setFeelingOpen(false);
            }}
            className="rounded-2xl bg-[var(--surface-subtle)]/75 border border-border/60 p-3.5 flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              autoFocus
              value={sessionNoteDraft}
              onChange={(e) => setSessionNoteDraft(e.target.value)}
              placeholder="How did you feel during or after the session? (optional)"
              maxLength={200}
              className="flex-1 min-w-[200px] rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={busy || !sessionNoteDraft.trim()}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-40"
            >
              Save
            </button>
          </form>
        )}

        {/* Calm, factual feedback bar — NO celebratory banner for noncompletion! */}
        {justLogged && (
          <div
            role="status"
            className={`rounded-2xl border p-4 space-y-3 ${
              justLogged.kind === "completed" || justLogged.kind === "partial"
                ? "bg-[var(--sage-soft)]/70 border-border/50 text-[var(--sage-ink)]"
                : "bg-[var(--surface-subtle)]/75 border-border/70 text-foreground"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-2 font-medium">
                {(justLogged.kind === "completed" || justLogged.kind === "partial") && (
                  <Check size={15} />
                )}
                {justLogged.kind === "not_done" || justLogged.kind === "intentional_rest"
                  ? justLogged.reason
                    ? `Reason saved: ${justLogged.reason}`
                    : "Anything you'd like to remember? (optional)"
                  : justLogged.acknowledgement}
              </span>
              <div className="flex items-center gap-3 text-xs">
                {justLogged.noteId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void undoJustLogged()}
                    className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                  >
                    <Undo2 size={12} /> Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setJustLogged(null)}
                  className="opacity-75 hover:opacity-100 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>

            {/* Optional expandable reason chips after "Not today" — NEVER required, NEVER assumed */}
            {(justLogged.kind === "not_done" || justLogged.kind === "intentional_rest") && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {SKIP_REASON_OPTIONS.map((reason) => {
                    const selected =
                      (reason === "Rest day" && justLogged.kind === "intentional_rest") ||
                      justLogged.reason === reason;
                    return (
                      <button
                        key={reason}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void updateEntryDetails(
                            justLogged.observationId,
                            {
                              checkInState: reason === "Rest day" ? "intentional_rest" : "not_done",
                              skipReason: reason === "Rest day" ? "" : reason,
                            },
                            reason === "Rest day"
                              ? "Updated to rest day."
                              : `Noted — ${reason}.`,
                          )
                        }
                        className={`rounded-xl px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "bg-accent text-white dark:text-background"
                            : "bg-surface text-foreground border border-border/70 hover:border-accent/50"
                        }`}
                      >
                        {reason}
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Optional duration & note after completed/partial session */}
            {(justLogged.kind === "completed" || justLogged.kind === "partial") && (
              <div className="space-y-2.5 pt-1 border-t border-black/5 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs opacity-85 mr-1">Duration (optional):</span>
                  {DURATION_CHIPS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void updateEntryDetails(
                          justLogged.observationId,
                          { durationMinutes: mins, note: sessionNoteDraft },
                          `Saved — ${mins} min recorded.`,
                        )
                      }
                      className={`rounded-xl px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        justLogged.durationMinutes === mins
                          ? "bg-accent text-white dark:text-background"
                          : "bg-surface/90 text-foreground hover:bg-surface border border-border/60"
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomDurationOpen((v) => !v)}
                    className="rounded-xl px-2.5 py-1 text-xs font-medium bg-surface/75 text-muted hover:text-foreground border border-border/60 cursor-pointer"
                  >
                    Custom
                  </button>
                  {!isHealth && justLogged.kind === "completed" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void updateEntryDetails(
                          justLogged.observationId,
                          { checkInState: "partial" },
                          "Marked as partial session.",
                        )
                      }
                      className="rounded-xl px-2.5 py-1 text-xs font-medium bg-surface/75 text-muted hover:text-foreground border border-border/60 cursor-pointer ml-auto"
                    >
                      Mark partial
                    </button>
                  )}
                </div>

                {customDurationOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = Number(customDurationInput);
                      if (Number.isFinite(val) && val >= 1 && val <= 600) {
                        void updateEntryDetails(
                          justLogged.observationId,
                          { durationMinutes: Math.round(val), note: sessionNoteDraft },
                          `Saved — ${Math.round(val)} min recorded.`,
                        );
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={customDurationInput}
                      onChange={(e) => setCustomDurationInput(e.target.value)}
                      placeholder="Minutes"
                      aria-label="Custom duration in minutes"
                      className="w-28 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground outline-none focus:border-accent"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
                    >
                      Set
                    </button>
                  </form>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void updateEntryDetails(
                      justLogged.observationId,
                      { durationMinutes: justLogged.durationMinutes, note: sessionNoteDraft },
                      "Saved your session note.",
                    );
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={sessionNoteDraft}
                    onChange={(e) => setSessionNoteDraft(e.target.value)}
                    placeholder="Add an optional note…"
                    maxLength={200}
                    className="flex-1 rounded-xl border border-border/70 bg-surface/90 px-3 py-1.5 text-xs text-foreground outline-none focus:border-accent"
                  />
                  {sessionNoteDraft.trim() && (
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-surface border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent cursor-pointer"
                    >
                      Save note
                    </button>
                  )}
                </form>
              </div>
            )}
          </div>
        )}

        {notice && !justLogged && (
          <p role="status" className="text-xs text-muted">
            {notice}
          </p>
        )}

        {/* Quiet Earlier-Date Option & factual summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setEarlierOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-accent transition-colors cursor-pointer"
          >
            <CalendarPlus size={13} />
            {earlierOpen ? "Hide earlier date" : "Record an earlier day"}
          </button>

          {model.totalSessions > 0 && (
            <p className="text-xs text-muted tabular-nums">
              {model.totalSessions} {model.totalSessions === 1 ? "session" : "sessions"} across{" "}
              {model.distinctPracticeDays} {model.distinctPracticeDays === 1 ? "day" : "days"}
              {model.totalKnownMinutes > 0 ? ` · ${model.totalKnownMinutes} min` : ""}
              {model.intention.frequencyLabel ? ` · ${model.intention.frequencyLabel}` : ""}
            </p>
          )}
        </div>

        {earlierOpen && (
          <div className="rounded-2xl bg-[var(--surface-subtle)]/70 border border-border/60 p-3.5 flex flex-wrap items-center gap-2.5">
            <label htmlFor="practice-earlier-date" className="text-xs text-muted">
              Date
            </label>
            <input
              id="practice-earlier-date"
              type="date"
              max={model.todayKey}
              value={earlierDate}
              onChange={(e) => setEarlierDate(e.target.value)}
              className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs text-foreground outline-none focus:border-accent"
            />
            <button
              type="button"
              disabled={busy || !earlierDate}
              onClick={() => void recordCheckIn("completed", earlierDate)}
              className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer disabled:opacity-50"
            >
              Log session
            </button>
            <button
              type="button"
              disabled={busy || !earlierDate}
              onClick={() => void recordCheckIn("not_done", earlierDate)}
              className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
            >
              Not done
            </button>
          </div>
        )}
      </section>

      {/* PROGRESS — Garden / session log over time */}
      <PracticeGarden
        model={model}
        viewMode={viewMode}
        onViewModeChange={setViewModeOverride}
        monthOffset={monthOffset}
        onMonthOffsetChange={setMonthOffset}
        recentlyBloomedDay={recentlyBloomedDay}
        busy={busy}
        onLogForDay={(dayKey, mode) => void recordCheckIn(mode, dayKey)}
        onCorrectEntry={(obsId, nextState, reason) =>
          void updateEntryDetails(
            obsId,
            { checkInState: nextState, skipReason: reason || "" },
            "Updated entry.",
          )
        }
      />

      {/* State D: Personal Evolution Reflection (non-health habits only) */}
      {model.evolution && (
        <section
          aria-label="Personal evolution"
          className="rounded-3xl bg-[var(--surface-subtle)]/65 border border-border/70 p-6 space-y-3.5"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            How your practice has grown
          </p>
          <div className="space-y-2 text-[15.5px] text-foreground/95 leading-relaxed">
            <p className="font-serif text-lg text-foreground">{model.evolution.opening}</p>
            <p>{model.evolution.summary}</p>
            {model.evolution.durationComparison && (
              <p className="text-muted text-[14.5px]">{model.evolution.durationComparison}</p>
            )}
          </div>
          {model.evolution.originalQuote && (
            <blockquote className="pt-2 border-t border-border/60 text-sm text-muted italic">
              “{model.evolution.originalQuote}”
            </blockquote>
          )}
        </section>
      )}

      {/* Earned Milestones ONLY (zero wall of locked achievements; hidden for health routines) */}
      {showCumulativeSection && model.milestones.length > 1 && (
        <section aria-label="Milestones" className="space-y-3">
          <h2 className="text-lg font-serif font-medium text-foreground">Milestones earned</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {model.milestones.map((m) => (
              <div
                key={m.id}
                className="flex items-start gap-3 rounded-2xl border border-border/65 bg-surface/85 px-4 py-3"
              >
                <span aria-hidden="true" className="text-xl leading-none mt-0.5">
                  {m.symbol}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{m.title}</p>
                  <p className="text-xs text-muted">{m.meaning}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* HISTORY — Individual recorded events */}
      <section aria-label="Practice history" className="space-y-3 pt-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-serif font-medium text-foreground">History</h2>
          <span className="text-xs text-muted">
            {model.history.length} {model.history.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        <ol className="divide-y divide-border/65 border-t border-border/65">
          {model.history.slice(0, 24).map((item) => {
            const quoteOpen = openQuoteId === item.id;
            return (
              <li key={item.id} className="py-3.5 space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span aria-hidden="true" className="text-sm shrink-0">
                      {item.kind === "session" || item.kind === "return"
                        ? model.metaphor.bloomSymbol
                        : item.kind === "partial"
                          ? model.metaphor.partialSymbol
                          : item.kind === "rest"
                            ? model.metaphor.restSymbol
                            : item.kind === "not_done"
                              ? model.metaphor.notDoneSymbol
                              : item.kind === "later"
                                ? model.metaphor.laterSymbol
                                : item.kind === "commitment"
                                  ? "🌱"
                                  : "·"}
                    </span>
                    <span className="text-sm font-medium text-foreground">{item.title}</span>
                  </div>
                  <time className="text-xs text-muted shrink-0 tabular-nums">
                    {format(new Date(item.occurredAt), "d MMM yyyy")}
                  </time>
                </div>

                {item.detail && (
                  <p className="text-sm text-muted pl-6 leading-relaxed">{item.detail}</p>
                )}

                {item.showQuoteToggle && item.quote && (
                  <div className="pl-6">
                    <button
                      type="button"
                      onClick={() => setOpenQuoteId(quoteOpen ? null : item.id)}
                      className="inline-flex items-center gap-1 text-xs text-muted hover:text-accent transition-colors cursor-pointer"
                    >
                      {quoteOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      {quoteOpen ? "Hide original note" : "Original note"}
                    </button>
                    {quoteOpen && (
                      <blockquote className="mt-2 rounded-xl bg-[var(--surface-subtle)]/70 border-l-2 border-accent/60 px-3 py-2 text-xs text-foreground/85 italic">
                        “{item.quote}”
                      </blockquote>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* Secondary Quiet Note Capture & Existing Custom Sections */}
      <section className="pt-2 border-t border-border/60 space-y-4">
        {activity.workspaceSections && activity.workspaceSections.length > 0 && (
          <div className="space-y-3">
            {activity.workspaceSections.map((sec) => (
              <div
                key={sec.id}
                className="rounded-2xl border border-border/70 bg-surface/80 p-4 space-y-1.5"
              >
                <p className="text-sm font-semibold text-foreground">{sec.title}</p>
                {sec.body && <p className="text-sm text-muted whitespace-pre-wrap">{sec.body}</p>}
                {sec.resources && sec.resources.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {sec.resources.map((r) => (
                      <li key={r.id} className="text-xs">
                        {r.url ? (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent hover:underline"
                          >
                            {r.label}
                          </a>
                        ) : (
                          <span className="text-muted">{r.label}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={() => setShowSecondaryCapture((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent transition-colors cursor-pointer"
          >
            <Plus size={13} />
            {showSecondaryCapture
              ? "Hide note box"
              : `Write a note for ${displayTitle}`}
          </button>

          {showSecondaryCapture && (
            <div className="mt-3">
              <QuickCapture
                prefix={displayTitle}
                placeholder={`Write an observation or note for ${displayTitle}…`}
                onSaved={() => onRefresh()}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
