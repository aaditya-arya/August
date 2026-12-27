"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Paperclip } from "lucide-react";
import { useAccount } from "./AuthBoundary";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pencil,
  RefreshCw,
  Send,
  Shield,
  Undo2,
} from "lucide-react";
import type { OrganizationStatus, OrganizedCaptureUpdate } from "@august/shared";
import { notifyUniverseUpdated, runUniverseAction } from "@/lib/use-activity-hub";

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
  originalText: string;
  organizationStatus: OrganizationStatus;
  organizedUpdates: OrganizedCaptureUpdate[];
  extractedCount: number;
  categories: string[];
  taskTitles: string[];
  eventTitles: string[];
  aiError?: string;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onstart: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function voiceErrorMessage(code = "") {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access is blocked. Allow it in this site's browser permissions, then try again.";
    case "audio-capture":
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone was detected. Connect or enable a microphone, then try again.";
    case "no-speech":
      return "No speech was detected. Check your microphone and try again.";
    case "network":
      return "Speech recognition could not reach the browser's speech service. Check your internet connection.";
    case "language-not-supported":
      return "Speech recognition does not support your browser's current language.";
    case "unsupported":
      return "This browser does not support speech recognition. Try a recent Chrome or Edge window over HTTPS.";
    default:
      return "Voice input could not start. Check microphone permission and try again.";
  }
}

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
  const [retryingAi, setRetryingAi] = useState(false);
  const [contextName,setContextName]=useState("")
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SaveSummary | null>(null);
  const [listening, setListening] = useState(false);

  // Part 12 — Optional per-note privacy controls (collapsed by default)
  const preferenceKey="august-capture-privacy:"+useAccount().id;
  const [loadedKey,markReady]=useState("")
  const preferencesReady=loadedKey===preferenceKey
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [skipAi, setSkipAi] = useState(false);
  const [hideFromHome, setHideFromHome] = useState(false);
  const [excludeFromDiscovery, setExcludeFromDiscovery] = useState(false);

  useEffect(()=>{
    queueMicrotask(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(preferenceKey)||"{}")
      setSkipAi(saved.skipAi===true)
      setHideFromHome(saved.hideFromHome===true)
      setExcludeFromDiscovery(saved.excludeFromDiscovery===true)
    }catch{setSkipAi(false);setHideFromHome(false);setExcludeFromDiscovery(false)}
    markReady(preferenceKey)
    })
  },[preferenceKey])
  useEffect(()=>{
    if(preferencesReady)try{localStorage.setItem(preferenceKey,JSON.stringify({skipAi,hideFromHome,excludeFromDiscovery}))}catch{}
  },[skipAi,hideFromHome,excludeFromDiscovery,preferencesReady,preferenceKey])

  const speechSupported = useSyncExternalStore(noopSubscribe, getSpeechSupported, () => false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
    if (!Ctor) {
      setError(voiceErrorMessage("unsupported"));
      return;
    }
    setError(null);
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || "en-US";
      rec.onstart = () => setListening(true);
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
      rec.onerror = (event) => {
        setListening(false);
        if (event.error !== "aborted") setError(voiceErrorMessage(event.error));
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch (err) {
      setListening(false);
      setError(voiceErrorMessage(err instanceof Error ? err.name : ""));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = text.trim();
    if (!preferencesReady || !raw || saving) return;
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
      (prefix||contextName) && !raw.toLowerCase().includes((prefix||contextName).toLowerCase())
        ? `${prefix||contextName}: ${raw}`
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
          skipAi,
          hideFromHome,
          excludeFromDiscovery,
          preserveOnAiFailure: true,
          quickCapture: !skipAi,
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
      const organizedUpdates: OrganizedCaptureUpdate[] = Array.isArray(json.organizedUpdates)
        ? json.organizedUpdates
        : [];
      const organizationStatus: OrganizationStatus =
        json.organizationStatus === "saved_no_ai" || json.organizationStatus === "saved_pending_ai"
          ? json.organizationStatus
          : "organized";

      setText("");setContextName("");
      setSummary({
        noteId: typeof json.noteId === "string" ? json.noteId : typeof json.note?.id === "string" ? json.note.id : undefined,
        originalText: raw,
        organizationStatus,
        organizedUpdates,
        extractedCount: Number(json.extractedCount || items.length),
        categories: [...new Set<string>(items.map((i: { category?: string }) => i.category || "Moment"))],
        taskTitles: tasks.map((t: { title: string }) => t.title).slice(0, 3),
        eventTitles: events.map((ev: { title: string }) => ev.title).slice(0, 2),
        aiError: typeof json.aiError === "string" ? json.aiError : undefined,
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

  async function handleRetryOrganize() {
    if (retryingAi) return;
    setRetryingAi(true);
    try {
      const res = await runUniverseAction("retry_pending", "", "retry");
      if (res?.organized) {
        setSummary((prev) =>
          prev ? { ...prev, organizationStatus: "organized", aiError: undefined } : prev,
        );
        notifyUniverseUpdated();
        onSaved?.();
      }
    } finally {
      setRetryingAi(false);
    }
  }

  const activePrivacyCount =
    Number(skipAi) + Number(hideFromHome) + Number(excludeFromDiscovery);
  const primaryActivity = summary?.organizedUpdates.find((u) => u.activityId);

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-2.5">
      <div
        className={`august-card flex items-center gap-2 rounded-2xl px-4 ${
          compact ? "py-2.5" : "py-3.5"
        } focus-within:border-accent`}
      >
        <textarea
          rows={1}
          ref={inputRef}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}
          value={text}
          onChange={(e) => {setText(e.target.value);e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,150)+"px"}}
          placeholder={listening ? "Listening…" : placeholder}
          disabled={saving || !preferencesReady}
          aria-label="Quick capture"
          className="flex-1 min-w-0 bg-transparent text-base text-foreground placeholder:text-muted/75 outline-none"
        />
        <button
          type="button"
          onClick={() => setPrivacyOpen((v) => !v)}
          disabled={saving}
          aria-expanded={privacyOpen}
          aria-label="Activity and privacy options"
          title="Privacy options (save without AI, hide from Home, exclude from Discover)"
          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
            activePrivacyCount > 0 || privacyOpen
              ? "bg-[var(--accent-soft)] text-accent"
              : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
          }`}
        >
          {skipAi ? <Lock size={14} /> : <Shield size={14} />}
          {activePrivacyCount > 0 && <span>{activePrivacyCount}</span>}
        </button>
        <label className="p-2 text-muted hover:text-accent cursor-pointer" title="Attach a text or Markdown file">
          <Paperclip size={16}/><input type="file" disabled={saving} aria-label="Attach text file" className="sr-only" accept=".txt,.md,text/plain,text/markdown" onChange={async e=>{
            const file=e.target.files?.[0]
            e.target.value=""
            if(!file)return
            if(file.size>16000||!/[.](txt|md)$/i.test(file.name)){setError("Choose a .txt or .md file under 16 KB.");return}
            try{const content=await file.text();setText([inputRef.current?.value,content].filter(Boolean).join("\n"))            }catch{setError("Could not read this file.")}
          }}/>
        </label>
        <button
          type="button"
          onClick={toggleVoice}
          disabled={saving}
          aria-label={listening ? "Stop voice input" : "Start voice note"}
          aria-pressed={listening}
          title={
        !speechSupported
          ? "Speech recognition is not supported in this browser"
          : listening
            ? "Stop voice input"
            : "Speak a quick note"
          }
          className={`rounded-xl p-2 transition-colors cursor-pointer shrink-0 ${
        listening
          ? "bg-rose-500/15 text-rose-500"
          : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
          }`}
        >
          {listening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="submit"
          disabled={!preferencesReady || saving || !text.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white dark:text-background transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          <span>{saving ? (skipAi ? "Saving…" : "Organizing…") : "Save"}</span>
        </button>
      </div>
      {/* Collapsible per-note privacy controls (Part 12) */}
      {privacyOpen && (
        <div className="rounded-2xl border border-border/70 bg-surface px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-foreground">
          {!prefix&&<label className="flex items-center flex-wrap gap-2 w-full">Activity (optional)<input className="bg-background border border-border rounded-lg px-3 py-2" value={contextName} placeholder="Add activity name to your note" onChange={e=>setContextName(e.target.value)}/></label>}
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={skipAi}
              onChange={(e) => setSkipAi(e.target.checked)}
            />
            <span className="inline-flex items-center gap-1">
              <Lock size={12} className="text-accent" /> Save without AI processing
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={hideFromHome}
              onChange={(e) => setHideFromHome(e.target.checked)}
            />
            <span className="inline-flex items-center gap-1">
              <EyeOff size={12} className="text-muted" /> Keep off Home
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeFromDiscovery}
              onChange={(e) => setExcludeFromDiscovery(e.target.checked)}
            />
            <span>Exclude from Discover suggestions</span>
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm px-1 text-rose-600 dark:text-rose-400">
          <AlertCircle size={15} /> {error}
        </p>
      )}

      {/* Part 13: Instant grounded confirmation clearly distinguishing Saved vs Organized */}
      {summary && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3.5 text-sm space-y-2.5 ${
            summary.organizationStatus === "saved_pending_ai"
              ? "bg-amber-500/12 text-amber-800 dark:text-amber-200 border border-amber-500/25"
              : summary.organizationStatus === "saved_no_ai"
                ? "bg-[var(--surface-subtle)] text-foreground border border-border/70"
                : "bg-[var(--sage-soft)] text-[var(--sage-ink)]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              {summary.organizationStatus === "saved_pending_ai" ? (
                <>
                  <Clock size={16} className="shrink-0" />
                  <span>Saved safely — pending AI organization</span>
                </>
              ) : summary.organizationStatus === "saved_no_ai" ? (
                <>
                  <Lock size={15} className="shrink-0 text-accent" />
                  <span>Saved privately (not sent to AI)</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>Saved &amp; organized</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
              {summary.organizationStatus === "saved_pending_ai" && (
                <button
                  type="button"
                  disabled={retryingAi}
                  onClick={() => void handleRetryOrganize()}
                  className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                >
                  <RefreshCw size={12} className={retryingAi ? "animate-spin" : ""} />
                  {retryingAi ? "Organizing…" : "Organize now"}
                </button>
              )}
              {summary.noteId && (
                <button
                  type="button"
                  disabled={undoing}
                  onClick={() => void handleUndo()}
                  className="inline-flex items-center gap-1 opacity-85 hover:opacity-100 cursor-pointer"
                >
                  <Undo2 size={12} /> {undoing ? "Undoing…" : "Undo"}
                </button>
              )}
              <Link
                href={
                  summary.organizedUpdates.some((u) => u.ambiguous)
                    ? "/universe"
                    : primaryActivity?.activityId
                      ? `/activities/${encodeURIComponent(primaryActivity.activityId)}`
                      : "/universe"
                }
                className="inline-flex items-center gap-1 opacity-85 hover:opacity-100"
              >
                <Pencil size={12} /> Correct
              </Link>
              <Link
                href={
                  primaryActivity?.activityId
                    ? `/activities/${encodeURIComponent(primaryActivity.activityId)}`
                    : "/journey"
                }
                className="underline underline-offset-2"
              >
                View
              </Link>
              <button
                type="button"
                onClick={() => setSummary(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>

          {/* Compact per-activity organized breakdown */}
          {summary.organizedUpdates.length > 0 ? (
            <ul className="space-y-1 text-xs md:text-sm pt-1 border-t border-current/15">
              {summary.organizedUpdates.map((u, idx) => (
                <li key={`${u.activityId || "ambig"}-${idx}`} className="flex items-baseline gap-2">
                  {u.activityId ? (
                    <Link
                      href={`/activities/${encodeURIComponent(u.activityId)}`}
                      className="font-semibold hover:underline shrink-0"
                    >
                      {u.activityName}
                    </Link>
                  ) : (
                    <span className="font-semibold shrink-0">{u.activityName}</span>
                  )}
                  <span className="opacity-90">{u.summary}</span>
                </li>
              ))}
            </ul>
          ) : summary.organizationStatus === "saved_pending_ai" ? (
            <p className="text-xs opacity-90">
              Your original words are safely stored in your journal and queued so August can organize them once AI is available.
            </p>
          ) : summary.organizationStatus === "saved_no_ai" ? (
            <p className="text-xs text-muted">
              Stored directly in your account without external AI processing.
            </p>
          ) : (
            <p className="text-xs opacity-90">
              {summary.taskTitles.length > 0
                ? `Added ${summary.taskTitles.length} ${summary.taskTitles.length === 1 ? "task" : "tasks"} (${summary.taskTitles[0]}).`
                : summary.eventTitles.length > 0
                  ? `Noted ${summary.eventTitles[0]}.`
                  : "Held safely in your memory."}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
