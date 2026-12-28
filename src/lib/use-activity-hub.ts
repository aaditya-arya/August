"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ActivityDetailResponse,
  ActivitySummary,
  ReopenOverviewResponse,
  RelevantMemoryMatch,
  UniverseAction,
} from "@august/shared";

const LAST_VISIT_KEY = "august-last-visit-at";

export function readLastVisit(): string | null {
  try {
    return localStorage.getItem(LAST_VISIT_KEY);
  } catch {
    return null;
  }
}

export function markVisitedNow() {
  try {
    localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString());
  } catch {}
}

export function notifyUniverseUpdated() {
  window.dispatchEvent(new Event("universe-updated"));
  window.dispatchEvent(new Event("august-ledger-changed"));
}

export async function runUniverseAction(
  action: UniverseAction,
  target = "",
  value = "",
) {
  const res = await fetch("/api/universe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, target, value }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || "Could not save that change.");
  }
  notifyUniverseUpdated();
  return res.json();
}

export function useReopenOverview(days = 14) {
  const [data, setData] = useState<ReopenOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => setRevision((v) => v + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const since = readLastVisit();
    const qs = new URLSearchParams({ view: "overview", days: String(days) });
    if (since) qs.set("since", since);

    fetch(`/api/universe?${qs}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error || "Could not load your overview.");
        return body as ReopenOverviewResponse;
      })
      .then((json) => {
        if (!controller.signal.aborted) {
          setData(json);
          setError(null);
          markVisitedNow();
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err?.message || "Overview unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [days, revision]);

  useEffect(() => {
    const onUpdate = () => refresh();
    window.addEventListener("universe-updated", onUpdate);
    window.addEventListener("august-ledger-changed", onUpdate);
    return () => {
      window.removeEventListener("universe-updated", onUpdate);
      window.removeEventListener("august-ledger-changed", onUpdate);
    };
  }, [refresh]);

  return { data, loading, error, refresh };
}

export function useActivities(includeArchived = false) {
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [sample, setSample] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => setRevision((v) => v + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ view: "activities" });
    if (includeArchived) qs.set("includeArchived", "1");

    fetch(`/api/universe?${qs}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load activities.");
        return (await res.json()) as { activities: ActivitySummary[]; sample?: boolean };
      })
      .then((json) => {
        if (!controller.signal.aborted) {
          setActivities(json.activities || []);
          setSample(Boolean(json.sample));
          setError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err?.message || "Activities unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [includeArchived, revision]);

  useEffect(() => {
    const onUpdate = () => refresh();
    window.addEventListener("universe-updated", onUpdate);
    window.addEventListener("august-ledger-changed", onUpdate);
    return () => {
      window.removeEventListener("universe-updated", onUpdate);
      window.removeEventListener("august-ledger-changed", onUpdate);
    };
  }, [refresh]);

  return { activities, sample, loading, error, refresh };
}

export function useActivityDetail(id: string) {
  const [detail, setDetail] = useState<ActivityDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => setRevision((v) => v + 1), []);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    fetch(`/api/universe?view=activity&id=${encodeURIComponent(id)}&timezone=${encodeURIComponent(timezone)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 404 ? "Activity not found." : "Could not load activity.");
        return (await res.json()) as ActivityDetailResponse;
      })
      .then((json) => {
        if (!controller.signal.aborted) {
          setDetail(json);
          setError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err?.message || "Unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    const onUpdate = () => refresh();
    window.addEventListener("universe-updated", onUpdate);
    window.addEventListener("august-ledger-changed", onUpdate);
    return () => {
      window.removeEventListener("universe-updated", onUpdate);
      window.removeEventListener("august-ledger-changed", onUpdate);
    };
  }, [refresh]);

  return { detail, loading, error, refresh };
}

export function useRelevantMemorySearch() {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<RelevantMemoryMatch[]>([]);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (q: string) => {
    setQuery(q);
    if (!q.trim()) {
      setMatches([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/universe?view=memories&q=${encodeURIComponent(q.trim())}&limit=8`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const json = await res.json();
        setMatches(json.matches || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  return { query, setQuery, matches, loading, search };
}
