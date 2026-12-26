"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  Loader2,
  Pin,
  Sparkles,
  TrendingUp,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { ZeroPressureOnboarding } from "@/components/ZeroPressureOnboarding";
import {
  notifyUniverseUpdated,
  runUniverseAction,
  useReopenOverview,
} from "@/lib/use-activity-hub";
import { inferQuickActionFromLabel, type ActivityQuickAction } from "@/lib/quick-actions";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatGap(days: number | null) {
  if (days === null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

const IDENTITY_TONES = [
  "bg-rose-500/12 text-rose-700 dark:text-rose-300",
  "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  "bg-teal-500/12 text-teal-700 dark:text-teal-300",
];

const NAMED_TONES: Record<string, string> = {
  rose: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
  emerald: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  sky: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  amber: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  violet: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  teal: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
};

function identityTone(name: string, color?: string) {
  if (color && NAMED_TONES[color]) return NAMED_TONES[color];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return IDENTITY_TONES[Math.abs(hash) % IDENTITY_TONES.length];
}

const ONBOARDING_SKIP_KEY = "august-onboarding-skipped";

export default function HomePage() {
  const { data, loading, error, refresh } = useReopenOverview(14);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openAttentionSource, setOpenAttentionSource] = useState<string | null>(null);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [captureDraft, setCaptureDraft] = useState("");
  const [onboardingSkipped, setOnboardingSkipped] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(ONBOARDING_SKIP_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [tapReward, setTapReward] = useState<{
    text: string;
    noteId?: string;
    isMajorMilestone?: boolean;
  } | null>(null);
  const [today] = useState(() => new Date());

  async function handleAttention(id: string, value: string, toast?: string) {
    setBusyId(id);
    try {
      await runUniverseAction("attention_state", id, value);
      if (toast) {
        setTapReward({ text: toast });
        setTimeout(() => setTapReward(null), 4000);
      }
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleOneTapLog(
    e: React.MouseEvent,
    activityId: string,
    activityName: string,
    actionDef: ActivityQuickAction,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const keyId = `${activityId}:${actionDef.label}`;
    if (busyId === keyId) return;
    setBusyId(keyId);
    try {
      const eventId = `${activityId}:${actionDef.id}:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const res = await runUniverseAction(
        "quick_action_log",
        activityId,
        JSON.stringify({
          actionId: actionDef.id,
          label: actionDef.label,
          behavior: actionDef.behavior,
          nextState: actionDef.nextState,
          setsVerificationPending: actionDef.setsVerificationPending,
          clearsVerificationPending: actionDef.clearsVerificationPending,
          incrementCounter: actionDef.incrementCounter,
          createFollowUp: actionDef.createFollowUp,
          eventId,
          occurredAt: new Date().toISOString(),
        }),
      );
      const ack =
        typeof res?.acknowledgement === "string" && res.acknowledgement.trim()
          ? res.acknowledgement.trim()
          : `Logged “${actionDef.label}” for ${activityName}.`;
      setTapReward({
        text: ack,
        noteId: typeof res?.noteId === "string" ? res.noteId : undefined,
        isMajorMilestone: Boolean(res?.isMajorMilestone),
      });
      notifyUniverseUpdated();
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndoReward() {
    if (!tapReward?.noteId) return;
    setBusyId("undo-reward");
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(tapReward.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setTapReward(null);
        notifyUniverseUpdated();
        refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  const snap = data?.snapshot;

  const focusActivities = useMemo(() => {
    if (!snap) return [];
    const seen = new Set<string>();
    return [...snap.pinnedActivities, ...snap.ongoingActivities].filter((a) => {
      if (seen.has(a.activityId)) return false;
      seen.add(a.activityId);
      return true;
    });
  }, [snap]);

  const progressHighlights = useMemo(() => {
    if (!snap) return [];
    return (snap.progressHighlights || []).slice(0, 3);
  }, [snap]);

  const isBrandNew =
    Boolean(snap) &&
    focusActivities.length === 0 &&
    (snap?.attentionItems.length ?? 0) === 0 &&
    progressHighlights.length === 0 &&
    (snap?.discoveries.length ?? 0) === 0;

  const visibleAttention = snap
    ? showAllAttention
      ? snap.attentionItems
      : snap.attentionItems.slice(0, 3)
    : [];

  return (
    <div className="mx-auto w-full max-w-[1320px] px-6 py-7 md:px-10 md:py-9 space-y-9">
      {/* A. Personal Greeting — compact, no filler */}
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">
            {format(today, "EEEE, MMMM d")}
          </p>
          <h1 className="text-3xl md:text-4xl font-serif font-medium text-foreground tracking-tight mt-0.5">
            {greetingForHour(today.getHours())}
          </h1>
        </div>
        <Link
          href="/journey"
          className="text-sm text-muted hover:text-accent transition-colors inline-flex items-center gap-1"
        >
          Journey <ArrowRight size={14} />
        </Link>
      </header>

      {/* F. Contextual Quick Capture */}
      <section aria-label="Quick capture" className="space-y-3">
        <QuickCapture
          value={captureDraft}
          onValueChange={setCaptureDraft}
          onSaved={refresh}
        />

        {tapReward && (
          <div
            role="status"
            className={`rounded-xl px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 ${
              tapReward.isMajorMilestone
                ? "bg-[var(--accent-soft)] text-accent ring-1 ring-accent/30"
                : "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
            }`}
          >
            <span className="flex items-center gap-2">
              {tapReward.isMajorMilestone ? <Sparkles size={16} /> : <Check size={16} />}
              {tapReward.text}
            </span>
            <div className="flex items-center gap-3 text-xs">
              {tapReward.noteId && (
                <button
                  type="button"
                  disabled={busyId === "undo-reward"}
                  onClick={() => void handleUndoReward()}
                  className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                >
                  <Undo2 size={12} /> Undo
                </button>
              )}
              <button
                type="button"
                onClick={() => setTapReward(null)}
                className="opacity-75 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </section>

      {error ? (
        <div
          role="alert"
          className="august-card rounded-2xl p-6 text-base text-foreground flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={refresh}
            className="august-pill rounded-xl px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="flex items-center gap-2.5 text-base text-muted py-10" role="status">
          <Loader2 size={18} className="animate-spin text-accent" /> Loading…
        </p>
      ) : data && snap ? (
        <>
          {isBrandNew && !onboardingSkipped ? (
            <ZeroPressureOnboarding
              onCreated={refresh}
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
              <p className="text-base text-foreground font-medium">
                Ready whenever you are.
              </p>
              <p className="text-sm text-muted">
                Drop a quick note above, or head to{" "}
                <Link href="/world" className="text-accent hover:underline">
                  My World
                </Link>{" "}
                whenever you want to track an activity.
              </p>
            </section>
          ) : (
            <>
              {/* B. Meaningful Progress — grounded wins & before/after comparisons */}
              {progressHighlights.length > 0 && (
                <section aria-labelledby="progress-heading" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="progress-heading"
                      className="text-lg font-serif font-medium text-foreground flex items-center gap-2"
                    >
                      <TrendingUp size={17} className="text-[var(--sage-ink)]" /> Meaningful progress
                    </h2>
                    <Link
                      href="/journey"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      Timeline <ArrowRight size={14} />
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {progressHighlights.map((item) => (
                      <Link
                        key={item.id}
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="august-card august-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sage-ink)]">
                            {item.activityName}
                          </span>
                          {item.comparison ? (
                            <div className="space-y-2 text-sm">
                              <p className="text-muted leading-snug">
                                <span className="font-medium text-foreground/70">
                                  {item.comparison.earlierLabel}:
                                </span>{" "}
                                {item.comparison.earlierText}
                              </p>
                              <p className="text-foreground font-medium leading-snug">
                                <span className="text-[var(--sage-ink)]">
                                  {item.comparison.nowLabel}:
                                </span>{" "}
                                {item.comparison.nowText}
                              </p>
                            </div>
                          ) : (
                            <p className="text-[15px] font-medium leading-snug text-foreground">
                              {item.headline}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* C. Needs Your Attention — 2–3 crisp actionable items */}
              {visibleAttention.length > 0 && (
                <section aria-labelledby="attention-heading" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="attention-heading"
                      className="text-lg font-serif font-medium text-foreground flex items-center gap-2"
                    >
                      <Bell size={17} className="text-accent" /> Needs your attention
                    </h2>
                    {snap.attentionItems.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllAttention((v) => !v)}
                        className="text-sm text-muted hover:text-accent cursor-pointer"
                      >
                        {showAllAttention ? "Show fewer" : `View all (${snap.attentionItems.length})`}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {visibleAttention.map((item) => {
                      const isVerify = item.kind === "verification_pending";
                      const isPlan =
                        item.kind === "commitment_followup" || item.kind === "return_intention";
                      return (
                        <div
                          key={item.id}
                          className="august-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-base font-semibold text-foreground truncate">
                                {item.activityName}
                              </span>
                              {item.gapDays !== null && (
                                <span className="text-xs text-muted shrink-0">
                                  {formatGap(item.gapDays)}
                                </span>
                              )}
                            </div>
                            <p className="text-[15px] leading-snug text-foreground/90 line-clamp-2">
                              {item.summary}
                            </p>
                            {openAttentionSource === item.id && (
                              <div className="pt-2 space-y-1.5">
                                {item.sources.map((s) => (
                                  <blockquote
                                    key={s.observationId}
                                    className="text-xs text-muted border-l-2 border-accent pl-2.5"
                                  >
                                    {s.quote}
                                  </blockquote>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-border/60">
                            {isPlan ? (
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="august-pill rounded-lg px-3 py-1.5 text-xs font-semibold"
                              >
                                Continue
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() =>
                                  handleAttention(
                                    item.id,
                                    "resolved",
                                    isVerify
                                      ? `Marked ${item.activityName} tested.`
                                      : `Resolved for ${item.activityName}.`,
                                  )
                                }
                                className="august-pill rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                {isVerify ? "Mark tested" : "Resolve"}
                              </button>
                            )}
                            {!isPlan && (
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="rounded-lg px-2.5 py-1.5 text-xs text-muted hover:text-foreground"
                              >
                                Open
                              </Link>
                            )}
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                handleAttention(
                                  item.id,
                                  `deferred:${new Date(Date.now() + 3 * 86400000).toISOString()}`,
                                )
                              }
                              className="rounded-lg px-2 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
                            >
                              {isPlan ? "Defer" : "Later"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenAttentionSource(
                                  openAttentionSource === item.id ? null : item.id,
                                )
                              }
                              className="rounded-lg px-2 py-1.5 text-xs text-muted hover:text-accent cursor-pointer"
                            >
                              {openAttentionSource === item.id ? "Hide" : "Source"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleAttention(item.id, "dismissed")}
                              aria-label={`Dismiss ${item.title}`}
                              className="ml-auto rounded-lg p-1 text-muted hover:text-foreground cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* D. My Current Activities — recognizable, compact, 1–3 quick actions, zero technical metadata */}
              {focusActivities.length > 0 && (
                <section aria-labelledby="activities-heading" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="activities-heading"
                      className="text-lg font-serif font-medium text-foreground"
                    >
                      My current activities
                    </h2>
                    <Link
                      href="/world"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      My World <ArrowRight size={14} />
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {focusActivities.slice(0, 6).map((act) => {
                      const quickPills: ActivityQuickAction[] = (
                        act.quickActionDefs?.length
                          ? act.quickActionDefs
                          : (act.quickActions || []).map(inferQuickActionFromLabel)
                      ).slice(0, 3);
                      const initial = act.icon || act.name.trim().charAt(0).toUpperCase() || "A";
                      return (
                        <Link
                          key={act.activityId}
                          href={`/activities/${encodeURIComponent(act.activityId)}`}
                          className="august-card august-card-interactive group rounded-2xl p-5 flex flex-col gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${identityTone(
                                act.name,
                                act.color,
                              )}`}
                            >
                              {initial}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-base font-semibold text-foreground group-hover:text-accent transition-colors flex items-center gap-1.5 min-w-0">
                                  {act.pinned && <Pin size={12} className="text-accent shrink-0" />}
                                  <span className="truncate">{act.name}</span>
                                </h3>
                                <span className="text-xs text-muted shrink-0">
                                  {formatGap(act.gapDays)}
                                </span>
                              </div>
                              {act.unresolvedIssueCount > 0 && (
                                <p className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                                  <AlertCircle size={12} /> {act.unresolvedIssueCount} open
                                </p>
                              )}
                            </div>
                          </div>

                          <p className="text-sm leading-relaxed text-muted line-clamp-2">
                            {act.lastSummary}
                          </p>

                          {quickPills.length > 0 && (
                            <div className="mt-auto pt-1 flex flex-wrap items-center gap-1.5">
                              {quickPills.map((def) => {
                                const tapKey = `${act.activityId}:${def.label}`;
                                return (
                                  <button
                                    key={def.id + def.label}
                                    type="button"
                                    disabled={busyId === tapKey}
                                    onClick={(e) =>
                                      void handleOneTapLog(e, act.activityId, act.name, def)
                                    }
                                    className="august-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium cursor-pointer"
                                  >
                                    {busyId === tapKey ? (
                                      <Loader2 size={11} className="animate-spin" />
                                    ) : (
                                      <Zap size={11} className="opacity-65" />
                                    )}
                                    {def.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* E. Personal Discovery — 1–2 genuine memories only; omitted completely when empty */}
              {snap.discoveries.length > 0 && (
                <section aria-labelledby="discovery-heading" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="discovery-heading"
                      className="text-lg font-serif font-medium text-foreground flex items-center gap-2"
                    >
                      <Sparkles size={17} className="text-accent" /> From your memory
                    </h2>
                    <Link
                      href="/memories?tab=discover"
                      className="text-sm text-muted hover:text-accent inline-flex items-center gap-1"
                    >
                      Explore <ArrowRight size={14} />
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {snap.discoveries.slice(0, 2).map((d) => (
                      <Link
                        key={d.id}
                        href={`/activities/${encodeURIComponent(d.activityId)}`}
                        className="august-card august-card-interactive rounded-2xl p-5 space-y-1.5"
                      >
                        <span className="text-base font-semibold text-foreground block truncate">
                          {d.title}
                        </span>
                        <p className="text-sm leading-relaxed text-muted line-clamp-2">
                          {d.summary}
                        </p>
                        <p className="text-xs text-muted/80">{d.why}</p>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
