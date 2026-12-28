"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, isSameDay } from "date-fns";
import {
  ArrowRight,
  Check,
  Loader2,
  Plus,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { ZeroPressureOnboarding } from "@/components/ZeroPressureOnboarding";
import { shouldShowHomeOnboarding } from "@/lib/onboarding";
import { WorkspaceIcon } from "@/components/WorkspaceIcon";
import {
  formatWorkspaceDisplayTitle,
  resolveWorkspaceIdentityMap,
} from "@/lib/workspace-identity";
import { useAccount } from "@/components/AuthBoundary";
import { useBoard } from "@/components/WorkBoard";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useActivities,
  useReopenOverview,
} from "@/lib/use-activity-hub";
import {
  blank,
  inferActivityWorkflow,
  waiting,
  type Flow,
  type WorkItem,
} from "@/lib/work";
import type { ActivitySummary, ResumeSnapshot } from "@august/shared";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function firstNameFromUser(user: ReturnType<typeof useAccount> | null): string {
  if (!user) return "";
  const raw =
    (typeof user.user_metadata?.given_name === "string" && user.user_metadata.given_name) ||
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
    "";
  const first = raw.trim().split(/\s+/)[0] || "";
  return first && first.length <= 24 ? first : "";
}

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

function shortenLine(text: string, max = 96): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.55 ? cut.slice(0, idx) : cut).trim() + "…";
}

function summarizeWorkspaceLine(
  activity: ActivitySummary,
  flow: Flow,
  projectWork: WorkItem[],
  resume?: ResumeSnapshot,
): string {
  const openWork = projectWork.filter((w) => w.state !== "Completed");
  if (flow === "Career" && projectWork.length > 0) {
    const saved = openWork.filter((w) =>
      ["Opportunity", "Saved position"].includes(w.kind),
    ).length;
    const applied = projectWork.filter((w) => w.kind === "Application").length;
    const interviews = projectWork.filter((w) => w.kind === "Interview").length;
    const parts: string[] = [];
    if (saved > 0) parts.push(`${saved} saved to review`);
    if (applied > 0) parts.push(`${applied} applied`);
    if (interviews > 0) parts.push(`${interviews} ${interviews === 1 ? "interview" : "interviews"}`);
    if (parts.length) return parts.join(" · ");
  }

  const awaiting = openWork.find((w) => w.state === "Awaiting verification");
  if (awaiting) {
    return `${awaiting.title} — awaiting verification`;
  }
  const blocked = openWork.find(
    (w) => w.state === "Blocked" || w.state === "Failed verification",
  );
  if (blocked) {
    return `${blocked.title} — ${blocked.state.toLowerCase()}`;
  }
  if (openWork.length > 0) {
    const top = openWork[0];
    if (openWork.length === 1) {
      return top.next ? `${top.title} · ${shortenLine(top.next, 56)}` : `${top.title} (${top.state.toLowerCase()})`;
    }
    return `${top.title} · +${openWork.length - 1} more in progress`;
  }

  if (activity.todayActionSummary) return activity.todayActionSummary;

  if (flow === "Markets") {
    const gap = formatGap(activity.gapDays);
    return gap ? `Last checked ${gap}` : "Portfolio & watchlist";
  }

  if (activity.description?.trim()) {
    return shortenLine(activity.description, 100);
  }

  const candidate = resume?.lastSummary || activity.readableSummary || activity.currentState;
  if (candidate) return shortenLine(candidate, 100);
  const gap = formatGap(activity.gapDays);
  return gap ? `Updated ${gap}` : "Active workspace";
}

const ONBOARDING_SKIP_KEY = "august-onboarding-skipped";

