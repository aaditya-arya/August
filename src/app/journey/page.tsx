"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import HistoryPage from "@/app/history/page";
import SundayReviewPage from "@/app/digest/page";

function JourneyContent() {
  const params = useSearchParams();
  const initial = params.get("tab") === "review" ? "review" : "timeline";
  const [tab, setTab] = useState<"timeline" | "review">(initial);

  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-7 md:px-10 md:pt-8">
        <div className="inline-flex rounded-2xl bg-[var(--surface-subtle)] p-1" role="tablist" aria-label="Journey views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "timeline"}
            onClick={() => setTab("timeline")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "timeline"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Activity Timeline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "review"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Sunday Review
          </button>
        </div>
      </div>

      {tab === "timeline" ? <HistoryPage /> : <SundayReviewPage />}
    </div>
  );
}

export default function JourneyPage() {
  return (
    <Suspense fallback={null}>
      <JourneyContent />
    </Suspense>
  );
}
