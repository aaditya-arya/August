"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import JournalPage from "@/app/journal/page";
import UniversePage from "@/app/universe/page";
import DiscoverPage from "@/app/discover/page";
import ClustersPage from "@/app/clusters/page";
import SearchPage from "@/app/search/page";

type MemoryTab = "journal" | "collections" | "discover" | "clusters" | "search";

const MEMORY_TABS: Array<{ key: MemoryTab; label: string }> = [
  { key: "journal", label: "Journal" },
  { key: "collections", label: "Collections" },
  { key: "discover", label: "Discover" },
  { key: "clusters", label: "Clusters" },
  { key: "search", label: "Search" },
];

function MemoriesContent() {
  const params = useSearchParams();
  const raw = params.get("tab") as MemoryTab | null;
  const initial: MemoryTab =
    raw && MEMORY_TABS.some((t) => t.key === raw) ? raw : "journal";
  const [tab, setTab] = useState<MemoryTab>(initial);

  return (
    <div className="w-full">
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-7 md:px-10 md:pt-8">
        <div
          className="inline-flex flex-wrap gap-1 rounded-2xl bg-[var(--surface-subtle)] p-1"
          role="tablist"
          aria-label="Memories views"
        >
          {MEMORY_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                tab === item.key
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "journal" ? (
        <JournalPage />
      ) : tab === "collections" ? (
        <UniversePage />
      ) : tab === "discover" ? (
        <DiscoverPage />
      ) : tab === "clusters" ? (
        <ClustersPage />
      ) : (
        <SearchPage />
      )}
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
