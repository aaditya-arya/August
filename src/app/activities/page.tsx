"use client";

import { useMemo, useState } from "react";
import { useBoard } from "@/components/WorkBoard";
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
import { runUniverseAction, useActivities } from "@/lib/use-activity-hub";
import { ActivityBadge } from "@/components/ActivityIdentity";
import type { ActivityQuickAction } from "@/lib/quick-actions";

const VIEWS = [
  ["active", "Active"],
  ["paused", "Paused & Quiet"],
  ["concluded", "Completed & Archived"],
  ["universe", "Everything in Universe"],
] as const;

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

export default function ActivitiesPage() {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("active");
  const { activities, loading, error, refresh } = useActivities(true);
  const {board}=useBoard();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newNature, setNewNature] = useState("project");

  const visible = useMemo(() => {
    return activities
      .filter((a) => {
        if (view === "universe") return a.lifecycle !== "archived";
        if (view === "concluded") return a.lifecycle === "concluded" || a.lifecycle === "archived";
        if (view === "paused") return a.eligibility.eligible && (a.lifecycle === "paused" || a.lifecycle === "dormant");
        return (
          (a.eligibility.eligible || board.items.some(w=>w.project===a.id)) &&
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

  async function recordQuickAction(activityId: string, action: ActivityQuickAction) {
    setBusyId(activityId);
    setActionNotice("");
    try {
      const result = await runUniverseAction(
        "quick_action_log",
        activityId,
        JSON.stringify({
          actionId: action.id,
          label: action.label,
          behavior: action.behavior,
          nextState: action.nextState,
          setsVerificationPending: action.setsVerificationPending,
          clearsVerificationPending: action.clearsVerificationPending,
          incrementCounter: action.incrementCounter,
          createFollowUp: action.createFollowUp,
          count: action.incrementCounter ? 1 : undefined,
          eventId: `${activityId}:${action.id}:${crypto.randomUUID()}`,
          occurredAt: new Date().toISOString(),
        }),
      );
      setActionNotice(result?.acknowledgement || `${action.label} recorded.`);
      refresh();
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : "Could not record that update.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
            My World
          </h1>

        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white dark:text-background cursor-pointer self-start"
        >
          <Plus size={16} /> New activity
        </button>
      </header>

      {creating && (
        <div className="august-card rounded-2xl p-6 space-y-4">
          <p className="text-base font-medium text-foreground">Start a new ongoing activity</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              setBusyId("create");
              try {
                await runUniverseAction(
                  "create_activity",
                  "",
                  JSON.stringify({ name: newName.trim(), description: newDesc.trim(), nature: newNature }),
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
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Activity name"
              maxLength={80}
              required
              className="rounded-xl border border-border bg-background px-4 py-2.5 text-base text-foreground outline-none focus:border-accent"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short note (optional)"
              maxLength={240}
              className="rounded-xl border border-border bg-background px-4 py-2.5 text-base text-foreground outline-none focus:border-accent"
            />
            <div className="flex gap-2.5">
              <select
                value={newNature}
                onChange={(e) => setNewNature(e.target.value)}
                aria-label="Activity type"
                className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none"
              >
                <option value="project">Project</option>
                <option value="ongoing_activity">Ongoing activity</option>
                <option value="long_term_ambition">Ambition</option>
                <option value="temporary_responsibility">Responsibility</option>
                <option value="research">Research</option>
                <option value="interest">Interest</option>
              </select>
              <button
                type="submit"
                disabled={busyId === "create" || !newName.trim()}
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white dark:text-background cursor-pointer disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {actionNotice && (
        <p role="status" className="text-sm text-muted">
          {actionNotice}
        </p>
      )}

      {/* Clean 4-tab view switcher */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Activity view">
        {VIEWS.map(([val, label]) => (
          <button
            key={val}
            type="button"
            aria-pressed={view === val}
            onClick={() => setView(val)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              view === val
                ? "bg-accent text-white dark:text-background"
                : "august-pill text-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-8">
          <Loader2 size={18} className="animate-spin text-accent" /> Loading activities…
        </p>
      ) : visible.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((a, idx) => (
            <div
              key={a.id}
              className="august-card august-card-interactive relative rounded-2xl p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/activities/${encodeURIComponent(a.id)}#work`}
                  className="text-base font-semibold text-foreground hover:text-accent transition-colors flex items-center gap-3 min-w-0"
                >
                  <ActivityBadge name={a.name} icon={a.icon} color={a.color} />
                  <span className="min-w-0 flex items-center gap-1.5">
                    {a.pinned && <Pin size={13} className="text-accent shrink-0" />}
                    <span className="truncate">{a.name}</span>
                  </span>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted">{formatGap(a.gapDays)}</span>
                  <button
                    type="button"
                    aria-label={`Manage ${a.name}`}
                    disabled={busyId === a.id}
                    onClick={() => setOpenMenuId(openMenuId === a.id ? null : a.id)}
                    className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                </div>
              </div>

              {(() => {
                const work = board.items.filter(i=>i.project===a.id && i.state!=="Completed")
                const actions = a.quickActionDefs?.length
                  ? a.quickActionDefs
                  : a.suggestedQuickActionDefs || []
                const overviewActions = actions.filter(
                  action =>
                    action.behavior !== "issue" &&
                    !action.setsVerificationPending &&
                    !action.clearsVerificationPending,
                )
                return <div className="space-y-3">
                  <p className="text-sm text-muted line-clamp-2">
                    {a.todayActionSummary || a.readableSummary || a.currentState}
                  </p>
                  {work.slice(0,3).map(w=><Link key={w.id} className="flex gap-3 items-center justify-between hover:text-accent text-sm" href={`/activities/${a.id}?work=${w.id}#work`}><span>{w.title}</span><span className="text-xs text-muted">{w.state}</span></Link>)}
                  {overviewActions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {overviewActions.slice(0,2).map(action => (
                        <button
                          key={action.id}
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => void recordQuickAction(a.id, action)}
                          aria-label={`${action.label} for ${a.name}`}
                          className="august-pill rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {work.length > 0 && (
                    <Link className="inline-block text-accent text-sm" href={`/activities/${a.id}#work`}>
                      View all work ({work.length}) &rarr;
                    </Link>
                  )}
                </div>
              })()}

              {a.lifecycle !== "active" && (
                <div className="pt-1">
                  <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs capitalize text-muted">
                    {a.lifecycle}
                  </span>
                </div>
              )}

              {openMenuId === a.id && (
                <div className="august-card absolute right-4 top-14 z-20 w-52 rounded-xl p-1.5 space-y-0.5 text-sm">
                  <button
                    type="button"
                    onClick={() => act(a.pinned ? "unpin" : "pin", a.id)}
                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    <Pin size={14} /> {a.pinned ? "Unpin from Home" : "Pin to Home"}
                  </button>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyId(a.id);
                        setOpenMenuId(null);
                        try {
                          await runUniverseAction("reorder", a.id, String(Math.max(0, idx - 1)));
                          await runUniverseAction("reorder", visible[idx - 1].id, String(idx));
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
                  {idx < visible.length - 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyId(a.id);
                        setOpenMenuId(null);
                        try {
                          await runUniverseAction("reorder", a.id, String(idx + 1));
                          await runUniverseAction("reorder", visible[idx + 1].id, String(idx));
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
                    onClick={() => act(a.eligibility.eligible ? "demote" : "promote", a.id)}
                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    {a.eligibility.eligible ? (
                      <>
                        <ArrowDownCircle size={14} /> Keep in Universe only
                      </>
                    ) : (
                      <>
                        <ArrowUpCircle size={14} /> Show on Home
                      </>
                    )}
                  </button>
                  {a.lifecycle === "paused" || a.lifecycle === "archived" || a.lifecycle === "dormant" ? (
                    <button
                      type="button"
                      onClick={() => act("resume", a.id)}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Play size={14} /> Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => act("pause", a.id)}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Pause size={14} /> Pause for now
                    </button>
                  )}
                  {a.lifecycle !== "concluded" && (
                    <button
                      type="button"
                      onClick={() => act("conclude", a.id)}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <CheckCircle2 size={14} /> Mark concluded
                    </button>
                  )}
                  {a.lifecycle !== "archived" && (
                    <button
                      type="button"
                      onClick={() => act("archive", a.id)}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <Archive size={14} /> Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="august-card rounded-2xl p-10 text-center text-base text-muted flex flex-col items-center gap-3">
          <Activity size={24} className="text-accent/70" />
          <p>Nothing here yet. Mention a project in Quick Capture or create one above.</p>
        </div>
      )}
    </div>
  );
}
