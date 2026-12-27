"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { isSameDay } from "date-fns";
import {
  Check,
  Plus,
  X,
  ClipboardPaste,
  CircleDot,
  ChevronRight,
} from "lucide-react";
import {
  blank,
  counts,
  empty,
  waiting,
  nextAction,
  inferActivityWorkflow,
  countCareerUpdates,
  type CareerUpdateCounts,
  workflows,
  states,
  parseReport,
  type EventData,
  type WorkItem,
  type Flow,
  type Board,
} from "@/lib/work";
import {
  notifyUniverseUpdated,
  useActivities,
  useReopenOverview,
} from "@/lib/use-activity-hub";
import type {
  ActivityQuickAction,
  ActivityHistoryEntry,
  RecentDevelopments,
  ActivitySummary,
  ResumeSnapshot,
} from "@august/shared";

const button =
  "rounded-xl px-3 py-2 text-sm font-medium august-pill hover:text-accent disabled:opacity-50 cursor-pointer";
const primary =
  "rounded-xl bg-accent text-background text-sm font-semibold py-2.5 px-4 inline-flex gap-2 items-center justify-center disabled:opacity-40 cursor-pointer";
const field =
  "rounded-xl border border-border bg-background px-3 py-2.5 text-sm w-full focus:outline-accent";
