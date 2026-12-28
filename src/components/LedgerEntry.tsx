"use client";

import { useState } from "react";
import { Calendar, CheckCircle2, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { generateGoogleCalendarUrl, shouldOfferCalendarAdd } from "@/lib/calendar";
import { type LedgerItem } from "@/lib/ledger";
import { resolveLifeTexture } from "@/lib/ledger-presentation";
import { getRelativeTimeLabel } from "@/lib/time";

type ReorganizePreview = {
  status: string;
  message?: string;
  proposed: Array<{
    id: string;
    name: string;
    kind: string;
    summary: string;
    role: string;
    semanticKind: string | null;
    matchedExistingSubject: boolean;
  }>;
};

/** Open-category entry rendering for the ledger. Review insights use source links instead. */
export function LedgerEntry({ item }: { item: LedgerItem }) {
  const style = resolveLifeTexture(item);
  const Icon = style.icon;
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reorgBusy, setReorgBusy] = useState(false);
  const [preview, setPreview] = useState<ReorganizePreview | null>(null);
  const [reorgNotice, setReorgNotice] = useState("");

  async function deleteNote() {
    if (!item.note_id || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(item.note_id)}`, { method: "DELETE" });
      if (res.ok) {
        window.dispatchEvent(new Event("august-ledger-changed"));
        window.dispatchEvent(new Event("universe-updated"));
      }
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  }

  async function requestReorganize(mode: "preview" | "apply") {
    if (!item.note_id || reorgBusy) return;
    setReorgBusy(true);
    setReorgNotice("");
    try {
      const res = await fetch("/api/universe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reinterpret_note", target: item.note_id, value: mode }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setReorgNotice(data?.error || "Could not reorganize this entry right now.");
        return;
      }
      if (mode === "preview") {
        setPreview(data as ReorganizePreview);
      } else {
        setPreview(null);
        setReorgNotice(data.message || "Memories updated from original note.");
        window.dispatchEvent(new Event("universe-updated"));
        window.dispatchEvent(new Event("august-ledger-changed"));
      }
    } catch {
      setReorgNotice("Could not reach the memory service right now.");
    } finally {
      setReorgBusy(false);
    }
  }

  return (
    <article className={`august-card group rounded-2xl p-5 sm:p-6 ${style.borderClass}`} style={{ borderLeftWidth: 3, borderLeftColor: style.color }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide ${style.textAccent}`}>
          <Icon size={13} /> {style.label}
        </span>
        <div className="flex items-center gap-2.5">
          <time dateTime={item.event_timestamp || item.created_at} className="text-xs text-muted">{getRelativeTimeLabel(item.event_timestamp || item.created_at)}</time>
          {item.note_id && !confirming && (
            <button
              type="button"
              disabled={reorgBusy}
              onClick={() => void requestReorganize("preview")}
              title="Safely re-understand this note without changing your original text"
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:text-accent transition-opacity cursor-pointer"
            >
              {reorgBusy ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              <span>Reorganize</span>
            </button>
          )}
          {item.note_id && (
            confirming ? (
              <span className="inline-flex items-center gap-2 text-xs">
                <button type="button" disabled={deleting} onClick={() => void deleteNote()} className="font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">
                  {deleting ? "Removing…" : "Confirm delete"}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="text-muted hover:text-foreground cursor-pointer">
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                aria-label="Delete journal entry"
                onClick={() => setConfirming(true)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-lg p-1 text-muted hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            )
          )}
        </div>
      </div>
      <p className={`entry-copy text-foreground ${style.key === "shaairi_quote" || style.key === "quiet_moment" ? "italic" : ""}`}>{item.content}</p>
      {item.tags && item.tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{item.tags.map((tag) => <span key={tag} className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs text-muted">#{tag}</span>)}</div>}
      {item.calendar_status === "synced" && <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted"><CheckCircle2 size={13} />Synced to Google Calendar</p>}
      {item.calendar_action && shouldOfferCalendarAdd(item) && <a href={generateGoogleCalendarUrl(item.calendar_action, item.content)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent/10 px-3 py-2 text-xs font-semibold text-accent"><Calendar size={13} />Add to Google Calendar</a>}

      {preview && (
        <div className="mt-4 rounded-xl border border-border bg-[var(--surface-subtle)]/70 p-4 space-y-3 text-xs">
          <p className="font-semibold text-foreground">
            Reorganization preview — your original note and manual edits stay untouched
          </p>
          {preview.proposed?.length ? (
            <ul className="space-y-1.5 text-foreground/90">
              {preview.proposed.map((p) => (
                <li key={p.id}>
                  <span className="font-semibold">{p.name}</span>
                  {" · "}
                  <span className="text-muted">{p.semanticKind || p.role}</span>
                  {p.matchedExistingSubject ? " (updates existing)" : ""}
                  {" — "}
                  <span>{p.summary}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">{preview.message || "No proposed memory updates."}</p>
          )}
          <div className="flex items-center gap-2 pt-1">
            {preview.proposed?.length > 0 && (
              <button
                type="button"
                disabled={reorgBusy}
                onClick={() => void requestReorganize("apply")}
                className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white dark:text-background cursor-pointer disabled:opacity-50"
              >
                {reorgBusy ? "Applying…" : "Apply update"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="rounded-lg px-2.5 py-1.5 text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {reorgNotice && (
        <p role="status" className="mt-3 text-xs font-medium text-[var(--sage-ink)]">
          {reorgNotice}
        </p>
      )}
    </article>
  );
}
