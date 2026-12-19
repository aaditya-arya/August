"use client";
import { useState } from "react";
import type { LedgerItem } from "@/lib/ledger";
import type { DayStory, ReviewInsight } from "@/lib/review";
import { ChevronLeft, ChevronRight } from "lucide-react";
export function WeekStories({
  entries,
  insights,
  stories = [],
  end,
}: {
  entries: LedgerItem[];
  insights: ReviewInsight[];
  stories?: DayStory[];
  end?: string;
}) {
  const [tone, set] = useState("Gentle");
  const days = new Map<string, LedgerItem[]>();
  const time = (e: LedgerItem) =>
    new Date(e.memory?.recorded_at || e.created_at);
  const [mounted] = useState(() => Date.now());
  const now = end ? Date.parse(end) : mounted;
  for (const item of [...entries].sort((a, b) => +time(a) - +time(b))) {
    const d = time(item);
    if (!Number.isFinite(+d) || +d > now || +d < now - 7 * 86400000) continue;
    const day = d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
    days.set(day, [...(days.get(day) || []), item]);
  }
  if (!days.size) return null;
  return (
    <section aria-label="Week in stories" className="mb-9">
      <div className="flex flex-wrap gap-2 items-center justify-between mb-3">
        <h2 className="font-serif text-2xl">Your week, in moments</h2>
        <div>
          {["Gentle", "Playful", "Factual"].map((t) => (
            <button
              key={t}
              aria-pressed={tone === t}
              onClick={() => set(t)}
              className={
                "rounded-full px-3 py-2 text-xs " +
                (tone === t ? "bg-accent/15 text-accent" : "text-muted")
              }
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-3">
        {[...days].map(([day, items], index) => {
          const daily = stories.find((s) => items.some((i) => i.id === s.id));
          const story = insights.find(
            (i) =>
              i.source_ids.length &&
              i.source_ids.every((id) => items.some((e) => e.id === id)),
          );
          return (
            <article
              key={day}
              className="snap-start shrink-0 w-full rounded-[2rem] border border-border bg-gradient-to-br from-accent/15 to-surface p-7 sm:p-10"
            >
              <div className="flex items-center justify-between text-xs text-accent">
                <span>{day}</span>
                <span>
                  {index + 1} / {days.size}
                </span>
              </div>
              <h3 className="font-serif text-3xl my-5">
                {tone === "Factual"
                  ? day.split(",")[0]
                  : story?.title || items[0].memory?.title || "In your words"}
              </h3>
              {daily && (
                <p className="mb-5">
                  {tone === "Playful"
                    ? daily.playful
                    : tone === "Factual"
                      ? daily.factual
                      : daily.gentle}
                </p>
              )}
              {!daily && tone === "Gentle" && story && (
                <p className="mb-5">{story.meaning}</p>
              )}
              <blockquote className="text-lg leading-relaxed whitespace-pre-wrap">
                {daily?.quote || items[0].content}
              </blockquote>
              <details className="mt-5">
                <summary className="text-sm text-accent cursor-pointer">
                  Read the day’s entries
                </summary>
                {items.map((e) => (
                  <p className="mt-3 whitespace-pre-wrap" key={e.id}>
                    {e.content}
                  </p>
                ))}
              </details>
              <div className="mt-6 flex justify-between items-center">
                <small className="text-muted">
                  {tone === "Gentle"
                    ? "A page from your week."
                    : items.length + " recorded"}
                </small>
                <div>
                  {[-1, 1].map((n) => (
                    <button
                      key={n}
                      className="rounded-full border border-border p-2 ml-2 disabled:opacity-30"
                      disabled={index + n < 0 || index + n >= days.size}
                      aria-label={n === 1 ? "Next day" : "Previous day"}
                      onClick={(e) => {
                        const card = e.currentTarget.closest("article")!;
                        card.parentElement!.scrollBy({
                          left: n * (card.offsetWidth + 16),
                          behavior: "smooth",
                        });
                      }}
                    >
                      {n === 1 ? (
                        <ChevronRight size={16} />
                      ) : (
                        <ChevronLeft size={16} />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
