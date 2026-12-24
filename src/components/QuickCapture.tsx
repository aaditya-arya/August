"use client";

import { useState } from "react";
import { Loader2, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { notifyUniverseUpdated } from "@/lib/use-activity-hub";

type QuickCaptureProps = {
  placeholder?: string;
  prefix?: string;
  compact?: boolean;
  onSaved?: () => void;
};

export function QuickCapture({
  placeholder = "Capture anything… e.g. \"Checked portfolio, nothing interesting\" or \"Applied to 3 companies\"",
  prefix,
  compact = false,
  onSaved,
}: QuickCaptureProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; message: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = text.trim();
    if (!raw || saving) return;
    setSaving(true);
    setStatus(null);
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
      setText("");
      setStatus({ kind: "ok", message: "Saved to your memory." });
      notifyUniverseUpdated();
      onSaved?.();
      setTimeout(() => setStatus(null), 3500);
    } catch (err) {
      setStatus({
        kind: "err",
        message: err instanceof Error ? err.message : "Could not save right now.",
      });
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
          <span>Save</span>
        </button>
      </div>
      {status && (
        <p
          role={status.kind === "err" ? "alert" : "status"}
          className={`flex items-center gap-1.5 text-xs px-1 ${status.kind === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}
        >
          {status.kind === "ok" ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
          {status.message}
        </p>
      )}
    </form>
  );
}
