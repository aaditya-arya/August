"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { notifyUniverseUpdated } from "@/lib/use-activity-hub";

type QuickCaptureProps = {
  placeholder?: string;
  prefix?: string;
  compact?: boolean;
  onSaved?: () => void;
};

type SaveSummary = {
  extractedCount: number;
  categories: string[];
  taskTitles: string[];
  eventTitles: string[];
};

export function QuickCapture({
  placeholder = "Capture anything… e.g. \"Finally Flipkart works in GestureOS, Amazon search still fails. Applied to 3 companies.\"",
  prefix,
  compact = false,
  onSaved,
}: QuickCaptureProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SaveSummary | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = text.trim();
    if (!raw || saving) return;
    setSaving(true);
    setError(null);
    setSummary(null);
    const content = prefix && !raw.toLowerCase().includes(prefix.toLowerCase())
      ? `${prefix}: ${raw}`
      : raw;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const key = `quick-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          content,
          currentTime: new Date().toISOString(),
          timezone: tz,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not save right now. Your text is still here.");
      }
      const json = await res.json();
      const items = Array.isArray(json.items) ? json.items : [];
      const tasks = Array.isArray(json.tasks) ? json.tasks : [];
      const events = Array.isArray(json.events) ? json.events : [];
      setText("");
      setSummary({
        extractedCount: Number(json.extractedCount || items.length),
        categories: [...new Set<string>(items.map((i: { category?: string }) => i.category || "Moment"))],
        taskTitles: tasks.map((t: { title: string }) => t.title).slice(0, 3),
        eventTitles: events.map((ev: { title: string }) => ev.title).slice(0, 2),
      });
      notifyUniverseUpdated();
      onSaved?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save right now. Your text is preserved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-2">
      <div className={`flex items-center gap-2 rounded-2xl border border-border bg-surface px-3 ${compact ? "py-2" : "py-2.5"} focus-within:border-accent transition-colors`}>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          disabled={saving}
          aria-label="Quick capture"
          className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted/80 outline-none"
        />
        <button
          type="submit"
          disabled={saving || !text.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-medium text-white transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          <span>{saving ? "Organizing…" : "Save"}</span>
        </button>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs px-1 text-rose-600 dark:text-rose-400">
          <AlertCircle size={13} /> {error}
        </p>
      )}
      {summary && (
        <div
          role="status"
          className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 size={13} />
            Saved {summary.extractedCount} {summary.extractedCount === 1 ? "memory" : "memories"}
            {summary.categories.length ? ` (${summary.categories.join(", ")})` : ""}
            {summary.taskTitles.length ? ` · ${summary.taskTitles.length} task(s)` : ""}
            {summary.eventTitles.length ? ` · ${summary.eventTitles.length} event(s)` : ""}
          </span>
          <div className="flex items-center gap-3">
            <Link href="/activities" className="text-accent hover:underline">
              Activities
            </Link>
            <Link href="/history" className="text-accent hover:underline">
              History
            </Link>
            <button
              type="button"
              onClick={() => setSummary(null)}
              className="text-muted hover:text-foreground cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