export default function HomePage() {
  const user = useAccount();
  const { data, loading, error, refresh } = useReopenOverview(14);
  const { activities, loading: activitiesLoading, error: activitiesError, sample: activitiesSample, refresh: refreshActivities } = useActivities(false);
  const { board, error: boardError, ready: boardReady, load: reloadBoard } = useBoard();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; noteId?: string } | null>(null);
  const [openAttentionSource, setOpenAttentionSource] = useState<string | null>(null);
  const [showAllReview, setShowAllReview] = useState(false);
  const [captureDraft, setCaptureDraft] = useState("");
  const [inlineApplyId, setInlineApplyId] = useState<string | null>(null);
  const [applyCompany, setApplyCompany] = useState("");
  const [applyUrl, setApplyUrl] = useState("");
  const [onboardingSkipped, setOnboardingSkipped] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(ONBOARDING_SKIP_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [today] = useState(() => new Date());

  const firstName = firstNameFromUser(user);
  const snap = data?.snapshot;

  const activeWorkspaces = useMemo(() => {
    return activities
      .filter(
        (a) =>
          !a.hiddenFromHome &&
          a.lifecycle !== "archived" &&
          a.lifecycle !== "concluded" &&
          a.lifecycle !== "paused" &&
          ((a.eligibility.eligible && a.eligibility.tier !== "finite_task") ||
            board.items.some((w) => w.project === a.id && w.state !== "Completed")),
      )
      .sort((a, b) => {
        if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
        const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return b.relevanceScore - a.relevanceScore || b.lastInvolvedAt.localeCompare(a.lastInvolvedAt);
      });
  }, [activities, board.items]);

  const workspaceNames = useMemo(
    () => new Map(activities.map((a) => [a.id, a.name])),
    [activities],
  );
  const identityMap = useMemo(
    () => resolveWorkspaceIdentityMap(activities),
    [activities],
  );

  const resumeByActivity = useMemo(
    () => new Map((data?.resume || []).map((r) => [r.activityId, r])),
    [data?.resume],
  );

  // Work items genuinely awaiting human verification or action
  const waitingWork = useMemo(() => {
    const visibleIds = new Set(activeWorkspaces.map((a) => a.id));
    return board.items
      .filter((w) => visibleIds.has(w.project) && waiting(w))
      .sort((a, b) => {
        const score = (s: string) =>
          s === "Awaiting verification" ? 0 : s === "Failed verification" ? 1 : s === "Blocked" ? 2 : 3;
        return score(a.state) - score(b.state) || (a.deadline || "z").localeCompare(b.deadline || "z");
      });
  }, [board.items, activeWorkspaces]);

  const attentionItems = snap?.attentionItems || [];
  const organization = data?.organization;

  // Today's real developments (completed work + real progress/outcomes/decisions recorded today)
  const todayItems = useMemo(() => {
    const list: Array<{ id: string; activityId: string; activityName: string; text: string; kind: string }> = [];
    for (const w of board.items) {
      if (w.state === "Completed" && isSameDay(new Date(w.at), today)) {
        const name = workspaceNames.get(w.project);
        if (name) {
          list.push({
            id: `work:${w.id}`,
            activityId: w.project,
            activityName: name,
            text: w.title,
            kind: w.kind,
          });
        }
      }
    }
    for (const dev of data?.developments?.items || []) {
      if (isSameDay(new Date(dev.at), today) && (dev.progress || dev.outcome || dev.kind === "decision")) {
        list.push({
          id: `dev:${dev.source.observationId}`,
          activityId: dev.activityId,
          activityName: dev.activityName,
          text: dev.summary,
          kind: dev.kind,
        });
      }
    }
    return list.slice(0, 5);
  }, [board.items, data?.developments?.items, today, workspaceNames]);

  const recentHighlights = useMemo(() => {
    if (todayItems.length > 0) return [];
    return (snap?.progressHighlights || []).slice(0, 2);
  }, [todayItems.length, snap?.progressHighlights]);

  const isBrandNew = Boolean(snap) && shouldShowHomeOnboarding({
    loading: loading || activitiesLoading || !boardReady,
    requestFailed: Boolean(error || activitiesError || boardError),
    sample: Boolean(data?.sample || activitiesSample),
    activeActivities: activeWorkspaces.length,
    waitingWork: waitingWork.length,
    attentionItems: attentionItems.length,
    progressHighlights: snap?.progressHighlights?.length ?? 0,
    organization,
  });

  async function updateWorkItem(
    item: WorkItem,
    patch: { state: string; operation: string; comment: string },
    toastText: string,
  ) {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          project: item.project,
          title: item.title,
          kind: item.kind,
          state: patch.state,
          owner: item.owner,
          next: patch.state === "Completed" ? "" : item.next,
          description: item.description,
          resource: item.resource,
          deadline: item.deadline,
          evidence: item.evidence,
          parent: item.parent,
          comment: patch.comment,
          operation: patch.operation,
          version: item.version,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not update work item.");
      }
      setNotice({ text: toastText });
      window.dispatchEvent(new Event("august-work"));
      await reloadBoard();
      refresh();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "Could not update item." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAttention(id: string, value: string, toast?: string) {
    setBusyId(id);
    try {
      await runUniverseAction("attention_state", id, value);
      if (toast) setNotice({ text: toast });
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function quickLogNoTrade(activity: ActivitySummary) {
    setBusyId(activity.id);
    try {
      const res = await runUniverseAction(
        "quick_action_log",
        activity.id,
        JSON.stringify({
          actionId: "checked_no_trade",
          label: "Checked · No trade",
          behavior: "decision",
          incrementCounter: true,
          count: 1,
          eventId: `home:${activity.id}:no-trade:${crypto.randomUUID()}`,
          occurredAt: new Date().toISOString(),
        }),
      );
      setNotice({
        text: res?.acknowledgement || `Logged “Checked · No trade” for ${activity.name}.`,
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
      });
      refresh();
      refreshActivities();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "Could not record check." });
    } finally {
      setBusyId(null);
    }
  }

  async function submitInlineApplication(activity: ActivitySummary) {
    setBusyId(activity.id);
    const title = applyCompany.trim();
    const url = applyUrl.trim();
    try {
      if (title) {
        const res = await fetch("/api/work", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...blank,
            id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            project: activity.id,
            title,
            kind: "Application",
            state: "In progress",
            resource: /^https?:\/\//i.test(url) ? url : "",
            comment: "Application submitted",
            operation: "Create",
            version: 0,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error || "Could not record application.");
        }
        window.dispatchEvent(new Event("august-work"));
        await reloadBoard();
        setNotice({ text: `Application logged: ${title}` });
      } else {
        const res = await runUniverseAction(
          "quick_action_log",
          activity.id,
          JSON.stringify({
            actionId: "applied",
            label: "Applied",
            behavior: "count_increment",
            incrementCounter: true,
            count: 1,
            eventId: `home:${activity.id}:applied:${crypto.randomUUID()}`,
            occurredAt: new Date().toISOString(),
          }),
        );
        setNotice({
          text: res?.acknowledgement || "Application recorded.",
          noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        });
      }
      setInlineApplyId(null);
      setApplyCompany("");
      setApplyUrl("");
      refresh();
      refreshActivities();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "Could not log application." });
    } finally {
      setBusyId(null);
    }
  }

  async function undoNotice() {
    if (!notice?.noteId) return;
    setBusyId("undo");
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(notice.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setNotice(null);
        notifyUniverseUpdated();
        refresh();
        refreshActivities();
      }
    } finally {
      setBusyId(null);
    }
  }

  const heroWork = waitingWork[0] || null;
  const extraWork = waitingWork.slice(1);
  const heroAttention = !heroWork ? attentionItems[0] || null : null;

  return (
    <div className="mx-auto w-full max-w-[840px] px-6 py-8 md:px-10 md:py-12 space-y-10">
      {/* A. Calm Personal Greeting */}
      <header className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {format(today, "EEEE, d MMMM")}
        </p>
        <h1 className="text-3xl md:text-[42px] leading-[1.15] font-serif font-medium text-foreground tracking-tight">
          {greetingForHour(today.getHours())}
          {firstName ? `, ${firstName}.` : "."}
        </h1>
      </header>

      {/* Instant feedback banner with Undo */}
      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-ink)] px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={15} /> {notice.text}
          </span>
          <div className="flex items-center gap-3 text-xs">
            {notice.noteId && (
              <button
                type="button"
                disabled={busyId === "undo"}
                onClick={() => void undoNotice()}
                className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
              >
                <Undo2 size={12} /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* B. Low-Effort Quick Capture */}
      <section aria-label="Quick capture">
        <QuickCapture
          value={captureDraft}
          onValueChange={setCaptureDraft}
          onSaved={() => {
            refresh();
            refreshActivities();
            void reloadBoard();
          }}
        />
      </section>

      {organization?.state === "processing" && (
        <p className="august-card rounded-2xl p-4 text-sm text-muted" role="status">
          Your writing is saved. August is still organizing some of it.
        </p>
      )}
      {organization?.state === "failed" && (
        <p className="august-card rounded-2xl p-4 text-sm text-muted" role="status">
          Some saved writing could not be organized yet. Your original entries are safe.
        </p>
      )}
      {error || activitiesError || boardError ? (
        <div
          role="alert"
          className="august-card rounded-2xl p-6 text-base text-foreground flex items-center justify-between gap-4"
        >
          <span>{error || activitiesError || boardError}</span>
          <button
            type="button"
            onClick={() => {
              refresh();
              refreshActivities();
              void reloadBoard();
            }}
            className="august-pill rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading || activitiesLoading || !boardReady ? (
        <p className="flex items-center gap-2.5 text-sm text-muted py-8" role="status">
          <Loader2 size={16} className="animate-spin text-accent" /> Opening your desk…
        </p>
      ) : data && snap ? (
        isBrandNew && !onboardingSkipped ? (
          <ZeroPressureOnboarding
            onCreated={() => {
              refresh();
              refreshActivities();
            }}
            onSkip={() => {
              setOnboardingSkipped(true);
              try {
                localStorage.setItem(ONBOARDING_SKIP_KEY, "1");
              } catch {}
            }}
            onStartQuickCapture={() => {
              setCaptureDraft("Today I ");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : isBrandNew ? (
          <section className="august-card rounded-3xl p-7 space-y-3">
            <p className="text-base text-foreground font-medium">Ready whenever you are.</p>
            <p className="text-sm text-muted">
              Drop a one-line update above, or open{" "}
              <Link href="/world?new=1" className="text-accent hover:underline">
                My World
              </Link>{" "}
              to create your first workspace.
            </p>
          </section>
        ) : (
          <>
            {/* C. Hero Action Spotlight — ONLY rendered when something genuinely needs action */}
            {heroWork && (
              <section aria-label="Ready for your check" className="space-y-3">
                <div className="rounded-3xl bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 md:p-7 space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    {(workspaceNames.get(heroWork.project) || "Workspace").toUpperCase()} /{" "}
                    {heroWork.state === "Awaiting verification"
                      ? "READY TO TEST"
                      : heroWork.state.toUpperCase()}
                  </p>
                  <div className="space-y-1.5">
                    <h2 className="text-2xl md:text-[28px] leading-snug font-serif font-medium text-foreground">
                      {heroWork.title}
                    </h2>
                    {(heroWork.next || heroWork.comment || heroWork.description) && (
                      <p className="text-[15px] text-muted leading-relaxed">
                        {shortenLine(heroWork.next || heroWork.comment || heroWork.description, 160)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {heroWork.state === "Awaiting verification" ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === heroWork.id}
                          onClick={() =>
                            void updateWorkItem(
                              heroWork,
                              {
                                state: "Completed",
                                operation: "Verified",
                                comment: "Verified working from Home.",
                              },
                              `Verified “${heroWork.title}”.`,
                            )
                          }
                          className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
                        >
                          Works now
                        </button>
                        <button
                          type="button"
                          disabled={busyId === heroWork.id}
                          onClick={() =>
                            void updateWorkItem(
                              heroWork,
                              {
                                state: "Failed verification",
                                operation: "Failed",
                                comment: "Marked still broken from Home.",
                              },
                              `Marked “${heroWork.title}” as still broken.`,
                            )
                          }
                          className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Still broken
                        </button>
                      </>
                    ) : (
                      <Link
                        href={`/activities/${encodeURIComponent(heroWork.project)}?work=${encodeURIComponent(heroWork.id)}#work`}
                        className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 transition-opacity"
                      >
                        Resume &amp; update
                      </Link>
                    )}
                    <Link
                      href={`/activities/${encodeURIComponent(heroWork.project)}?work=${encodeURIComponent(heroWork.id)}#work`}
                      className="text-sm text-muted underline underline-offset-4 hover:text-foreground transition-colors ml-1"
                    >
                      See history
                    </Link>
                  </div>
                </div>

                {extraWork.length > 0 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowAllReview((v) => !v)}
                      className="text-xs font-medium text-muted hover:text-accent cursor-pointer px-1"
                    >
                      {showAllReview
                        ? "Hide other items needing attention"
                        : `+ ${extraWork.length} more ${extraWork.length === 1 ? "item" : "items"} waiting for you`}
                    </button>
                    {showAllReview && (
                      <div className="divide-y divide-border/60 border-t border-border/60">
                        {extraWork.map((w) => (
                          <Link
                            key={w.id}
                            href={`/activities/${encodeURIComponent(w.project)}?work=${encodeURIComponent(w.id)}#work`}
                            className="py-3 flex items-center justify-between gap-4 group"
                          >
                            <div className="min-w-0">
                              <p className="text-xs text-muted">
                                {workspaceNames.get(w.project)} · {w.state}
                              </p>
                              <p className="text-sm font-medium text-foreground group-hover:text-accent truncate">
                                {w.title}
                              </p>
                            </div>
                            <span className="text-xs text-muted group-hover:text-accent shrink-0">
                              Open →
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {!heroWork && heroAttention && (
              <section aria-label="Needs your attention">
                <div className="rounded-3xl bg-[var(--accent-soft)]/55 dark:bg-[var(--surface-subtle)] border border-accent/15 p-6 md:p-7 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                      {heroAttention.activityName.toUpperCase()} /{" "}
                      {heroAttention.kind === "verification_pending"
                        ? "READY TO TEST"
                        : heroAttention.kind.replace(/_/g, " ").toUpperCase()}
                    </p>
                    <button
                      type="button"
                      disabled={busyId === heroAttention.id}
                      onClick={() => void handleAttention(heroAttention.id, "dismissed")}
                      aria-label={`Dismiss ${heroAttention.title}`}
                      className="text-muted hover:text-foreground cursor-pointer p-1"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-serif font-medium text-foreground leading-snug">
                      {heroAttention.summary}
                    </h2>
                    {openAttentionSource === heroAttention.id && heroAttention.sources.length > 0 && (
                      <blockquote className="text-xs text-muted border-l-2 border-accent pl-3 mt-2">
                        {heroAttention.sources[0].quote}
                      </blockquote>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {heroAttention.kind === "verification_pending" ||
                    heroAttention.kind === "unresolved_issue" ? (
                      <button
                        type="button"
                        disabled={busyId === heroAttention.id}
                        onClick={() =>
                          void handleAttention(
                            heroAttention.id,
                            "resolved",
                            `Resolved for ${heroAttention.activityName}.`,
                          )
                        }
                        className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95 cursor-pointer disabled:opacity-50"
                      >
                        {heroAttention.kind === "verification_pending" ? "Works now" : "Mark resolved"}
                      </button>
                    ) : (
                      <Link
                        href={`/activities/${encodeURIComponent(heroAttention.activityId)}`}
                        className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-background hover:opacity-95"
                      >
                        Continue
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={busyId === heroAttention.id}
                      onClick={() =>
                        void handleAttention(
                          heroAttention.id,
                          `deferred:${new Date(Date.now() + 3 * 86400000).toISOString()}`,
                          `Deferred for 3 days.`,
                        )
                      }
                      className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground hover:border-accent/50 cursor-pointer"
                    >
                      Later
                    </button>
                    <Link
                      href={`/activities/${encodeURIComponent(heroAttention.activityId)}`}
                      className="text-sm text-muted underline underline-offset-4 hover:text-foreground ml-1"
                    >
                      Open workspace
                    </Link>
                    {heroAttention.sources.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAttentionSource(
                            openAttentionSource === heroAttention.id ? null : heroAttention.id,
                          )
                        }
                        className="text-xs text-muted hover:text-accent cursor-pointer ml-auto"
                      >
                        {openAttentionSource === heroAttention.id ? "Hide source" : "Source"}
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* D. Pick up where you left off — open editorial list with 1 contextual action per row */}
            <section aria-labelledby="pickup-heading" className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="pickup-heading"
                  className="text-2xl font-serif font-medium text-foreground tracking-tight"
                >
                  Pick up where you left off
                </h2>
                <Link
                  href="/world"
                  className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
                >
                  All workspaces <ArrowRight size={14} />
                </Link>
              </div>

              {activeWorkspaces.length > 0 ? (
                <div className="divide-y divide-border/70 border-y border-border/70">
                  {activeWorkspaces.slice(0, 6).map((activity) => {
                    const flow = board.flows[activity.id] || inferActivityWorkflow(activity);
                    const projectWork = board.items.filter((w) => w.project === activity.id);
                    const line = summarizeWorkspaceLine(
                      activity,
                      flow,
                      projectWork,
                      resumeByActivity.get(activity.id),
                    );
                    const isApplying = inlineApplyId === activity.id;

                    return (
                      <div key={activity.id} className="py-4 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <Link
                            href={`/activities/${encodeURIComponent(activity.id)}`}
                            className="flex items-center gap-3.5 min-w-0 flex-1 group"
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)] border border-border/60 text-muted group-hover:text-accent group-hover:border-accent/30 transition-colors">
                              <WorkspaceIcon
                                activity={activity}
                                resolved={identityMap.get(activity.id)}
                                size={17}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[16px] font-semibold text-foreground group-hover:text-accent transition-colors truncate">
                                {formatWorkspaceDisplayTitle(activity.name)}
                              </p>
                              <p className="text-sm text-muted truncate mt-0.5">{line}</p>
                            </div>
                          </Link>

                          <div className="shrink-0">
                            {flow === "Career" ? (
                              <button
                                type="button"
                                disabled={busyId === activity.id}
                                onClick={() => {
                                  setInlineApplyId(isApplying ? null : activity.id);
                                  setApplyCompany("");
                                  setApplyUrl("");
                                }}
                                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                <Plus size={14} /> Applied
                              </button>
                            ) : flow === "Markets" ? (
                              <button
                                type="button"
                                disabled={busyId === activity.id}
                                onClick={() => void quickLogNoTrade(activity)}
                                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Checked · No trade
                              </button>
                            ) : (
                              <Link
                                href={`/activities/${encodeURIComponent(activity.id)}`}
                                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground hover:border-accent hover:text-accent transition-colors inline-flex items-center gap-1"
                              >
                                Resume →
                              </Link>
                            )}
                          </div>
                        </div>

                        {isApplying && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void submitInlineApplication(activity);
                            }}
                            className="pl-13.5 flex flex-col sm:flex-row gap-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={applyCompany}
                              onChange={(e) => setApplyCompany(e.target.value)}
                              placeholder="Company & role (optional — leave blank for +1 count)"
                              className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
                            />
                            <input
                              type="url"
                              value={applyUrl}
                              onChange={(e) => setApplyUrl(e.target.value)}
                              placeholder="Job link (optional)"
                              className="sm:w-48 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent"
                            />
                            <div className="flex gap-2">
                              <button
                                type="submit"
                                disabled={busyId === activity.id}
                                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white dark:text-background cursor-pointer disabled:opacity-50"
                              >
                                {applyCompany.trim() ? "Save" : "Log +1"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineApplyId(null)}
                                className="rounded-xl px-3 py-2 text-sm text-muted hover:text-foreground cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted py-4">
                  No active workspaces yet.{" "}
                  <Link href="/world?new=1" className="text-accent hover:underline">
                    Create one in My World
                  </Link>
                  .
                </p>
              )}
            </section>

            {/* E. Today — only rendered when real progress/events happened today */}
            {todayItems.length > 0 && (
              <section aria-labelledby="today-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id="today-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Today
                  </h2>
                  <Link
                    href="/journey"
                    className="text-sm text-muted hover:text-accent transition-colors"
                  >
                    Full journey →
                  </Link>
                </div>
                <ul className="space-y-2.5">
                  {todayItems.map((item) => (
                    <li key={item.id} className="flex items-baseline justify-between gap-3 text-[15px]">
                      <Link
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="text-foreground/90 hover:text-accent transition-colors"
                      >
                        <span className="font-medium text-foreground">{item.activityName}</span>
                        {" — "}
                        <span className="text-muted">{item.text}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* F. Recent meaningful progress when Today is quiet */}
            {recentHighlights.length > 0 && (
              <section aria-labelledby="recent-heading" className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id="recent-heading"
                    className="text-2xl font-serif font-medium text-foreground tracking-tight"
                  >
                    Recently moved forward
                  </h2>
                  <Link
                    href="/journey"
                    className="text-sm text-muted hover:text-accent transition-colors"
                  >
                    Journey →
                  </Link>
                </div>
                <ul className="space-y-2.5">
                  {recentHighlights.map((h) => (
                    <li key={h.id} className="text-[15px]">
                      <Link
                        href={`/activities/${encodeURIComponent(h.activityId)}`}
                        className="hover:text-accent transition-colors"
                      >
                        <span className="font-medium text-foreground">{h.activityName}</span>
                        {" — "}
                        <span className="text-muted">{h.headline}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* G. One quiet genuine Personal Discovery if available */}
            {snap.discoveries.length > 0 && (
              <section aria-label="From your memories" className="pt-2 border-t border-border/60">
                <div className="flex items-start justify-between gap-4 py-2">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-muted inline-flex items-center gap-1.5">
                      <Sparkles size={13} className="text-accent" /> From your memories
                    </p>
                    <Link
                      href={`/activities/${encodeURIComponent(snap.discoveries[0].activityId)}`}
                      className="block text-[15px] font-medium text-foreground hover:text-accent transition-colors"
                    >
                      {snap.discoveries[0].title}
                    </Link>
                    <p className="text-sm text-muted leading-relaxed">
                      {snap.discoveries[0].summary}
                    </p>
                  </div>
                  <Link
                    href="/discover"
                    className="text-xs text-muted hover:text-accent shrink-0 pt-1"
                  >
                    More →
                  </Link>
                </div>
              </section>
            )}
          </>
        )
      ) : null}
    </div>
  );
}
