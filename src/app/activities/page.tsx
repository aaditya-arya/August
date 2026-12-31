"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  LayoutGrid,
  List,
  Loader2,
  Moon,
  MoreHorizontal,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useBoard } from "@/components/WorkBoard";
import { openGlobalCapture } from "@/components/FloatingCapture";
import { ReminderSheet } from "@/components/ReminderSheet";
import {
  getWorkspaceTintStyle,
  resolveWorkspaceMotif,
  WorkspaceArtPicker,
  WorkspaceArtThumb,
  WorkspaceMiniature,
} from "@/components/WorkspaceArt";
import { runUniverseAction, useActivities } from "@/lib/use-activity-hub";
import { useTasks } from "@/lib/use-tasks";
import {
  extractSetupSteps,
  matchLinkedTasksForActivity,
  resolveWorkspaceCapabilities,
  summarizeWorkspaceProgress,
  type WorkspaceCapabilityInput,
} from "@/lib/workspace-capabilities";
import { projectActivityState } from "@/lib/activity-projection";
import { buildPracticeGardenModel } from "@/lib/practice-workspace";
import {
  evaluateDailyReminderState,
  type DailyReminderSummary,
  type ReminderHistoryEntryLike,
  type ReminderOccurrenceOverride,
  type ReminderSchedule,
} from "@/lib/reminders";
import {
  formatWorkspaceDisplayTitle,
  type WorkspaceCoverTheme,
} from "@/lib/workspace-identity";
import type { ActivitySummary } from "@august/shared";

const FILTERS = [
  ["active", "Active"],
  ["paused", "Paused"],
  ["archived", "Archived"],
  ["everything", "Everything"],
] as const;

type FilterKey = (typeof FILTERS)[number][0];
type LayoutMode = "gallery" | "list";

const VIEW_STORAGE_KEY = "august-my-world-view";
const STATE_STORAGE_KEY = "august-my-world-state";
const PAGE_SIZE = 36;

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

function cleanHumanSummary(title: string, raw: string | null | undefined): string {
  const s = (raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.toLowerCase() === title.toLowerCase()) return "";
  return s.replace(/\bfinite responsibility\b/gi, "to-do");
}

