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
  Pause,
  Pin,
  Play,
  Plus,
} from "lucide-react";
import { runUniverseAction, useActivities } from "@/lib/use-activity-hub";

const LIFECYCLES = ["all", "active", "exploring", "paused", "dormant", "concluded", "archived"] as const;

export default function ActivitiesPage() {
  const [filter, setFilter] = useState<(typeof LIFECYCLES)[number]>("all");
  const [scope, setScope] = useState<"eligible" | "universe">("eligible");
  const { activities, loading, error, refresh } = useActivities(filter === "archived" || filter === "all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newNature, setNewNature] = useState("project");

  const visible = useMemo(() => {
    return activities
      .filter((a) => (scope === "eligible" ? a.eligibility.eligible : true))
      .filter((a) => (filter === "all" ? a.lifecycle !== "archived" : a.lifecycle === filter))
      .sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          b.relevanceScore - a.relevanceScore ||
          b.lastInvolvedAt.localeCompare(a.lastInvolvedAt),
      );
  }, [activities, filter, scope]);

  async function act(
    action: "pin" | "unpin" | "pause" | "resume" | "archive" | "conclude" | "promote" | "demote",
    id: string,
  ) {
    setBusyId(id);
    try {
      await runUniverseAction(action, id, action);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground tracking-tight">
            Activities
          </h1>
          <p className="text-base text-muted mt-2">
            Eligible ongoing activities separated cleanly from Universe entities, tools, and artifacts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white cursor-pointer self-start"
        >
          <Plus size={16} /> New activity
        </button>
      </header>

      {creating && (
        <div className="rounded-2xl border border-border bg-surface p-6 space-y-4">
          <p className="text-base font-medium text-foreground">
            Create an activity directly
          </p>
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
              placeholder="Short description (optional)"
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
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white cursor-pointer disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Scope & lifecycle filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2" role="group" aria-label="Activity scope">
          <button
            type="button"
            aria-pressed={scope === "eligible"}
            onClick={() => setScope("eligible")}
            className={`rounded-xl px-4 py-2 text-sm font-medium cursor-pointer ${
              scope === "eligible"
                ? "bg-accent text-white"
                : "border border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            Ongoing Activities ({activities.filter((a) => a.eligibility.eligible).length})
          </button>
          <button
            type="button"
            aria-pressed={scope === "universe"}
            onClick={() => setScope("universe")}
            className={`rounded-xl px-4 py-2 text-sm font-medium cursor-pointer ${
              scope === "universe"
                ? "bg-accent text-white"
                : "border border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            All Universe Entities ({activities.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activities by lifecycle">
          {LIFECYCLES.map((lc) => (
            <button
              key={lc}
              type="button"
              aria-pressed={filter === lc}
              onClick={() => setFilter(lc)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium capitalize transition-colors cursor-pointer ${
                filter === lc
                  ? "bg-accent/15 text-accent border border-accent/30"
                  : "border border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {lc}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-base text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-8">
          <Loader2 size={18} className="animate-spin" /> Loading activities…
        </p>
      ) : visible.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-border bg-surface p-5 md:p-6 flex flex-col gap-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/activities/${encodeURIComponent(a.id)}`}
                  className="text-lg font-medium text-foreground hover:text-accent transition-colors flex items-center gap-2 min-w-0"
                >
                  {a.pinned && <Pin size={15} className="text-accent shrink-0" />}
                  <span className="truncate">{a.name}</span>
                </Link>
                <span className="text-xs capitalize rounded-lg bg-border/40 px-2.5 py-1 text-muted shrink-0">
                  {a.lifecycle}
                </span>
              </div>

              <p className="text-[15px] leading-relaxed text-muted line-clamp-3">{a.readableSummary}</p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="rounded-lg bg-accent/10 px-2.5 py-1 text-accent font-medium capitalize">
                  {a.nature.replace(/_/g, " ")}
                </span>
                <span>{a.userRelation.replace(/_/g, " ")}</span>
                <span>· {a.signals.attentionEvents} mentions</span>
                {a.signals.progressEvents > 0 && <span>· {a.signals.progressEvents} progress</span>}
                {a.signals.outcomeEvents > 0 && <span>· {a.signals.outcomeEvents} outcomes</span>}
              </div>

              <div className="mt-auto pt-2 border-t border-border/60 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => act(a.pinned ? "unpin" : "pin", a.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <Pin size={13} /> {a.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => act(a.eligibility.eligible ? "demote" : "promote", a.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  {a.eligibility.eligible ? (
                    <>
                      <ArrowDownCircle size={13} /> Universe only
                    </>
                  ) : (
                    <>
                      <ArrowUpCircle size={13} /> Show on Home
                    </>
                  )}
                </button>
                {a.lifecycle === "paused" || a.lifecycle === "archived" || a.lifecycle === "dormant" ? (
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => act("resume", a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    <Play size={13} /> Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => act("pause", a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    <Pause size={13} /> Pause
                  </button>
                )}
                {a.lifecycle !== "concluded" && (
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => act("conclude", a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    <CheckCircle2 size={13} /> Conclude
                  </button>
                )}
                {a.lifecycle !== "archived" && (
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => act("archive", a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    <Archive size={13} /> Archive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center text-base text-muted flex flex-col items-center gap-3">
          <Activity size={24} />
          <p>No activities match this filter. Switch to “All Universe Entities” to promote one.</p>
        </div>
      )}
    </div>
  );
}
