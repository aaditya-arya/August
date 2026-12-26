"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ActivitiesPage from "@/app/activities/page";
import UniversePage from "@/app/universe/page";

function WorldContent() {
  const params = useSearchParams();
  const initial = params.get("tab") === "universe" ? "universe" : "activities";
  const [tab, setTab] = useState<"activities" | "universe">(initial);

  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-7 md:px-10 md:pt-8">
        <div className="inline-flex rounded-2xl bg-[var(--surface-subtle)] p-1" role="tablist" aria-label="My World views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "activities"}
            onClick={() => setTab("activities")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "activities"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Ongoing Activities
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "universe"}
            onClick={() => setTab("universe")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "universe"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Universe &amp; Collections
          </button>
        </div>
      </div>

      {tab === "activities" ? <ActivitiesPage /> : <UniversePage />}
    </div>
  );
}

export default function WorldPage() {
  return (
    <Suspense fallback={null}>
      <WorldContent />
    </Suspense>
  );
}
