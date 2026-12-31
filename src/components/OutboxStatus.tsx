"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Cloud, CloudOff, Loader2, RefreshCw, X } from "lucide-react";
import {
  bindOutboxAccount,
  drainOutbox,
  formatOutboxStatusCopy,
  getPendingOrOrganizingEntries,
  subscribeOutbox,
  type CaptureOutboxEntry,
} from "@/lib/capture-outbox";
import { runUniverseAction } from "@/lib/use-activity-hub";

export function OutboxStatus({
  accountId,
  compact = false,
}: {
  accountId: string;
  compact?: boolean;
}) {
  const [entries, setEntries] = useState<CaptureOutboxEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    bindOutboxAccount(accountId);
    const load = () => {
      void getPendingOrOrganizingEntries(accountId).then((list) => {
        if (active) setEntries(list);
      });
    };
    load();
    const unsub = subscribeOutbox(load);
    return () => {
      active = false;
      unsub();
    };
  }, [accountId]);

  if (entries.length === 0) return null;

  const unsyncedCount = entries.filter(
    (e) =>
      e.status === "pending_upload" ||
      e.status === "waiting_connection" ||
      e.status === "auth_expired",
  ).length;
  const authExpired = entries.some((e) => e.status === "auth_expired");
  const waitingOffline = entries.some((e) => e.status === "waiting_connection");
  const organizeFailed = entries.some((e) => e.status === "organize_failed");

  async function handleRetry() {
    if (busy) return;
    setBusy(true);
    try {
      await drainOutbox(accountId, { forceRetry: true });
      if (organizeFailed) {
        await runUniverseAction("retry_pending", "", "retry").catch(() => {});
      }
      const next = await getPendingOrOrganizingEntries(accountId);
      setEntries(next);
    } finally {
      setBusy(false);
    }
  }

  const label = authExpired
    ? `${unsyncedCount} saved on device · Sign in to sync`
    : waitingOffline
      ? `${unsyncedCount} saved on device · Waiting`
      : unsyncedCount > 0
        ? `${unsyncedCount} syncing`
        : organizeFailed
          ? "Retry organizing"
          : `${entries.length} organizing`;

  return (
    <div className="relative" data-testid="outbox-status">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Sync status: ${label}`}
        className={`inline-flex items-center gap-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
          compact ? "min-h-[34px] px-2.5 py-1" : "min-h-[38px] px-3 py-1.5"
        } ${
          authExpired || organizeFailed
            ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
            : waitingOffline
              ? "border-border bg-[var(--surface-subtle)] text-foreground"
              : "border-border/75 bg-surface text-muted hover:text-foreground"
        }`}
      >
        {authExpired || organizeFailed ? (
          <AlertCircle size={13} />
        ) : waitingOffline ? (
          <CloudOff size={13} />
        ) : unsyncedCount > 0 ? (
          <Loader2 size={13} className="animate-spin text-accent" />
        ) : (
          <Cloud size={13} className="text-accent" />
        )}
        <span>{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pending sync items"
          className="absolute right-0 mt-2 z-50 w-72 sm:w-80 rounded-2xl border border-border bg-surface p-3.5 shadow-xl space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">
              Device queue ({entries.length})
            </p>
            <button
              type="button"
              aria-label="Close sync queue"
              onClick={() => setOpen(false)}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-muted hover:text-foreground cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {entries.map((entry) => (
              <li
                key={entry.clientId}
                className="rounded-xl bg-[var(--surface-subtle)]/75 px-3 py-2 text-xs space-y-0.5"
              >
                <p className="text-foreground font-medium truncate">
                  {entry.content.slice(0, 72)}
                  {entry.content.length > 72 ? "…" : ""}
                </p>
                <p className="text-[11px] text-muted">{formatOutboxStatusCopy(entry)}</p>
                {entry.error && entry.status !== "pending_upload" && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">{entry.error}</p>
                )}
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            <span className="text-[11px] text-muted">Scoped to this account</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRetry()}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white dark:text-background disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={12} className={busy ? "animate-spin" : ""} />
              {busy ? "Syncing…" : "Retry now"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
