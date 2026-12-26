"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Undo2,
} from "lucide-react";
import { notifyUniverseUpdated } from "@/lib/use-activity-hub";

type QuickCaptureProps = {
  placeholder?: string;
  prefix?: string;
  compact?: boolean;
  value?: string;
  onValueChange?: (next: string) => void;
  onSaved?: () => void;
};

type SaveSummary = {
  noteId?: string;
  extractedCount: number;
  categories: string[];
  taskTitles: string[];
  eventTitles: string[];
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const noopSubscribe = () => () => {};
function getSpeechSupported() {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function QuickCapture({
  placeholder = "Drop a thought, project update, or decision…",
  prefix,
  compact = false,
  value,
  onValueChange,
  onSaved,
}: QuickCaptureProps) {
  const [internalText, setInternalText] = useState("");
  const text = value !== undefined ? value : internalText;
  const setText = (next: string) => {
    if (onValueChange) onValueChange(next);
    else setInternalText(next);
  };
  const [saving, setSaving] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SaveSummary | null>(null);
  const [listening, setListening] = useState(false);
  const speechSupported = useSyncExternalStore(noopSubscribe, getSpeechSupported, () => false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  function toggleVoice() {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || "en-US";
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) parts.push(item.trim());
        }
        const spoken = parts.join(" ").trim();
        if (spoken) {
          setText(text.trim() ? `${text.trim()} ${spoken}` : spoken);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = text.trim();
    if (!raw || saving) return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setListening(false);
    }
    setSaving(true);
    setError(null);
    setSummary(null);
    const content =
      prefix && !raw.toLowerCase().includes(prefix.toLowerCase())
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
        throw new Error(body?.error || "Could not save right now. Your words are still safe here.");
      }
      const json = await res.json();
      const items = Array.isArray(json.items) ? json.items : [];
      const tasks = Array.isArray(json.tasks) ? json.tasks : [];
      const events = Array.isArray(json.events) ? json.events : [];
      setText("");
      setSummary({
        noteId: typeof json.note?.id === "string" ? json.note.id : undefined,
        extractedCount: Number(json.extractedCount || items.length),
        categories: [...new Set<string>(items.map((i: { category?: string }) => i.category || "Moment"))],
        taskTitles: tasks.map((t: { title: string }) => t.title).slice(0, 3),
        eventTitles: events.map((ev: { title: string }) => ev.title).slice(0, 2),
      });
      notifyUniverseUpdated();
      onSaved?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save right now. Your words are still here.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUndo() {
    if (!summary?.noteId || undoing) return;
    setUndoing(true);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(summary.noteId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSummary(null);
        notifyUniverseUpdated();
        onSaved?.();
      }
    } finally {
      setUndoing(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-3">
      <div
        className={`august-card flex items-center gap-2.5 rounded-2xl px-4 ${
          compact ? "py-2.5" : "py-3.5"
        } focus-within:border-accent`}
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={listening ? "Listening…" : placeholder}
          disabled={saving}
          aria-label="Quick capture"
          className="flex-1 min-w-0 bg-transparent text-base text-foreground placeholder:text-muted/75 outline-none"
        />
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            disabled={saving}
            aria-label={listening ? "Stop voice input" : "Start voice note"}
            title={listening ? "Stop voice input" : "Speak a quick note"}
            className={`rounded-xl p-2 transition-colors cursor-pointer shrink-0 ${
              listening
                ? "bg-rose-500/15 text-rose-500"
                : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
            }`}
          >
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button
          type="submit"
          disabled={saving || !text.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          <span>{saving ? "Saving…" : "Save"}</span>
        </button>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm px-1 text-rose-600 dark:text-rose-400">
          <AlertCircle size={15} /> {error}
        </p>
      )}

      {summary && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-[var(--sage-ink)]">
            <CheckCircle2 size={17} className="shrink-0" />
            <span>
              <strong>Held safely.</strong>{" "}
              {summary.taskTitles.length > 0
                ? `Saved and added ${summary.taskTitles.length} ${summary.taskTitles.length === 1 ? "task" : "tasks"} (${summary.taskTitles[0]}).`
                : summary.eventTitles.length > 0
                  ? `Saved and noted ${summary.eventTitles[0]}.`
                  : "You don’t have to hold this in your head anymore."}
            </span>
          </div>
          <div className="flex items-center gap-3.5 text-xs font-medium">
            {summary.noteId && (
              <button
                type="button"
                disabled={undoing}
                onClick={() => void handleUndo()}
                className="inline-flex items-center gap-1 text-[var(--sage-ink)]/80 hover:text-[var(--sage-ink)] cursor-pointer"
              >
                <Undo2 size={13} /> {undoing ? "Undoing…" : "Undo"}
              </button>
            )}
            <Link href="/history" className="text-[var(--sage-ink)] underline underline-offset-2">
              View timeline
            </Link>
            <button
              type="button"
              onClick={() => setSummary(null)}
              className="text-[var(--sage-ink)]/70 hover:text-[var(--sage-ink)] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
