"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  Bell,
  Loader2,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { QuickCapture } from "@/components/QuickCapture";
import { ZeroPressureOnboarding } from "@/components/ZeroPressureOnboarding";
import { SectionHeading } from "@/components/ActivityIdentity";
import {
  runUniverseAction,
  useReopenOverview, useActivities,
} from "@/lib/use-activity-hub";
import { WorkOverview } from "@/components/WorkBoard";
import type { ActivityQuickAction } from "@august/shared";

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
  const {activities,refresh:refreshActivities}=useActivities();
  const [notice,showNotice]=useState("");
  const [today] = useState(() => new Date());

  async function handleAttention(id: string, value: string, toast?: string) {
    setBusyId(id);
    try {
      await runUniverseAction("attention_state", id, value);
      if (toast) showNotice(toast);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleHomeQuickAction(
    activityId: string,
    action: ActivityQuickAction,
  ) {
    setBusyId(activityId);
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
          eventId: `home:${activityId}:${action.id}:${crypto.randomUUID()}`,
          occurredAt: new Date().toISOString(),
        }),
      );
      showNotice(result?.acknowledgement || `${action.label} recorded.`);
      refresh();
      refreshActivities();
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : "Could not record that update.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const snap = data?.snapshot;

  const progressHighlights = useMemo(() => {
    if (!snap) return [];
    return (snap.progressHighlights || []).slice(0, 3);
  }, [snap]);

  const isBrandNew =
    Boolean(snap) &&
    activities.length === 0 &&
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


      {notice&&<button className="text-sm text-muted" onClick={()=>showNotice("")}>{notice} &middot; Dismiss</button>}
      <section aria-label="Quick capture" className="space-y-3">
        <QuickCapture
          value={captureDraft}
          onValueChange={setCaptureDraft}
          onSaved={refresh}
        />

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
          {!isBrandNew && (
            <WorkOverview
              activities={activities}
              resume={data.resume}
              developments={data.developments}
              busyActivityId={busyId}
              onQuickAction={handleHomeQuickAction}
            />
          )}
          {isBrandNew && !onboardingSkipped ? (
            <ZeroPressureOnboarding
              onCreated={()=>{refresh();refreshActivities()}}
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
              {/* C. Needs Your Attention — single calm surface instead of boxed card walls */}
              {visibleAttention.length > 0 && (
                <section aria-labelledby="attention-heading" className="space-y-3.5">
                  <SectionHeading
                    id="attention-heading"
                    title="Needs your attention"
                    icon={<Bell size={17} className="text-accent" />}
                    rightSlot={
                      snap.attentionItems.length > 3 ? (
                        <button
                          type="button"
                          onClick={() => setShowAllAttention((v) => !v)}
                          className="text-sm text-muted hover:text-accent cursor-pointer"
                        >
                          {showAllAttention ? "Show fewer" : `View all (${snap.attentionItems.length})`}
                        </button>
                      ) : undefined
                    }
                  />
                  <div className="august-card rounded-2xl divide-y divide-border/50">
                    {visibleAttention.map((item) => {
                      const isVerify = item.kind === "verification_pending";
                      const isPlan =
                        item.kind === "commitment_followup" || item.kind === "return_intention";
                      return (
                        <div
                          key={item.id}
                          className="p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2.5">
                              <span className="text-base font-semibold text-foreground truncate">
                                {item.activityName}
                              </span>
                              {item.gapDays !== null && (
                                <span className="text-xs text-muted shrink-0">
                                  {formatGap(item.gapDays)}
                                </span>
                              )}
                            </div>
                            <p className="text-[15px] leading-snug text-foreground/85 line-clamp-2">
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

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isPlan || isVerify ? (
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="august-pill inline-flex items-center min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                              >
                                {isVerify?"Review source":"Continue"}
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() =>
                                  handleAttention(
                                    item.id,
                                    "resolved",
                                    `Resolved for ${item.activityName}.`,
                                  )
                                }
                                className="august-pill inline-flex items-center min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                Resolve
                              </button>
                            )}
                            {!isPlan && (
                              <Link
                                href={`/activities/${encodeURIComponent(item.activityId)}`}
                                className="inline-flex items-center min-h-[38px] rounded-xl px-2.5 py-1.5 text-xs text-muted hover:text-foreground"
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
                              className="inline-flex items-center min-h-[38px] rounded-xl px-2.5 py-1.5 text-xs text-muted hover:text-foreground cursor-pointer"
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
                              className="inline-flex items-center min-h-[38px] rounded-xl px-2 py-1.5 text-xs text-muted hover:text-accent cursor-pointer"
                            >
                              {openAttentionSource === item.id ? "Hide" : "Source"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleAttention(item.id, "dismissed")}
                              aria-label={`Dismiss ${item.title}`}
                              className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl text-muted hover:text-foreground cursor-pointer"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* B. Meaningful Progress — open editorial strip (fewer bordered rectangles) */}
              {progressHighlights.length > 0 && (
                <section aria-labelledby="progress-heading" className="space-y-4">
                  <SectionHeading
                    id="progress-heading"
                    title="Recent journal highlights"
                    icon={<TrendingUp size={17} className="text-[var(--sage-ink)]" />}
                    actionHref="/journey?tab=progress"
                    actionLabel="All progress"
                  />
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {progressHighlights.map((item) => (
                      <Link
                        key={item.id}
                        href={`/activities/${encodeURIComponent(item.activityId)}`}
                        className="august-band group rounded-2xl border-l-2 border-[var(--sage-ink)]/55 px-4 py-3.5 space-y-1.5"
                      >
                        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sage-ink)]">
                          {item.activityName}
                        </span>
                        {item.comparison ? (
                          <div className="space-y-1.5 text-sm">
                            <p className="text-muted leading-snug">
                              <span className="font-medium text-foreground/75">
                                {item.comparison.earlierLabel}:
                              </span>{" "}
                              {item.comparison.earlierText}
                            </p>
                            <p className="text-foreground font-medium leading-snug group-hover:text-accent transition-colors">
                              <span className="text-[var(--sage-ink)]">
                                {item.comparison.nowLabel}:
                              </span>{" "}
                              {item.comparison.nowText}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[15px] font-medium leading-snug text-foreground group-hover:text-accent transition-colors">
                            {item.headline}
                          </p>
                        )}
                      </Link>
                    ))}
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