const panel = "august-card rounded-3xl p-5 md:p-7 space-y-4 min-w-0";
const heading = "font-serif text-2xl tracking-tight";
const date = (at: string) =>
  new Date(at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const address = (w: EventData) =>
  "/activities/" +
  encodeURIComponent(w.project) +
  "?work=" +
  encodeURIComponent(w.id) +
  "#work";
function Badge({ state }: { state: string }) {
  const color =
    state === "Completed"
      ? "var(--sage-ink)"
      : state === "Failed verification" || state === "Blocked"
        ? "#e36b77"
        : state === "Awaiting verification"
          ? "var(--accent)"
          : "var(--muted)";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium"
      style={{ color }}
    >
      {state === "Completed" ? <Check size={14} /> : <CircleDot size={12} />}
      {state}
    </span>
  );
}
export function useBoard() {
  const [board, set] = useState<Board>(empty),
    [error, fail] = useState(""),
    [ready, loaded] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async (signal?: AbortSignal) => {
    const ticket = ++generation.current;
    try {
      const res = await fetch("/api/work", { cache: "no-store", signal });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (ticket === generation.current && !signal?.aborted) {
        set(data);
        fail("");
        loaded(true);
      }
    } catch {
      if (ticket === generation.current && !signal?.aborted)
        fail("Couldn’t load work. Refresh to try again.");
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (!document.hidden) void load(controller.signal);
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("august-work", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("august-work", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);
  return { board, error, ready, load };
}
function Totals({ items, since }: { items: WorkItem[]; since: Date }) {
  const values = counts(items, since);
  return values.length ? (
    <div className="flex gap-3 flex-wrap">
      {values.map(([label, n]) => (
        <div
          className="flex items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 py-3"
          key={label}
        >
          <strong className="text-2xl font-serif text-[var(--sage-ink)]">
            {n}
          </strong>
          <span className="text-sm">{label}</span>
        </div>
      ))}
    </div>
  ) : (
    <p className="text-sm text-muted">
      No manually tracked work in this period.
    </p>
  );
}
function Progress({ items }: { items: WorkItem[] }) {
  const features = items.filter((w) => w.kind === "Feature");
  const done = items.filter((w) => w.state === "Completed");
  const verified = features.filter(
    (w) =>
      w.state === "Completed" &&
      w.history
        .slice()
        .reverse()
        .find((h) => h.operation === "Verified" || h.operation === "Reopen")
        ?.operation === "Verified",
  );
  return (
    <div className="space-y-2">
      {features.length > 0 && (
        <div className="text-sm space-y-2">
          <span className="font-medium">
            {verified.length} of {features.length} features verified
          </span>
          <div className="flex gap-1" aria-hidden>
            {features.map((f, i) => (
              <span
                key={f.id}
                className="rounded-full flex-1 h-1.5"
                style={{
                  background:
                    i < verified.length ? "var(--sage-ink)" : "var(--border)",
                }}
              />
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>{done.length} completed</span>
        <span>{items.length - done.length} remaining</span>
        {items.some(waiting) && (
          <span className="text-accent">
            {items.filter(waiting).length} need attention
          </span>
        )}
      </div>
    </div>
  );
}

export function WorkOverview({
  activities,
  journey = false,
  resume = [],
  developments,
  onQuickAction,
  busyActivityId = null,
}: {
  activities: ActivitySummary[];
  journey?: boolean;
  resume?: ResumeSnapshot[];
  developments?: RecentDevelopments;
  onQuickAction?: (activityId: string, action: ActivityQuickAction) => void;
  busyActivityId?: string | null;
}) {
  const { board, error } = useBoard();
  const visible = activities.filter(
    (a) =>
      journey ||
      (!a.hiddenFromHome &&
        a.lifecycle !== "archived" &&
        a.lifecycle !== "concluded" &&
        a.lifecycle !== "paused"),
  );
  const names = new Map(visible.map((a) => [a.id, a.name]));
  const items = board.items.filter((w) => names.has(w.project));
  const inbox = items
    .filter(waiting)
    .sort((a, b) => (a.deadline || "z").localeCompare(b.deadline || "z"));
  const active = items.filter((w) => w.state !== "Completed" && !waiting(w));
  const manualWorkProjects = new Set(
    [...inbox, ...active].map((item) => item.project),
  );
  const resumeByActivity = new Map(resume.map((item) => [item.activityId, item]));
  const memoryActivities = visible
    .filter(
      (activity) =>
        activity.eligibility.eligible &&
        ["project", "ongoing_activity", "long_term_ambition", "temporary_responsibility", "research", "interest"].includes(activity.nature) &&
        (journey ||
          (["active", "exploring"].includes(activity.lifecycle) &&
            !manualWorkProjects.has(activity.id))),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.relevanceScore - a.relevanceScore ||
        b.lastInvolvedAt.localeCompare(a.lastInvolvedAt),
    );
  const homeMemoryActivities = journey
    ? memoryActivities
    : memoryActivities.slice(0, 6);
  const access = visible
    .filter(
      (a) =>
        a.pinned ||
        items.some((w) => w.project === a.id && w.state !== "Completed"),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayDevelopments = (developments?.items || []).filter(
    (item) =>
      isSameDay(new Date(item.at), today) &&
      (item.progress || item.outcome),
  );
  const manualProgressToday = counts(items, today);
  const resolved = items
    .filter(
      (i) =>
        i.state === "Completed" &&
        i.history.some((e) => e.operation === "Verified" || e.kind === "Bug"),
    )
    .slice(0, 5);
  function list(title: string, rows: WorkItem[]) {
    return (
      <section className={panel}>
        <div className="flex items-baseline justify-between">
          <h2 className={heading}>{title}</h2>
          <span className="text-sm text-muted">{rows.length}</span>
        </div>
        {!rows.length && (
          <p className="text-sm text-muted">
            {title === "Work items to review"
              ? "No work items currently need review."
              : "No manually tracked work items are active."}
          </p>
        )}
        <div className="divide-y divide-border">
          {rows.map((w) => (
            <Link
              key={w.id}
              href={address(w)}
              className="group grid grid-cols-[1fr_auto] items-center gap-3 py-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-xs text-muted">
                  {names.get(w.project)}{" "}
                  {w.parent &&
                    " / " + items.find((i) => i.id === w.parent)?.title}
                </div>
                <div className="font-semibold group-hover:text-accent break-words">
                  {w.title}
                </div>
                {w.next && <p className="text-sm text-muted">{w.next}</p>}
                {!w.next && w.state === "Delegated" && (
                  <p className="text-xs text-muted">Last assignment recorded</p>
                )}
                <div className="flex gap-2 items-center flex-wrap">
                  <Badge state={w.state} />
                  <small className="text-muted">
                    {w.owner} · {date(w.at)}{" "}
                    {w.deadline && " · Due " + w.deadline}
                  </small>
                </div>
              </div>
              <span className={button + " inline-flex gap-1 items-center"}>
                {nextAction(w)} <ChevronRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </section>
    );
  }
  if (journey)
    return (
      <section className="space-y-5 my-6">
        {error && (
          <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        <h2 className={heading}>Your journey</h2>
        <div className={panel}>
          <h3 className="text-base font-semibold">Work-board history</h3>
          <Totals items={items} since={new Date(0)} />
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {memoryActivities.map((a) => {
            const work = items.filter((i) => i.project === a.id);
            const initiatives = work.filter((w) => w.kind !== "Log");
            const repeated = work.filter((w) => w.kind === "Log");
            const snapshot = resumeByActivity.get(a.id);
            const summary =
              a.todayActionSummary || a.readableSummary || a.currentState;
            return (
              <section key={a.id} className={panel}>
                <Link
                  className="text-lg font-semibold hover:text-accent"
                  href={"/activities/" + a.id + "#work"}
                >
                  {a.name}
                </Link>
                {summary && <p className="text-sm text-muted">{summary}</p>}
                {snapshot?.hasExplicitNextStep && snapshot.plannedNext && (
                  <p className="text-sm text-foreground">
                    <span className="font-medium">Next:</span> {snapshot.plannedNext}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  <span>{a.signals.progressEvents} recorded progress events</span>
                  <span>{a.signals.outcomeEvents} outcomes</span>
                  {a.gapDays !== null && (
                    <span>
                      Last updated{" "}
                      {a.gapDays === 0
                        ? "today"
                        : a.gapDays === 1
                          ? "yesterday"
                          : `${a.gapDays} days ago`}
                    </span>
                  )}
                </div>
                {a.signals.effortSessions !== undefined && a.signals.effortSessions > 0 && (
                  <span className="text-xs text-muted">
                    {a.signals.effortSessions} effort sessions recorded
                  </span>
                )}
                {initiatives.length > 0 && <Progress items={initiatives} />}
                {repeated.length > 0 && (
                  <Totals items={repeated} since={new Date(0)} />
                )}
                {initiatives.map((w) => (
                  <Link
                    className="flex items-center justify-between gap-3 text-sm"
                    key={w.id}
                    href={address(w)}
                  >
                    <span>{w.title}</span>
                    <Badge state={w.state} />
                  </Link>
                ))}
              </section>
            );
          })}
        </div>
        {resolved.length > 0 && (
          <div className={panel}>
            <h3 className={heading}>Recently resolved</h3>
            {resolved.map((w) => (
              <Link
                key={w.id}
                href={address(w)}
                className="block text-sm text-[var(--sage-ink)]"
              >
                {names.get(w.project)} / {w.title}
              </Link>
            ))}
          </div>
        )}
        <details>
          <summary className="cursor-pointer">Work timeline</summary>
          {items
            .flatMap((w) => w.history)
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((e) => (
              <Link
                key={e.id + e.version}
                className="block py-3 text-sm border-b border-border"
                href={address(e)}
              >
                {date(e.at)} · {names.get(e.project)} · {e.title} ·{" "}
                {e.operation} · {e.state}
              </Link>
            ))}
        </details>
      </section>
    );
  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {list("Work items to review", inbox)}
        <section className={panel}>
          <div className="flex items-baseline justify-between">
            <h2 className={heading}>Work in progress</h2>
            <span className="text-sm text-muted">{active.length + homeMemoryActivities.length}</span>
          </div>
          {active.map((w) => (
            <Link
              key={w.id}
              href={address(w)}
              className="group block border-b border-border py-3 last:border-0"
            >
              <span className="text-xs text-muted">{names.get(w.project)}</span>
              <span className="mt-1 block font-semibold group-hover:text-accent">{w.title}</span>
              <span className="mt-1 block text-xs text-muted">
                {w.owner} · {date(w.at)} · {w.state}
              </span>
              {w.next && <span className="mt-1 block text-sm text-muted">{w.next}</span>}
            </Link>
          ))}
          {homeMemoryActivities.map((activity) => {
            const snapshot = resumeByActivity.get(activity.id);
            const summary =
              activity.todayActionSummary ||
              activity.readableSummary ||
              activity.currentState;
            const actions = activity.quickActionDefs?.length
              ? activity.quickActionDefs
              : activity.suggestedQuickActionDefs || [];
            const overviewActions = actions.filter(
              (action) =>
                action.behavior !== "issue" &&
                !action.setsVerificationPending &&
                !action.clearsVerificationPending,
            );
            return (
              <div key={activity.id} className="border-b border-border py-3 last:border-0">
                <div className="flex items-center justify-between gap-3">
                  <Link
                    href={"/activities/" + encodeURIComponent(activity.id)}
                    className="font-semibold hover:text-accent"
                  >
                    {activity.name}
                  </Link>
                  <span className="shrink-0 text-xs text-muted">
                    {activity.lifecycle === "exploring" ? "Exploring" : "Active"}
                  </span>
                </div>
                {summary && <p className="mt-1 text-sm text-muted">{summary}</p>}
                {snapshot?.hasExplicitNextStep && snapshot.plannedNext && (
                  <p className="mt-1 text-sm text-foreground">
                    <span className="font-medium">Next:</span> {snapshot.plannedNext}
                  </p>
                )}
                <p className="mt-1 text-xs text-muted">
                  {activity.gapDays === null
                    ? "No update date"
                    : `Last reported ${activity.gapDays === 0 ? "today" : activity.gapDays === 1 ? "yesterday" : `${activity.gapDays} days ago`}`}
                </p>
                {onQuickAction && overviewActions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {overviewActions.slice(0, 2).map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        disabled={busyActivityId === activity.id}
                        onClick={() => onQuickAction(activity.id, action)}
                        className={button}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {active.length === 0 && homeMemoryActivities.length === 0 && (
            <p className="text-sm text-muted">
              No recent active work or activity updates are recorded.
            </p>
          )}
        </section>
      </div>
      <section className="space-y-3">
        <h2 className={heading}>Your progress today</h2>
        {todayDevelopments.length > 0 && (
          <div className="august-card rounded-2xl divide-y divide-border/50">
            {todayDevelopments.slice(0, 6).map((item) => (
              <Link
                key={item.source.observationId}
                href={`/activities/${encodeURIComponent(item.activityId)}`}
                className="block p-4 hover:bg-[var(--surface-subtle)]"
              >
                <span className="text-xs font-medium text-muted">
                  {item.activityName} · {item.kind}
                </span>
                <span className="mt-1 block text-sm text-foreground">
                  {item.summary}
                </span>
              </Link>
            ))}
          </div>
        )}
        {manualProgressToday.length > 0 && (
          <Totals items={items} since={today} />
        )}
        {todayDevelopments.length === 0 && manualProgressToday.length === 0 && (
          <p className="text-sm text-muted">
            No progress or outcomes have been recorded today yet.
          </p>
        )}
      </section>
      <nav
        aria-label="Quick access"
        className="flex gap-2 flex-wrap items-center"
      >
        <span className="text-muted text-sm mr-2">Quick access</span>
        {(access.length ? access : visible).slice(0, 10).map((a) => (
          <Link
            key={a.id}
            className={button}
            href={"/activities/" + a.id + "#work"}
          >
            {a.name}
          </Link>
        ))}
        <Link className="text-accent text-sm px-2" href="/world">
          My World ↗
        </Link>
      </nav>
    </div>
  );
}
export function WorkJourney() {
  const { activities } = useActivities(true);
  const { data } = useReopenOverview();
  return (
    <WorkOverview
      activities={activities}
      resume={data?.resume}
      developments={data?.developments}
      journey
    />
  );
}

function Editor({
  initial,
  items,
  flow,
  onSave,
  busy,
}: {
  initial: EventData;
  items: WorkItem[];
  flow: Flow;
  onSave: (events: EventData[]) => Promise<void>;
  busy: boolean;
}) {
  const [draft, update] = useState({ ...initial, comment: "" });
  const [custom, allowCustom] = useState(false);
  const fieldsLocked =
    initial.version > 0 &&
    ["Completed", "Awaiting verification"].includes(initial.state);
  const [extras, expand] = useState(
    Boolean(
      initial.description ||
      initial.evidence ||
      initial.parent ||
      initial.resource,
    ),
  );
  function input(
    label: string,
    k: Exclude<keyof EventData, "version">,
    type = "text",
  ) {
    return (
      <label className="space-y-1 text-sm text-muted min-w-0">
        {label}
        <input
          type={type}
          className={field}
          value={draft[k]}
          onChange={(e) => update({ ...draft, [k]: e.target.value })}
        />
      </label>
    );
  }
  const stages =
    flow === "Career"
      ? [
          "Applied",
          "Response received",
          "Interview scheduled",
          "Rejected",
          "Offered",
        ]
      : flow === "Learning"
        ? ["Exploring", "Practising", "Understood"]
        : flow === "Competition"
          ? ["Researching", "Prototyping", "Submitted"]
          : [];
  const submit = (operation: string) => onSave([{ ...draft, operation }]);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(initial.version ? "Update" : "Create");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {input("Work title", "title")}
        {input("Assigned to", "owner")}
        {input("Next human action", "next")}
        {input("Deadline", "deadline", "date")}
        <label className="text-sm text-muted">
          Work type
          <input
            className={field}
            list="work-types"
            value={draft.kind}
            onChange={(e) => update({ ...draft, kind: e.target.value })}
          />
          <datalist id="work-types">
            {workflows[flow].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </datalist>
        </label>
        <label className="text-sm text-muted">
          State
          {custom ? (
            <input
              className={field}
              aria-label="Custom state"
              placeholder="Name your stage"
              value={draft.state}
              onChange={(e) => update({ ...draft, state: e.target.value })}
            />
          ) : (
            <select
              disabled={fieldsLocked}
              aria-label="State"
              className={field}
              value={draft.state}
              onChange={(e) => {
                if (e.target.value === "") {
                  allowCustom(true);
                }
                update({ ...draft, state: e.target.value });
              }}
            >
              {[
                ...new Set([
                  ...states,
                  ...stages,
                  draft.state,
                  ...items.map((w) => w.state),
                ]),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
              <option value="">Custom state...</option>
            </select>
          )}
        </label>
      </div>
      <label className="block text-sm text-muted">
        Update or feedback
        <textarea
          className={field}
          rows={2}
          value={draft.comment}
          onChange={(e) => update({ ...draft, comment: e.target.value })}
        />
      </label>
      <button
        type="button"
        className="text-sm text-accent"
        onClick={() => expand(!extras)}
      >
        {extras ? "Less detail" : "Description, parent, links & evidence"}
      </button>
      {extras && (
        <div className="grid sm:grid-cols-2 gap-3">
          {input("Description", "description")}
          {input("Resource", "resource", "url")}
          {input("Completion evidence", "evidence")}
          <label className="text-sm text-muted">
            Parent
            <select
              className={field}
              value={draft.parent}
              onChange={(e) => update({ ...draft, parent: e.target.value })}
            >
              <option value="">None</option>
              {items
                .filter((i) => i.id !== draft.id)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
            </select>
          </label>
        </div>
      )}
      <div className="flex gap-2 flex-wrap">
        <button disabled={busy} className={primary}>
          {initial.version ? "Save update" : "Create item"}
        </button>
        {initial.version > 0 &&
          (initial.state === "Completed"
            ? ["Reopen"]
            : initial.state === "Awaiting verification"
              ? ["Verified", "Failed", "Delegate"]
              : ["Delegate", "Report"]
          ).map((op) => (
            <button
              key={op}
              disabled={busy}
              type="button"
              className={button}
              onClick={() => void submit(op)}
            >
              {op === "Verified"
                ? "Test passed"
                : op === "Failed"
                  ? "Test failed"
                  : op === "Report"
                    ? "Record implementation"
                    : op === "Delegate" &&
                        initial.state === "Failed verification"
                      ? "Reassign"
                      : op}
            </button>
          ))}
      </div>
    </form>
  );
}

type Preview = ReturnType<typeof parseReport>;
function CareerUpdateSummary({ counts }: { counts: CareerUpdateCounts }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {([
          ["Opportunities", counts.opportunities],
          ["Applications", counts.applications],
          ["Responses", counts.responses],
          ["Interviews", counts.interviews],
          ["Offers", counts.offers],
        ] as const).map(([label, count]) => (
          <div
            key={label}
            className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5"
          >
            <strong className="block text-xl font-serif text-foreground">{count}</strong>
            <span className="text-xs text-muted">{label}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        These totals include explicit quick-action records only; unrecorded or earlier activity is not assumed.
      </p>
    </div>
  );
}
export function Workspace({
  activity,
  tasks = [],
  history = [],
}: {
  activity: ActivitySummary;
  tasks?: { title: string; id: string }[];
  history?: ActivityHistoryEntry[];
}) {
  const { board, load, error, ready } = useBoard();
  const items = board.items.filter((i) => i.project === activity.id);
  const configuredFlow = board.flows[activity.id];
  const flow = configuredFlow || inferActivityWorkflow(activity);
  const careerCounts = countCareerUpdates(history);
  const hasCareerUpdates = Object.values(careerCounts).some((count) => count > 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [draft, edit] = useState<EventData | null>(null),
    [report, paste] = useState(""),
    [preview, review] = useState<Preview>([]),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [filter, filterBy] = useState("All");
  const [selected, select] = useState("");
  const [logging, log] = useState("");

  const lock = useRef(false);
  useEffect(() => {
    function openLink() {
      const id = new URLSearchParams(location.search).get("work");
      if (id) {
        select(id);
        document.getElementById("work")?.scrollIntoView({ block: "start" });
      }
    }
    const timer = setTimeout(openLink, 0);
    window.addEventListener("popstate", openLink);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", openLink);
    };
  }, [activity.id]);
  function create(title: string, kind: string) {
    return {
      ...blank,
      title,
      kind,
      project: activity.id,
      id: crypto.randomUUID(),
    };
  }
  async function save(events: EventData[]) {
    if (lock.current || !events.length) return;
    lock.current = true;
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch("/api/work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(events),
      });
      if (!response.ok) {
        if (response.status === 409) await load();
        throw Error((await response.json()).error);
      }
      await load();
      window.dispatchEvent(new Event("august-work"));
      notifyUniverseUpdated();
      edit(null);
      review([]);
      paste("");
      log("");
      write("");
      propose(null);
      filterBy("All");
      select(events[0].operation === "Workflow" ? "" : events[0].id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn’t save. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function record(kind: string, title: string, comment = "") {
    void save([
      {
        ...create(title || kind, kind),
        operation: "Log",
        state: "Completed",
        comment,
      },
    ]);
  }
  function previewText() {
    const unique = new Set<string>();
    return preview.flatMap((p) => {
      const item = items.find((i) => i.id === p.id && i.state !== "Completed");
      if (!item || unique.has(item.id)) return [];
      unique.add(item.id);
      const comment = [
        p.change,
        p.tests && "Reported tests: " + p.tests,
        p.limits && "Limitations: " + p.limits,
        p.commits && "Commits: " + p.commits,
        "Original report\n" + report,
      ]
        .filter(Boolean)
        .join("\n");
      return [
        {
          ...item,
          comment,
          operation: p.ready ? "Report" : "Update",
          next: p.next,
        },
      ];
    });
  }
  const kinds = workflows[flow];
  const primaryAddLabel: Record<Flow, string> = {
    General: "Add item",
    Software: "Add work item",
    Career: "Add opportunity",
    Markets: "Add research",
    Competition: "Add deliverable",
    Learning: "Add learning item",
    Movies: "Add watchlist item",
    Fitness: "Add session",
  };
  const primaryKind = flow === "Markets" ? "Research" : kinds[0];
  const emptyWorkspaceMessage =
    flow === "Career"
      ? "Use activity quick actions to record applications and responses. Add a named opportunity only when useful."
      : flow === "Markets"
        ? "Use activity quick actions for portfolio checks and decisions. Add a named position or research item only when useful."
        : flow === "Competition"
          ? "Track a research topic, prototype, or submission when you want more detail."
          : flow === "Learning"
            ? "Use quick actions for everyday practice. Add a concept or learning project when it needs more detail."
            : flow === "Movies"
              ? "Use quick actions to record what you watched or want to try."
              : flow === "Fitness"
                ? "Use quick actions to record a session or rest day."
                : flow === "Software"
                  ? "Add a feature, issue, or investigation when it needs ongoing tracking."
                  : "Add a responsibility or deliverable when it needs ongoing tracking.";
  const openStages =
    flow === "Career"
      ? [
          "Applied",
          "Response received",
          "Interview scheduled",
          "Offered",
          "Rejected",
        ]
      : flow === "Competition"
        ? ["Researching", "Prototyping", "Submitted"]
        : [];
  const stageList = [...new Set([...openStages, ...items.map((i) => i.state)])];
  const reportProjects = board.items.some(
    (i) =>
      i.project !== activity.id &&
      report.toLowerCase().includes(i.title.toLowerCase()),
  );
  const [capture, write] = useState("");
  const titleClues = report
    .split(/\r?\n/)
    .filter((line) =>
      /^(project|repository|repo|activity)\s*[:=-]/i.test(line.trim()),
    );
  const mismatch = titleClues.some(
    (line) => !line.toLowerCase().includes(activity.name.toLowerCase()),
  );
  const [suggestion, propose] = useState<EventData | null>(null);
  function interpret() {
    const options = items.filter(
      (i) =>
        i.state !== "Completed" &&
        capture.toLowerCase().includes(i.title.toLowerCase()),
    );
    const item = options.length === 1 ? options[0] : undefined;
    if (!item) {
      setProblem(
        "Include exactly one open work title, or use Paste agent report to choose items.",
      );
      return;
    }
    const failed =
      /\b(fail\w*|broken|didn.t work|doesn.t work|not working|not passed|not verified|not successfully|did not pass|did not work|not completed)\b/i.test(
        capture,
      );
    const verified =
      /\b(i tested|i verified|my test)\b/i.test(capture) &&
      /\b(successfully|passed|works|working)\b/i.test(capture);
    const reported =
      /\b(implemented|finished|fixed|added|built|completed)\b/i.test(capture);
    const operation =
      item.state === "Awaiting verification" && failed
        ? "Failed"
        : item.state === "Awaiting verification" && verified
          ? "Verified"
          : reported && !failed
            ? "Report"
            : "Update";
    propose({
      ...item,
      comment: capture,
      operation,
      next: operation === "Report" ? "Verify " + item.title : item.next,
    });
    setProblem("");
  }

  const entries = items.filter(
    (i) => filter === "All" || i.state === filter || i.kind === filter,
  );
  const milestones = items
    .filter((i) =>
      ["Milestone", "Release", "Submission", "Deliverable"].includes(i.kind),
    )
    .sort((a, b) => (a.deadline || "z").localeCompare(b.deadline || "z"));
  function row(w: WorkItem, level = 0): React.ReactNode {
    const expanded = selected === w.id;
    return (
      <div
        key={w.id}
        style={{ marginLeft: Math.min(level, 3) * 16 }}
        className="border-t border-border"
      >
        <button
          className="w-full text-left py-4 grid gap-2 md:grid-cols-[1fr_12rem_7rem] items-center hover:text-accent cursor-pointer"
          aria-expanded={expanded}
          onClick={() => {
            select(expanded ? "" : w.id);
            edit(null);
          }}
        >
          <span className="min-w-0">
            <small className="text-muted">
              {w.kind} {w.owner && " · " + w.owner}{" "}
              {w.deadline && " · Due " + w.deadline}
            </small>
            <strong className="block break-words">{w.title}</strong>
            {w.next && <span className="text-sm text-muted">{w.next}</span>}
          </span>
          <Badge state={w.state} />
          <span className="text-sm text-accent flex items-center gap-1">
            {expanded ? "Close" : nextAction(w)} <ChevronRight size={14} />
          </span>
        </button>
        {expanded && (
          <div className="space-y-4 rounded-2xl bg-background p-4 mb-4">
            <small className="text-muted">Last updated {date(w.at)}</small>
            {w.next && (
              <p className="text-sm font-medium">
                Next action &middot; {w.next}
              </p>
            )}
            {w.parent && (
              <button
                className={button}
                onClick={() => {
                  filterBy("All");
                  select(w.parent);
                }}
              >
                Parent &middot; {items.find((i) => i.id === w.parent)?.title}
              </button>
            )}
            {w.description && (
              <p className="whitespace-pre-wrap">{w.description}</p>
            )}
            {w.resource && (
              <a
                className="text-accent underline break-all"
                href={w.resource}
                target="_blank"
                rel="noreferrer"
              >
                {w.resource}
              </a>
            )}
            {w.evidence && <p>Evidence · {w.evidence}</p>}
            {w.state === "Awaiting verification" && (
              <p className="text-accent text-sm">
                Implementation reported. Your test is pending.
              </p>
            )}
            {draft?.id === w.id ? (
              <Editor
                key={w.id}
                initial={draft}
                items={items}
                flow={flow}
                busy={busy}
                onSave={save}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                <button className={primary} onClick={() => edit(w)}>
                  {w.state === "Failed verification"
                    ? "Reassign or update"
                    : w.state === "Awaiting verification"
                      ? "Verify implementation"
                      : "Update work"}
                </button>
                <button
                  className={button}
                  onClick={() => edit({ ...create("", w.kind), parent: w.id })}
                >
                  Add child
                </button>
                {w.state === "Completed" && (
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      save([{ ...w, operation: "Reopen", comment: "" }])
                    }
                  >
                    Reopen
                  </button>
                )}
              </div>
            )}
            <h3 className="text-sm font-semibold">History</h3>
            {w.history
              .slice()
              .reverse()
              .map((e, j) => (
                <div
                  key={e.version}
                  className="border-l-2 border-accent/40 pl-4 text-sm space-y-1"
                >
                  <small className="text-muted">
                    {date(e.at)} · {e.operation} {e.owner && " · " + e.owner}
                  </small>
                  <p>
                    {w.history[e.version - 2]?.state &&
                    w.history[e.version - 2].state !== e.state
                      ? w.history[e.version - 2].state + " → "
                      : ""}
                    {e.state}
                  </p>
                  {e.comment && (
                    <p className="whitespace-pre-wrap break-words">
                      {e.comment}
                    </p>
                  )}
                  {j > 0 && e.next && (
                    <p className="text-muted">Next &middot; {e.next}</p>
                  )}
                  {e.resource && e.resource !== w.resource && (
                    <p className="break-all">{e.resource}</p>
                  )}
                  {j > 0 &&
                    e.description &&
                    e.description !== w.description && <p>{e.description}</p>}
                  {j > 0 && e.title !== w.title && <small>{e.title}</small>}
                  {e.evidence && <p>{e.evidence}</p>}
                </div>
              ))}
          </div>
        )}
        {entries.filter((i) => i.parent === w.id).map((i) => row(i, level + 1))}
      </div>
    );
  }
  if (
        !configuredFlow &&
        !items.length &&
        ["Career", "Markets", "Competition", "Learning", "Movies", "Fitness"].includes(flow)
  ) {
    if (flow === "Career" && hasCareerUpdates) {
      return (
        <section id="work" className={panel + " scroll-mt-6"}>
          <h2 className={heading}>Job-search updates</h2>
          <CareerUpdateSummary counts={careerCounts} />
        </section>
      );
    }
    return null;
  }
  return (
    <section id="work" className={panel + " scroll-mt-6"}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className={heading}>{flow === "Career" ? "Job search" : "Current work"}</h2>
        <select
          className={field + " w-auto!"}
          value={flow}
          aria-label="Tracking workflow"
          disabled={busy || !ready}
          onChange={(e) =>
            save([
              {
                ...create(activity.name, e.target.value),
                operation: "Workflow",
              },
            ])
          }
        >
          {Object.keys(workflows).map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {flow === "Career" && hasCareerUpdates && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Recorded job-search updates</h3>
          <CareerUpdateSummary counts={careerCounts} />
        </div>
      )}
      {(error || problem) && (
        <p role="alert" className="text-rose-500">
          {error || problem}
        </p>
      )}
      <fieldset disabled={!ready || busy} className="space-y-4 min-w-0">
        {items.some((w) => w.operation !== "Log") && (
          <Progress items={items.filter((w) => w.operation !== "Log")} />
        )}
        {items.some((w) => w.operation === "Log") && (
          <section className="space-y-2">
            <h3 className="text-sm text-muted">Today</h3>
            <Totals
              items={items.filter((w) => w.operation === "Log")}
              since={today}
            />
          </section>
        )}
        {milestones.length > 0 && (
          <div className="flex items-start gap-2 overflow-x-auto py-2">
            {milestones.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  filterBy("All");
                  select(m.id);
                }}
                className="text-left flex-1 min-w-32 border-t-2 pt-2"
                style={{
                  borderColor:
                    m.state === "Completed"
                      ? "var(--sage-ink)"
                      : "var(--border)",
                }}
              >
                <span className="text-xs text-muted">
                  {m.deadline || m.kind}
                </span>
                <strong className="block text-sm">{m.title}</strong>
                <Badge state={m.state} />
              </button>
            ))}
          </div>
        )}
        {items.length === 0 && (
          <p className="text-sm text-muted">{emptyWorkspaceMessage}</p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            className={primary}
            onClick={() => {
              log("");
              edit(create("", primaryKind));
              select("");
            }}
          >
            <Plus size={16} />
            {primaryAddLabel[flow]}
          </button>
          {flow === "Software" && (
            <button
              className={button + " flex gap-2 items-center"}
              onClick={() => {
                log("report");
                edit(null);
              }}
            >
              <ClipboardPaste size={15} />
              Paste agent report
            </button>
          )}
          {flow === "Competition" &&
            ["Research", "Idea", "Prototype", "Submission"].map((k) => (
              <button
                className={button}
                key={k}
                onClick={() => {
                  edit(create("", k));
                  select("");
                }}
              >
                {k}
              </button>
            ))}
          {flow === "Learning" &&
            ["Concept", "Practice", "Demonstration"].map((k) => (
              <button
                className={button}
                key={k}
                onClick={() => {
                  edit(create("", k));
                  select("");
                }}
              >
                {k}
              </button>
            ))}
        </div>
        {items.length > 0 && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              interpret();
            }}
          >
            <div className="flex gap-2">
              <input
                aria-label="Work update"
                className={field}
                value={capture}
                onChange={(e) => {
                  write(e.target.value);
                  propose(null);
                }}
                placeholder="Write a short update with an item title"
              />
              <button className={button} disabled={!capture.trim()}>
                Preview
              </button>
            </div>
            {suggestion && (
              <button
                className={primary}
                type="button"
                onClick={() => save([suggestion])}
              >
                {suggestion.operation} &middot; {suggestion.title} &middot;{" "}
                {suggestion.operation === "Report"
                  ? "Awaiting verification"
                  : suggestion.operation === "Verified"
                    ? "Completed"
                    : suggestion.operation === "Failed"
                      ? "Failed verification"
                      : suggestion.state}
              </button>
            )}
          </form>
        )}
        {logging && (
          <div className="space-y-3 bg-background rounded-2xl p-4">
            <div className="flex justify-between">
              <h3>
                {logging === "report"
                  ? "Review report · " + activity.name
                  : logging}
              </h3>
              <button
                aria-label="Close report"
                onClick={() => {
                  log("");
                  review([]);
                  paste("");
                }}
              >
                <X size={18} />
              </button>
            </div>
            {logging === "report" ? (
              <>
                <p className="text-sm text-muted">
                  Review each match before saving. Agent checks are recorded
                  separately from your tests.
                </p>
                <textarea
                  className={field}
                  aria-label="Agent report"
                  rows={5}
                  placeholder="Paste the implementation report. Include work titles for matching."
                  value={report}
                  onChange={(e) => {
                    paste(e.target.value);
                    review([]);
                  }}
                />
                {report.length > 6500 && (
                  <p role="alert">Preview up to 6,500 characters at a time.</p>
                )}
                {titleClues.length > 0 && (
                  <p className="text-sm break-words">
                    {titleClues.join(" / ")}
                  </p>
                )}
                {mismatch && (
                  <p className="text-accent">
                    The reported project differs from this workspace. Choose
                    each match manually.
                  </p>
                )}
                {reportProjects && (
                  <p className="text-sm text-accent">
                    This text also matches work in another activity. Check the
                    project before applying.
                  </p>
                )}
                <button
                  className={button}
                  disabled={!report.trim() || report.length > 6500}
                  onClick={() =>
                    review(
                      parseReport(report, items).map((p) =>
                        reportProjects || mismatch
                          ? { ...p, id: "", ready: false }
                          : p,
                      ),
                    )
                  }
                >
                  Preview changes
                </button>
                {preview.map((p, i) => (
                  <div
                    className="space-y-2 border-t border-border pt-3"
                    key={i}
                  >
                    <label className="text-sm">
                      Work item
                      <select
                        className={field}
                        value={p.id}
                        onChange={(e) =>
                          review(
                            preview.map((r, j) =>
                              i === j
                                ? { ...r, id: e.target.value, ready: false }
                                : r,
                            ),
                          )
                        }
                      >
                        <option value="">Skip or choose an item</option>
                        {items
                          .filter((w) => w.state !== "Completed")
                          .map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.title} · {w.owner}
                            </option>
                          ))}
                      </select>
                    </label>
                    {(
                      ["change", "tests", "limits", "next", "commits"] as const
                    ).map((k, j) => (
                      <label className="block text-sm text-muted" key={k}>
                        {
                          [
                            "Implementation & changes",
                            "Reported tests",
                            "Limitations",
                            "Your next action",
                            "Commits",
                          ][j]
                        }
                        <textarea
                          rows={1}
                          className={field}
                          value={p[k]}
                          onChange={(e) =>
                            review(
                              preview.map((r, n) =>
                                i === n ? { ...r, [k]: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </label>
                    ))}
                    <label className="text-sm">
                      <input
                        type="checkbox"
                        checked={p.ready}
                        disabled={!p.id}
                        onChange={(e) =>
                          review(
                            preview.map((r, n) =>
                              i === n ? { ...r, ready: e.target.checked } : r,
                            ),
                          )
                        }
                      />{" "}
                      Implementation reported · request my verification
                    </label>
                  </div>
                ))}
                {preview.length > 0 && (
                  <button
                    className={primary}
                    disabled={
                      !previewText().length ||
                      previewText().length !==
                        preview.filter((p) => p.id).length
                    }
                    onClick={() => save(previewText())}
                  >
                    Apply updates
                  </button>
                )}
              </>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  record(
                    logging,
                    String(form.get("title")),
                    String(form.get("reason")),
                  );
                }}
              >
                <input
                  className={field}
                  name="title"
                  placeholder={
                    logging === "Application"
                      ? "Company and position (optional)"
                      : "Subject"
                  }
                />
                <input
                  className={field}
                  name="reason"
                  placeholder="Reasoning or notes"
                />
                <button className={primary}>Record {logging}</button>
              </form>
            )}
          </div>
        )}
        {draft && !draft.version && (
          <div className="bg-background p-4 space-y-3 rounded-2xl">
            <button
              className="float-right"
              aria-label="Cancel creation"
              onClick={() => edit(null)}
            >
              <X size={16} />
            </button>
            <h3>{draft.parent ? "New child item" : "New work"}</h3>
            <Editor
              initial={draft}
              key={draft.id}
              items={items}
              flow={flow}
              busy={busy}
              onSave={save}
            />
          </div>
        )}
        {items.length > 0 && (
          <div className="flex gap-2 flex-wrap pb-1">
            {[
              "All",
              ...new Set([...stageList, ...items.map((w) => w.kind)]),
            ].map((f) => (
              <button
                key={f}
                className={
                  button +
                  " whitespace-nowrap " +
                  (filter === f ? "text-accent bg-accent/10" : "text-muted")
                }
                aria-pressed={filter === f}
                onClick={() => filterBy(f)}
              >
                {f}
                {f !== "All" &&
                  " (" +
                    items.filter((w) => w.kind === f || w.state === f).length +
                    ")"}
              </button>
            ))}
          </div>
        )}
        {entries
          .filter((w) => !entries.some((i) => i.id === w.parent))
          .map((w) => row(w))}
        {items.length > 0 && (
          <details className="rounded-2xl p-4 bg-background">
            <summary className="cursor-pointer text-sm text-muted">
              Activity timeline
            </summary>
            {items
              .flatMap((w) => w.history)
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((e) => (
                <button
                  className="block text-left py-3 text-sm border-b border-border"
                  key={e.id + e.version}
                  onClick={() => {
                    filterBy("All");
                    select(e.id);
                  }}
                >
                  {date(e.at)} &middot; {e.title} &middot; {e.state}
                </button>
              ))}
          </details>
        )}
        {tasks.length > 0 && (
          <details>
            <summary className="text-sm cursor-pointer text-muted">
              Related tasks · {tasks.length}
            </summary>
            {tasks.map((t) => (
              <Link
                key={t.id}
                href="/tasks"
                className="block py-2 text-sm hover:text-accent"
              >
                {t.title} ↗
              </Link>
            ))}
          </details>
        )}
      </fieldset>
    </section>
  );
}
