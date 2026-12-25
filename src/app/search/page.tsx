"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import type { RelevantMemoryMatch } from "@august/shared";
import type { LedgerItem } from "@/lib/ledger";

function SearchInner() {
  const params = useSearchParams();
  const initialQ = params.get("q") || "";
  const [query, setQuery] = useState(initialQ);
  const [memories, setMemories] = useState<RelevantMemoryMatch[]>([]);
  const [journalHits, setJournalHits] = useState<LedgerItem[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setMemories([]);
      setJournalHits([]);
      return;
    }
    setLoading(true);
    try {
      const [memRes, itemRes] = await Promise.all([
        fetch(`/api/universe?view=memories&q=${encodeURIComponent(trimmed)}&limit=15`, { cache: "no-store" }),
        fetch("/api/items?days=all", { cache: "no-store" }),
      ]);
      if (memRes.ok) {
        const mj = await memRes.json();
        setMemories(mj.matches || []);
      }
      if (itemRes.ok) {
        const ij = await itemRes.json();
        const lower = trimmed.toLowerCase();
        setJournalHits(
          ((ij.items || []) as LedgerItem[])
            .filter((i) => `${i.category} ${i.content} ${(i.tags || []).join(" ")}`.toLowerCase().includes(lower))
            .slice(0, 15),
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void runSearch(query), 200);
    return () => clearTimeout(t);
  }, [query, runSearch]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 md:px-10 md:py-10 space-y-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">Across all memories</p>
        <h1 className="text-4xl md:text-5xl font-serif font-medium text-foreground flex items-center gap-3 tracking-tight">
          <Search size={26} className="text-accent" /> Global Search
        </h1>
      </header>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search activities, entities, decisions, tasks, or journal passages…"
        autoFocus
        className="w-full rounded-2xl border border-border bg-surface px-5 py-3.5 text-base text-foreground outline-none focus:border-accent"
      />

      {loading ? (
        <p className="flex items-center gap-2 text-base text-muted">
          <Loader2 size={16} className="animate-spin" /> Searching…
        </p>
      ) : query.trim() ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
          <section className="space-y-3.5">
            <h2 className="text-xl font-serif font-medium text-foreground">Activities &amp; Universe ({memories.length})</h2>
            {memories.length ? (
              <div className="space-y-3">
                {memories.map((m) => (
                  <Link
                    key={m.activityId}
                    href={`/activities/${encodeURIComponent(m.activityId)}`}
                    className="block rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-medium text-foreground truncate">{m.name}</span>
                      <span className="text-xs capitalize text-muted">{m.nature.replace(/_/g, " ")}</span>
                    </div>
                    <p className="text-sm md:text-[15px] text-muted line-clamp-2">{m.excerpt}</p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No matching activities or entities.</p>
            )}
          </section>

          <section className="space-y-3.5">
            <h2 className="text-xl font-serif font-medium text-foreground">Journal passages &amp; tasks ({journalHits.length})</h2>
            {journalHits.length ? (
              <div className="space-y-3">
                {journalHits.map((j) => (
                  <Link
                    key={j.id}
                    href={j.category === "Task" || j.category === "Reminder" ? "/tasks" : "/journal"}
                    className="block rounded-2xl border border-border bg-surface p-5 hover:border-accent transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="text-accent font-medium text-sm">{j.category}</span>
                      <span>{new Date(j.event_timestamp).toLocaleDateString()}</span>
                    </div>
                    <p className="text-[15px] leading-relaxed text-foreground line-clamp-3">{j.content}</p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No matching journal entries.</p>
            )}
          </section>
        </div>
      ) : (
        <p className="text-base text-muted">Type a topic, project, person, company, or decision to search everything August remembers.</p>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading search…</div>}>
      <SearchInner />
    </Suspense>
  );
}