export default function ActivitiesPage() {
  const { activities, loading, error, refresh } = useActivities(true);
  const { board } = useBoard();
  const { tasks } = useTasks();

  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
    if (typeof window === "undefined") return "gallery";
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "gallery";
    } catch {
      return "gallery";
    }
  });
  const [filter, setFilter] = useState<FilterKey>(() => {
    if (typeof window === "undefined") return "active";
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      if (["active", "paused", "archived", "everything"].includes(saved.filter)) return saved.filter;
    } catch {}
    return "active";
  });
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      return typeof saved.search === "string" ? saved.search : "";
    } catch {
      return "";
    }
  });
  const [displayLimit, setDisplayLimit] = useState<number>(() => {
    if (typeof window === "undefined") return PAGE_SIZE;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      return typeof saved.limit === "number" && saved.limit >= PAGE_SIZE ? saved.limit : PAGE_SIZE;
    } catch {
      return PAGE_SIZE;
    }
  });

  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [reminderActivityId, setReminderActivityId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [today] = useState(() => new Date());
  const restoredScrollRef = useRef(false);

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  }, []);

  // Persist gallery/list view choice across sessions
  function changeLayoutMode(next: LayoutMode) {
    setLayoutMode(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {}
  }

  // Persist filter/search/pagination & restore scroll position when returning from detail
  useEffect(() => {
    try {
      const prev = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      sessionStorage.setItem(
        STATE_STORAGE_KEY,
        JSON.stringify({ ...prev, filter, search: searchQuery, limit: displayLimit }),
      );
    } catch {}
  }, [filter, searchQuery, displayLimit]);

  useEffect(() => {
    if (loading || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      if (typeof saved.scrollY === "number" && saved.scrollY > 0) {
        const scroller = document.getElementById("journal-content");
        if (scroller && scroller.scrollHeight > scroller.clientHeight + 40) {
          scroller.scrollTop = saved.scrollY;
        } else {
          window.scrollTo(0, saved.scrollY);
        }
      }
    } catch {}
  }, [loading]);

  function rememberScrollBeforeNav() {
    try {
      const scroller = document.getElementById("journal-content");
      const scrollY =
        scroller && scroller.scrollHeight > scroller.clientHeight + 40
          ? scroller.scrollTop
          : window.scrollY;
      const prev = JSON.parse(sessionStorage.getItem(STATE_STORAGE_KEY) || "{}");
      sessionStorage.setItem(STATE_STORAGE_KEY, JSON.stringify({ ...prev, scrollY }));
    } catch {}
  }

  const byId = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities
      .filter((a) => {
        if (filter === "everything") {
          if (a.lifecycle === "archived") return false;
        } else if (filter === "archived") {
          if (a.lifecycle !== "concluded" && a.lifecycle !== "archived") return false;
        } else if (filter === "paused") {
          if (!a.eligibility.eligible || (a.lifecycle !== "paused" && a.lifecycle !== "dormant")) {
            return false;
          }
        } else {
          // Active
          const capRes = resolveWorkspaceCapabilities(toCapabilityInput(a), {
            boardItems: board.items,
            explicitFlow: board.flows[a.id],
          });
          if (capRes.primaryLayout === "memory_only") return false;
          if (
            !(
              (a.eligibility.eligible && a.eligibility.tier !== "finite_task") ||
              a.priority === "high" ||
              Boolean(a.dueAt) ||
              board.items.some((w) => w.project === a.id)
            )
          ) {
            return false;
          }
          if (
            a.lifecycle === "paused" ||
            a.lifecycle === "dormant" ||
            a.lifecycle === "concluded" ||
            a.lifecycle === "archived"
          ) {
            return false;
          }
        }

        if (!q) return true;
        const hay = `${a.name} ${a.readableSummary || ""} ${a.currentState || ""} ${(a.paths || []).flat().join(" ")}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
        const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return b.relevanceScore - a.relevanceScore || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt);
      });
  }, [activities, filter, searchQuery, board.items, board.flows]);

  const pinnedList = useMemo(
    () => (filter === "active" && !searchQuery.trim() ? filtered.filter((a) => a.pinned) : []),
    [filtered, filter, searchQuery],
  );
  const mainList = useMemo(
    () => (filter === "active" && !searchQuery.trim() ? filtered.filter((a) => !a.pinned) : filtered),
    [filtered, filter, searchQuery],
  );
  const visibleMain = useMemo(() => mainList.slice(0, displayLimit), [mainList, displayLimit]);
  const remainingCount = Math.max(0, mainList.length - visibleMain.length);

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

  async function saveRename(id: string) {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean) return;
    setBusyId(id);
    try {
      await runUniverseAction("rename", id, clean);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function updateArt(id: string, coverTheme: WorkspaceCoverTheme) {
    setBusyId(id);
    try {
      await runUniverseAction("activity_meta", id, JSON.stringify({ coverTheme }));
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  const activeReminderSummary: DailyReminderSummary | null = useMemo(() => {
    if (!reminderActivityId) return null;
    const actObj = byId.get(reminderActivityId);
    if (!actObj) return null;
    return evaluateDailyReminderState({
      activityId: actObj.id,
      activityName: formatWorkspaceDisplayTitle(actObj.name),
      recurrencePreference: actObj.recurrencePreference,
      history: (actObj.history || []) as ReminderHistoryEntryLike[],
      storedSchedule: (actObj.reminderSchedule as ReminderSchedule | null | undefined) || null,
      occurrenceOverrides: (actObj.reminderOccurrences as ReminderOccurrenceOverride[] | undefined) || [],
      now: today,
      timezone,
    });
  }, [reminderActivityId, byId, today, timezone]);

  function computeCardModel(a: ActivitySummary) {
    const title = formatWorkspaceDisplayTitle(a.name);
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
    const motif = resolveWorkspaceMotif({
      id: a.id,
      layout: resolution.primaryLayout,
      objectiveHint: a.objectiveHint,
      nature: a.nature,
      name: title,
      kind: a.kind,
      coverTheme: a.coverTheme,
    });
    const projection = projectActivityState(a, {
      linkedTasks: linkedFullTasks,
      workItems: projectWork,
      childActivities,
      explicitFlow: board.flows[a.id],
      now: today,
      timezone,
    });

    // Derive ONE precise grounded current fact + ONE best action (never repeating title!)
    let factLine = "";
    let actionLabel = "Open";
    let actionKind: "detail" | "reminder" = "detail";
    let practiceDots: Array<{ key: string; dayShort: string; dayName: string; status: string }> | null = null;
    let todaySlots: Array<{ label: string; status: string }> | null = null;
    let linkedChildLabel: string | null = null;

    if (resolution.primaryLayout === "practice") {
      const rem = evaluateDailyReminderState({
        activityId: a.id,
        activityName: title,
        recurrencePreference: a.recurrencePreference,
        history: (a.history || []) as ReminderHistoryEntryLike[],
        storedSchedule: (a.reminderSchedule as ReminderSchedule | null | undefined) || null,
        occurrenceOverrides: (a.reminderOccurrences as ReminderOccurrenceOverride[] | undefined) || [],
        now: today,
        timezone,
      });
      const garden = buildPracticeGardenModel(capInput, { now: today, timezone, monthOffset: 0 });
      const DAY_SHORT = ["M", "T", "W", "T", "F", "S", "S"];
      const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      practiceDots = garden.weekCells.map((c, idx) => ({
        key: c.dateKey,
        dayShort: DAY_SHORT[idx] || "",
        dayName: DAY_NAMES[idx] || c.dateKey,
        status: c.status,
      }));
      if (rem.occurrences.length > 0) {
        todaySlots = rem.occurrences.map((o) => ({ label: o.slotLabel, status: o.status }));
      } else if (rem.dayPartStates.length > 0) {
        todaySlots = rem.dayPartStates.map((dp) => ({ label: dp.label, status: dp.status }));
      }

      if (garden.restedToday || garden.notDoneToday) {
        factLine = garden.restedToday ? "Taking today off · Rest" : "Taking today off";
        actionLabel = "Change";
      } else if (rem.dueOccurrence) {
        factLine = rem.statusLine;
        actionLabel = "Log session";
      } else if (rem.needsTimeSelection) {
        factLine =
          garden.totalSessions > 0
            ? `${garden.totalSessions} ${garden.totalSessions === 1 ? "session" : "sessions"} across ${garden.distinctPracticeDays} ${garden.distinctPracticeDays === 1 ? "day" : "days"}`
            : rem.frequencyLabel || "Ready to start";
        actionLabel = "Set timing";
        actionKind = "reminder";
      } else if ((rem.schedule?.status === "active" || rem.dayParts.length > 0) && rem.bellLabel) {
        factLine = rem.statusLine;
        actionLabel = rem.bellLabel;
        actionKind = "reminder";
      } else if (garden.totalSessions > 0) {
        factLine = `${garden.totalSessions} ${garden.totalSessions === 1 ? "session" : "sessions"} across ${garden.distinctPracticeDays} ${garden.distinctPracticeDays === 1 ? "day" : "days"}`;
        actionLabel = garden.practisedToday ? "View log" : "Check in";
      } else {
        factLine = cleanHumanSummary(title, garden.intention.frequencyLabel) || "No sessions logged yet";
        actionLabel = "Set timing";
        actionKind = "reminder";
      }
    } else if (resolution.primaryLayout === "setup") {
      const steps = extractSetupSteps(capInput, linkedFullTasks, childActivities);
      const nextStep = steps.find((s) => !s.completed);
      factLine = nextStep
        ? `Next · ${nextStep.title}`
        : steps.length > 0
          ? `${steps.filter((s) => s.completed).length} of ${steps.length} steps complete`
          : cleanHumanSummary(title, projection.headline) || "Ready to continue";
      actionLabel = "Continue";

      // Surface linked child idea (e.g. "Showcase video idea") cleanly on its parent project card!
      const ideaChild = childActivities.find((c) => c.lifecycle !== "archived");
      if (ideaChild) {
        linkedChildLabel = formatWorkspaceDisplayTitle(ideaChild.name);
      }
    } else if (resolution.primaryLayout === "responsibility") {
      factLine =
        cleanHumanSummary(title, projection.headline) ||
        cleanHumanSummary(title, a.readableSummary) ||
        "Ready to review";
      actionLabel = projection.primaryAction.label || "Open";
    } else {
      const snap = summarizeWorkspaceProgress(capInput, {
        resolution,
        workItems: projectWork,
        linkedTasks,
        childActivities,
        timezone,
        now: today,
      });
      const awaiting = projectWork.find((w) => w.state === "Awaiting verification");
      if (awaiting) {
        factLine = `Pending check · ${awaiting.title}`;
        actionLabel = "Verify";
      } else {
        factLine =
          cleanHumanSummary(title, snap.statusLine) ||
          cleanHumanSummary(title, a.currentState) ||
          cleanHumanSummary(title, a.readableSummary) ||
          "Open workspace";
        actionLabel = "Continue";
      }
    }

    return {
      title,
      motif,
      factLine,
      actionLabel,
      actionKind,
      practiceDots,
      todaySlots,
      linkedChildLabel,
    };
  }

  function renderOptionsMenu(a: ActivitySummary, title: string) {
    return (
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={`More options for ${title}`}
          aria-expanded={openMenuId === a.id}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpenMenuId(openMenuId === a.id ? null : a.id);
          }}
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-surface/80 cursor-pointer"
        >
          <MoreHorizontal size={17} />
        </button>

        {openMenuId === a.id && (
          <div
            role="menu"
            className="august-card absolute right-0 top-11 z-40 w-56 rounded-2xl p-1.5 space-y-0.5 text-sm shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                setRenameDraft(title);
                setRenamingId(a.id);
              }}
              className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pencil size={14} /> Rename
            </button>
            <button
              type="button"
              onClick={() => void act(a.pinned ? "unpin" : "pin", a.id)}
              className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Pin size={14} /> {a.pinned ? "Unpin from sidebar" : "Pin to sidebar"}
            </button>
            <button
              type="button"
              onClick={() => void act(a.eligibility.eligible ? "demote" : "promote", a.id)}
              className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {a.eligibility.eligible ? (
                <>
                  <ArrowDownCircle size={14} /> Keep in Universe only
                </>
              ) : (
                <>
                  <ArrowUpCircle size={14} /> Show in Active
                </>
              )}
            </button>
            {a.lifecycle === "paused" || a.lifecycle === "archived" || a.lifecycle === "dormant" ? (
              <button
                type="button"
                onClick={() => void act("resume", a.id)}
                className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Play size={14} /> Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void act("pause", a.id)}
                className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Pause size={14} /> Pause for now
              </button>
            )}
            {a.lifecycle !== "concluded" && (
              <button
                type="button"
                onClick={() => void act("conclude", a.id)}
                className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <CheckCircle2 size={14} /> Mark concluded
              </button>
            )}
            {a.lifecycle !== "archived" && (
              <button
                type="button"
                onClick={() => void act("archive", a.id)}
                className="w-full min-h-[40px] flex items-center gap-2 rounded-xl px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Archive size={14} /> Archive
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderGalleryCard(a: ActivitySummary) {
    const model = computeCardModel(a);
    const href = `/activities/${encodeURIComponent(a.id)}`;
    const isBusy = busyId === a.id;

    return (
      <article
        key={a.id}
        data-testid={`world-card-${a.id}`}
        style={getWorkspaceTintStyle(model.motif)}
        className={`relative rounded-[24px] p-5 border border-border/45 shadow-[var(--paper-shadow)] flex flex-col justify-between gap-3 transition-opacity ${
          isBusy ? "opacity-60" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          {/* Left 2/3: Title, grounded fact, optional 7-day dots, clear action */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-1">
              {renamingId === a.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveRename(a.id);
                  }}
                  className="flex-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => void saveRename(a.id)}
                    maxLength={80}
                    className="w-full text-lg font-serif font-semibold text-foreground bg-surface/90 rounded-lg px-2 py-1 border border-accent outline-none"
                  />
                </form>
              ) : (
                <Link
                  href={href}
                  onClick={rememberScrollBeforeNav}
                  className="text-[20px] sm:text-[22px] font-serif font-semibold text-foreground hover:text-accent transition-colors leading-snug line-clamp-2"
                >
                  {model.title}
                </Link>
              )}
              {renderOptionsMenu(a, model.title)}
            </div>

            <p className="text-[14px] text-foreground/80 leading-snug line-clamp-2">
              {model.factLine}
            </p>

            {/* Today's named slots (when 2+ scheduled slots or broad periods exist) OR legible 7-day week bar */}
            {model.todaySlots && model.todaySlots.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5" aria-label="Today's occurrences">
                {model.todaySlots.map((slot, idx) => (
                  <span
                    key={`${slot.label}-${idx}`}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-medium border ${
                      slot.status === "completed"
                        ? "bg-[var(--sage-soft)] text-[var(--sage-ink)] border-[var(--sage-ink)]/20"
                        : slot.status === "due"
                          ? "bg-[var(--accent-soft)] text-accent border-accent/35 font-semibold"
                          : slot.status === "skipped"
                            ? "bg-surface/60 text-muted border-border/60 line-through"
                            : "bg-surface/75 text-foreground/80 border-border/60"
                    }`}
                  >
                    {slot.label}
                  </span>
                ))}
              </div>
            ) : model.practiceDots ? (
              <div className="flex items-center gap-2 pt-0.5" aria-label="This week (Monday to Sunday)">
                {model.practiceDots.map((d) => (
                  <span
                    key={d.key}
                    aria-label={`${d.dayName}: ${d.status === "rest" ? "Rest day" : d.status === "practised" || d.status === "partial" ? "Logged" : "No session"}`}
                    className="inline-flex flex-col items-center gap-0.5"
                  >
                    {d.status === "rest" ? (
                      <Moon size={11} className="text-foreground/75 fill-foreground/75" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          d.status === "practised" || d.status === "partial"
                            ? "bg-accent"
                            : "bg-foreground/22"
                        }`}
                      />
                    )}
                    <span className="text-[9px] font-medium text-muted leading-none">{d.dayShort}</span>
                  </span>
                ))}
              </div>
            ) : null}

            {/* Accessible action target distinct from the title link */}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              {model.actionKind === "reminder" ? (
                <button
                  type="button"
                  onClick={() => setReminderActivityId(a.id)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-accent transition-colors cursor-pointer"
                >
                  <Bell size={15} className="text-foreground/80" />
                  <span>{model.actionLabel}</span>
                  <ChevronRight size={14} className="opacity-70" />
                </button>
              ) : (
                <Link
                  href={href}
                  onClick={rememberScrollBeforeNav}
                  className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline underline-offset-4 decoration-foreground/35 hover:text-accent hover:decoration-accent transition-colors"
                >
                  <span>{model.actionLabel}</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>

            {model.linkedChildLabel && (
              <Link
                href={href}
                onClick={rememberScrollBeforeNav}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/75 hover:text-accent pt-0.5"
              >
                <Clapperboard size={13} className="shrink-0 text-accent/80" />
                <span className="truncate">{model.linkedChildLabel}</span>
              </Link>
            )}
          </div>

          {/* Right ~1/3: Substantial tactile transparent WebP miniature (click to change/remove/reset!) */}
          <div className="shrink-0 self-center">
            <WorkspaceArtPicker
              activityName={model.title}
              currentMotif={model.motif}
              coverTheme={a.coverTheme}
              align="right"
              disabled={isBusy}
              onChangeCoverTheme={(next) => updateArt(a.id, next)}
              trigger={
                a.coverTheme === "none" ? (
                  <span className="min-h-[44px] inline-flex items-center rounded-xl border border-dashed border-border/80 bg-surface/65 px-2.5 text-[11px] font-medium text-muted hover:text-foreground">
                    + Art
                  </span>
                ) : (
                  <WorkspaceMiniature
                    motif={model.motif}
                    size={112}
                    className="w-[88px] h-[88px] sm:w-[108px] sm:h-[108px]"
                  />
                )
              }
            />
          </div>
        </div>
      </article>
    );
  }

  function renderCompactRow(a: ActivitySummary) {
    const model = computeCardModel(a);
    const href = `/activities/${encodeURIComponent(a.id)}`;
    const isBusy = busyId === a.id;

    return (
      <div
        key={a.id}
        data-testid={`world-row-${a.id}`}
        className={`py-3.5 flex items-center justify-between gap-3 ${isBusy ? "opacity-60" : ""}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {a.coverTheme !== "none" && <WorkspaceArtThumb motif={model.motif} size={46} />}
          <div className="min-w-0 flex-1">
            {renamingId === a.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveRename(a.id);
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void saveRename(a.id)}
                  maxLength={80}
                  className="w-full max-w-xs text-base font-serif font-semibold text-foreground bg-surface rounded-lg px-2 py-1 border border-accent outline-none"
                />
              </form>
            ) : (
              <Link
                href={href}
                onClick={rememberScrollBeforeNav}
                className="text-[16px] font-serif font-semibold text-foreground hover:text-accent transition-colors block truncate"
              >
                {model.title}
              </Link>
            )}
            <p className="text-xs sm:text-[13px] text-muted truncate">{model.factLine}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {model.actionKind === "reminder" ? (
            <button
              type="button"
              onClick={() => setReminderActivityId(a.id)}
              className="min-h-[40px] inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white dark:hover:text-background transition-colors cursor-pointer"
            >
              <Bell size={12} /> {model.actionLabel}
            </button>
          ) : (
            <Link
              href={href}
              onClick={rememberScrollBeforeNav}
              className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-accent/50 hover:text-accent transition-colors"
            >
              {model.actionLabel}
            </Link>
          )}
          {renderOptionsMenu(a, model.title)}
        </div>
      </div>
    );
  }

  return (
    <div
      className="mx-auto w-full max-w-[1200px] px-4 py-3.5 sm:px-6 sm:py-7 md:px-10 md:py-9 space-y-3.5 sm:space-y-6"
      onClick={() => setOpenMenuId(null)}
    >
      {/* V2.1 Header: Title + Gallery/List switch aligned on ONE row; subtitle desktop-only; mobile search collapses until tapped */}
      <header className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <h1 className="text-[28px] sm:text-[42px] leading-tight font-serif font-semibold text-foreground tracking-tight">
            My World
          </h1>
          <p className="hidden sm:block text-sm text-muted">
            Everything you’re tending, shaped automatically from your notes.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label={mobileSearchOpen ? "Hide search" : "Search My World"}
            aria-expanded={mobileSearchOpen}
            onClick={() => setMobileSearchOpen((v) => !v)}
            className={`sm:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl border transition-colors cursor-pointer ${
              mobileSearchOpen || searchQuery
                ? "border-accent/50 bg-[var(--accent-soft)] text-accent"
                : "border-border bg-[var(--surface-subtle)] text-muted hover:text-foreground"
            }`}
          >
            <Search size={17} />
          </button>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex items-center rounded-2xl border border-border bg-[var(--surface-subtle)] p-1"
          >
            <button
              type="button"
              aria-pressed={layoutMode === "gallery"}
              aria-label="Gallery view"
              onClick={() => changeLayoutMode("gallery")}
              className={`min-h-[40px] min-w-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
                layoutMode === "gallery"
                  ? "bg-[var(--accent-soft)] text-accent shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <LayoutGrid size={16} />
              <span className="hidden sm:inline">Gallery</span>
            </button>
            <button
              type="button"
              aria-pressed={layoutMode === "list"}
              aria-label="Compact list view"
              onClick={() => changeLayoutMode("list")}
              className={`min-h-[40px] min-w-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
                layoutMode === "list"
                  ? "bg-[var(--accent-soft)] text-accent shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <List size={16} />
              <span className="hidden sm:inline">List</span>
            </button>
          </div>
        </div>
      </header>

      {/* Single horizontal row for lifecycle filters (no stranded second line!) + desktop inline / mobile expandable search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 -mx-1 px-1"
          role="group"
          aria-label="Lifecycle filter"
        >
          {FILTERS.map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={filter === val}
              onClick={() => {
                setFilter(val);
                setDisplayLimit(PAGE_SIZE);
              }}
              className={`min-h-[40px] shrink-0 rounded-full px-3.5 py-1 text-[13.5px] sm:text-sm font-medium transition-colors cursor-pointer ${
                filter === val
                  ? "bg-[var(--accent-soft)] text-accent font-semibold"
                  : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={`${mobileSearchOpen || searchQuery ? "flex" : "hidden sm:flex"} items-center gap-2.5`}>
          <div className="relative flex-1 sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              autoFocus={mobileSearchOpen}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDisplayLimit(PAGE_SIZE);
              }}
              placeholder="Search My World…"
              aria-label="Search My World"
              className="w-full min-h-[42px] rounded-full border border-border bg-surface pl-9 pr-8 py-1.5 text-[15px] text-foreground placeholder:text-muted/75 focus:border-accent outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-full text-muted hover:text-foreground cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Link
            href="/universe"
            className="hidden md:inline-flex min-h-[42px] items-center text-xs font-medium text-muted hover:text-accent transition-colors shrink-0"
          >
            Collections →
          </Link>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : loading ? (
        <p className="flex items-center gap-2 text-sm text-muted py-8" role="status">
          <Loader2 size={16} className="animate-spin text-accent" /> Loading My World…
        </p>
      ) : pinnedList.length > 0 || visibleMain.length > 0 ? (
        <div className="space-y-7">
          {pinnedList.length > 0 && (
            <section className="space-y-3" aria-label="Pinned workspaces">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                Pinned
              </h2>
              {layoutMode === "gallery" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {pinnedList.map((a) => renderGalleryCard(a))}
                </div>
              ) : (
                <div className="divide-y divide-border/65 rounded-[24px] border border-border/70 bg-surface px-4 shadow-[var(--paper-shadow)]">
                  {pinnedList.map((a) => renderCompactRow(a))}
                </div>
              )}
            </section>
          )}

          {visibleMain.length > 0 && (
            <section className="space-y-3" aria-label="Workspaces">
              {pinnedList.length > 0 && (
                <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                  Active ({mainList.length})
                </h2>
              )}
              {layoutMode === "gallery" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {visibleMain.map((a) => renderGalleryCard(a))}
                </div>
              ) : (
                <div className="divide-y divide-border/65 rounded-[24px] border border-border/70 bg-surface px-4 shadow-[var(--paper-shadow)]">
                  {visibleMain.map((a) => renderCompactRow(a))}
                </div>
              )}

              {remainingCount > 0 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setDisplayLimit((n) => n + PAGE_SIZE)}
                    className="min-h-[44px] rounded-full border border-border bg-surface px-6 py-2 text-sm font-medium text-foreground hover:border-accent/50 hover:text-accent transition-colors cursor-pointer"
                  >
                    Show more ({remainingCount} remaining)
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="rounded-[26px] border border-dashed border-border bg-surface/70 p-10 text-center space-y-4">
          <div className="flex justify-center">
            <WorkspaceMiniature motif="photos" size={88} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-lg font-serif font-medium text-foreground">
              {searchQuery
                ? `Nothing matched “${searchQuery}”`
                : filter === "active"
                  ? "Your world fills in as you write"
                  : `Nothing in ${filter} right now`}
            </p>
            <p className="text-sm text-muted">
              Write one line about a project, routine, form, or interest — August organizes it automatically without manual setup.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="min-h-[44px] rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background cursor-pointer"
              >
                Clear search
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openGlobalCapture}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background cursor-pointer"
                >
                  <Plus size={16} /> Write a line
                </button>
                <Link
                  href="/journal"
                  className="min-h-[44px] inline-flex items-center rounded-full border border-border bg-surface px-5 py-2 text-sm font-medium text-foreground hover:border-accent/50"
                >
                  Open Journal
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Inline Reminder Sheet directly from My World cards */}
      {activeReminderSummary && (
        <ReminderSheet
          summary={activeReminderSummary}
          onSaved={(msg) => {
            setNotice(msg);
            refresh();
          }}
          onClose={() => setReminderActivityId(null)}
        />
      )}
    </div>
  );
}
