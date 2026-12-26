"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import JournalPage from "@/app/journal/page";
import DiscoverPage from "@/app/discover/page";

function MemoriesContent() {
  const params = useSearchParams();
  const initial = params.get("tab") === "discover" ? "discover" : "journal";
  const [tab, setTab] = useState<"journal" | "discover">(initial);

  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-7 md:px-10 md:pt-8">
        <div className="inline-flex rounded-2xl bg-[var(--surface-subtle)] p-1" role="tablist" aria-label="Memories views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "journal"}
            onClick={() => setTab("journal")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "journal"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Journal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "discover"}
            onClick={() => setTab("discover")}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "discover"
                ? "bg-surface text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            Discover
          </button>
        </div>
      </div>

      {tab === "journal" ? <JournalPage /> : <DiscoverPage />}
    </div>
  );
}

export default function MemoriesPage() {
  return (
    <Suspense fallback={null}>
      <MemoriesContent />
    </Suspense>
  );
}
