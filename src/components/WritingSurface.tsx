"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  Quote,
  RefreshCw,
  Shield,
  Undo2,
  X,
} from "lucide-react";
import type { OrganizationStatus, OrganizedCaptureUpdate } from "@august/shared";
import { useAccount } from "./AuthBoundary";
import { notifyUniverseUpdated, runUniverseAction } from "@/lib/use-activity-hub";
import type { WritingPromptInvitation } from "@/lib/home-ranking";
import { formatTimeInTimezone } from "@/lib/reminders";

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

export type CaptureReceipt = {
  noteId?: string;
  originalText: string;
  savedAt: string;
  organizationStatus: OrganizationStatus;
  organizedUpdates: OrganizedCaptureUpdate[];
  taskTitles: string[];
  eventTitles: string[];
  aiError?: string;
};

function voiceErrorMessage(code = "") {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access is blocked. Allow it in browser permissions, then try again.";
    case "audio-capture":
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone detected. Connect or enable one, then try again.";
    case "no-speech":
      return "No speech detected. Try speaking again.";
    case "network":
      return "Speech recognition could not reach the browser speech service.";
    case "unsupported":
      return "Voice input is not supported in this browser.";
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

const DRAFT_KEY_PREFIX = "august-home-writing-draft:";
const LAST_RECEIPT_KEY_PREFIX = "august-home-last-receipt:";

export function WritingSurface({
  prompt,
  onDismissPrompt,
  onSaved,
  onOpenReminderPicker,
  onQuickLaterReminder,
  timezone = "UTC",
}: {
  prompt?: WritingPromptInvitation | null;
  onDismissPrompt?: (promptId: string) => void;
  onSaved?: (receipt: CaptureReceipt) => void;
  onOpenReminderPicker?: (activityId: string) => void;
  onQuickLaterReminder?: (activityId: string, laterIso: string) => Promise<void>;
  timezone?: string;
}) {
  const account = useAccount();
  const draftKey = `${DRAFT_KEY_PREFIX}${account.id}`;
  const privacyKey = `august-capture-privacy:${account.id}`;
  const lastReceiptKey = `${LAST_RECEIPT_KEY_PREFIX}${account.id}`;

  const [text, setText] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [savingPhase, setSavingPhase] = useState<"idle" | "saving" | "organizing">("idle");
  const [undoing, setUndoing] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CaptureReceipt | null>(null);
  const [lastReceipt, setLastReceipt] = useState<CaptureReceipt | null>(null);
  const [showLastReceipt, setShowLastReceipt] = useState(false);
  const [reminderOfferDismissed, setReminderOfferDismissed] = useState(false);
  const [quickReminderBusy, setQuickReminderBusy] = useState(false);
  const [laterTodayIso, setLaterTodayIso] = useState<string>(() => {
    const d = new Date(Date.now() + 2 * 3_600_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    return d.toISOString();
  });

  // Keep prompt completely stable while user is typing (never shifts mid-sentence!)
  const [lockedPrompt, setLockedPrompt] = useState<WritingPromptInvitation | null>(null);
  const [showPromptSource, setShowPromptSource] = useState(false);
  const activePrompt = text.trim().length > 0 ? lockedPrompt : (prompt ?? null);

  // Collapsible privacy & voice state
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [skipAi, setSkipAi] = useState(false);
  const [hideFromHome, setHideFromHome] = useState(false);
  const [excludeFromDiscovery, setExcludeFromDiscovery] = useState(false);
  const [listening, setListening] = useState(false);

  const speechSupported = useSyncExternalStore(noopSubscribe, getSpeechSupported, () => false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Restore saved draft, privacy preferences, and quiet last receipt on mount (deferred outside sync effect body)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedDraft = localStorage.getItem(draftKey);
        if (savedDraft) setText(savedDraft);
        const priv = JSON.parse(localStorage.getItem(privacyKey) || "{}");
        setSkipAi(priv.skipAi === true);
        setHideFromHome(priv.hideFromHome === true);
        setExcludeFromDiscovery(priv.excludeFromDiscovery === true);
        const lastRaw = localStorage.getItem(lastReceiptKey);
        if (lastRaw) {
          const parsed = JSON.parse(lastRaw);
          if (parsed && typeof parsed.originalText === "string") setLastReceipt(parsed);
        }
      } catch {}
      setDraftLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey, privacyKey, lastReceiptKey]);

  // Persist draft continuously across navigation & failed submissions
  useEffect(() => {
    if (!draftLoaded) return;
    try {
      if (text) localStorage.setItem(draftKey, text);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [text, draftKey, draftLoaded]);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      localStorage.setItem(privacyKey, JSON.stringify({ skipAi, hideFromHome, excludeFromDiscovery }));
    } catch {}
  }, [skipAi, hideFromHome, excludeFromDiscovery, privacyKey, draftLoaded]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  function resizeTextarea(el: HTMLTextAreaElement | null) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 68), 240)}px`;
  }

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
          setText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
          requestAnimationFrame(() => resizeTextarea(textareaRef.current));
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

  async function submitNote() {
    const raw = text.trim();
    if (!raw || savingPhase !== "idle") return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setListening(false);
    }

    setSavingPhase(skipAi ? "saving" : "organizing");
    setError(null);
    setReminderOfferDismissed(false);

    try {
      const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const key = `home-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          content: raw,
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
        throw new Error(body?.error || "Could not save right now. Your words are kept right here.");
      }

      const json = await res.json();
      const tasks = Array.isArray(json.tasks) ? json.tasks : [];
      const events = Array.isArray(json.events) ? json.events : [];
      const organizedUpdates: OrganizedCaptureUpdate[] = Array.isArray(json.organizedUpdates)
        ? json.organizedUpdates
        : [];
      const organizationStatus: OrganizationStatus =
        json.organizationStatus === "saved_no_ai" || json.organizationStatus === "saved_pending_ai"
          ? json.organizationStatus
          : "organized";

      const nextReceipt: CaptureReceipt = {
        noteId:
          typeof json.noteId === "string"
            ? json.noteId
            : typeof json.note?.id === "string"
              ? json.note.id
              : undefined,
        originalText: raw,
        savedAt: new Date().toISOString(),
        organizationStatus,
        organizedUpdates,
        taskTitles: tasks.map((t: { title: string }) => t.title).slice(0, 3),
        eventTitles: events.map((ev: { title: string }) => ev.title).slice(0, 2),
        aiError: typeof json.aiError === "string" ? json.aiError : undefined,
      };

      // Clear draft ONLY after confirmed save
      setText("");
      if (textareaRef.current) textareaRef.current.style.height = "68px";
      try {
        localStorage.removeItem(draftKey);
        localStorage.setItem(lastReceiptKey, JSON.stringify(nextReceipt));
      } catch {}

      setReceipt(nextReceipt);
      setLastReceipt(nextReceipt);
      setShowLastReceipt(false);
      const nextLater = new Date(Date.now() + 2 * 3_600_000);
      nextLater.setMinutes(Math.ceil(nextLater.getMinutes() / 15) * 15, 0, 0);
      setLaterTodayIso(nextLater.toISOString());
      notifyUniverseUpdated();
      onSaved?.(nextReceipt);
    } catch (err) {
      // Preserve draft intact on failure!
      setError(
        err instanceof Error ? err.message : "Could not save right now. Your draft is preserved.",
      );
    } finally {
      setSavingPhase("idle");
    }
  }

  async function handleUndo(targetReceipt: CaptureReceipt | null) {
    if (!targetReceipt?.noteId || undoing) return;
    setUndoing(true);
    setError(null);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(targetReceipt.noteId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not undo that save.");
      setReceipt(null);
      setLastReceipt(null);
      setShowLastReceipt(false);
      try {
        localStorage.removeItem(lastReceiptKey);
      } catch {}
      notifyUniverseUpdated();
      onSaved?.(targetReceipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Undo failed.");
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
        setReceipt((prev) =>
          prev ? { ...prev, organizationStatus: "organized", aiError: undefined } : prev,
        );
        notifyUniverseUpdated();
      }
    } finally {
      setRetryingAi(false);
    }
  }

  const activePrivacyCount = Number(skipAi) + Number(hideFromHome) + Number(excludeFromDiscovery);
  const shownReceipt = receipt || (showLastReceipt ? lastReceipt : null);
  const primaryUpdate = shownReceipt?.organizedUpdates.find((u) => u.activityId) || shownReceipt?.organizedUpdates[0];

  // Detect whether the post-save update warrants an inline reminder-time picker or gentle "Want a reminder?" offer
  const needsChooseTimes = Boolean(
    primaryUpdate?.activityId && /choose reminder times/i.test(primaryUpdate.summary),
  );
  const canOfferReminder = Boolean(
    primaryUpdate?.activityId &&
      !needsChooseTimes &&
      !reminderOfferDismissed &&
      /\b(need to do|want to do|start doing|karni hai|karna hai)\b/i.test(shownReceipt?.originalText || "") &&
      !/\b(yaad mat|stop remind|don'?t remind|sick|fever|doctor|pain|dizziness|free time|gameplay|watch)\b/i.test(
        shownReceipt?.originalText || "",
      ),
  );

  // Honest real time for "Later today" (computed in state/event handlers for render purity)
  const laterTodayLabel = formatTimeInTimezone(laterTodayIso, timezone) || "Later";

  return (
    <section
      aria-label="Write in August"
      data-testid="home-writing-surface"
      className="space-y-2.5"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitNote();
        }}
        className="rounded-[24px] border border-border/80 bg-surface shadow-[var(--paper-shadow)] transition-colors focus-within:border-accent/65"
      >
        {/* At most ONE optional, dismissible invitation (never injected into note text!) */}
        {activePrompt && (
          <div
            data-testid="writing-prompt-bar"
            className="flex flex-col gap-1 px-4 pt-2.5 pb-1.5 border-b border-border/45 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 flex-1 pt-0.5">
                <span className="font-serif italic text-muted text-[13.5px]">
                  {activePrompt.text}
                </span>
                {activePrompt.sourceQuote && (
                  <button
                    type="button"
                    onClick={() => setShowPromptSource((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-accent/85 hover:text-accent cursor-pointer"
                  >
                    <Quote size={10} />
                    {showPromptSource ? "Hide source" : activePrompt.sourceLabel || "Source"}
                  </button>
                )}
              </div>
              {onDismissPrompt && (
                <button
                  type="button"
                  aria-label="Dismiss writing prompt"
                  onClick={() => {
                    setLockedPrompt(null);
                    onDismissPrompt(activePrompt.id);
                  }}
                  className="shrink-0 min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-muted/70 hover:text-foreground cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            {showPromptSource && activePrompt.sourceQuote && (
              <p className="w-full pb-0.5 text-[11.5px] text-muted italic">
                From your note: “{activePrompt.sourceQuote}”
                {activePrompt.sourceHref && (
                  <>
                    {" "}
                    <Link href={activePrompt.sourceHref} className="text-accent not-italic hover:underline">
                      Open →
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
        )}

        {/* Generous, immediately editable journal surface — first tap places cursor */}
        <div
          className="px-4 pt-3 pb-2 cursor-text"
          onClick={() => textareaRef.current?.focus()}
        >
          <textarea
            ref={textareaRef}
            rows={2}
            value={text}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (text.trim().length === 0 && nextVal.trim().length > 0) {
                setLockedPrompt(prompt ?? null);
              } else if (nextVal.trim().length === 0) {
                setLockedPrompt(null);
              }
              setText(nextVal);
              resizeTextarea(e.target);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void submitNote();
              }
            }}
            placeholder={
              listening
                ? "Listening…"
                : "Write a line, a memory, a reminder, or an update…"
            }
            disabled={savingPhase !== "idle"}
            aria-label="Write a note or update"
            className="w-full min-h-[64px] resize-none bg-transparent font-serif text-[16px] leading-relaxed text-foreground placeholder:font-sans placeholder:text-[14.5px] placeholder:text-muted/70 outline-none"
          />
        </div>

        {/* Clean unobtrusive action bar — always reachable, >= 44px touch targets */}
        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1 border-t border-border/40">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setPrivacyOpen((v) => !v)}
              disabled={savingPhase !== "idle"}
              aria-expanded={privacyOpen}
              aria-label="Privacy options"
              title="Privacy options (save without AI, keep off Home)"
              className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium transition-colors cursor-pointer ${
                activePrivacyCount > 0 || privacyOpen
                  ? "bg-[var(--accent-soft)] text-accent"
                  : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {skipAi ? <Lock size={15} /> : <Shield size={15} />}
              {activePrivacyCount > 0 && <span>{activePrivacyCount}</span>}
            </button>

            <label
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              title="Attach a .txt or .md file"
            >
              <Paperclip size={16} />
              <input
                type="file"
                disabled={savingPhase !== "idle"}
                aria-label="Attach text file"
                className="sr-only"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 16000 || !/\.(txt|md)$/i.test(file.name)) {
                    setError("Choose a .txt or .md file under 16 KB.");
                    return;
                  }
                  try {
                    const content = await file.text();
                    setText((prev) => [prev.trim(), content.trim()].filter(Boolean).join("\n"));
                    requestAnimationFrame(() => resizeTextarea(textareaRef.current));
                  } catch {
                    setError("Could not read this file.");
                  }
                }}
              />
            </label>

            <button
              type="button"
              onClick={toggleVoice}
              disabled={savingPhase !== "idle"}
              aria-label={listening ? "Stop voice input" : "Start voice dictation"}
              aria-pressed={listening}
              title={
                !speechSupported
                  ? "Voice dictation unavailable in this browser"
                  : listening
                    ? "Stop listening"
                    : "Dictate a note"
              }
              className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                listening
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
              }`}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            {/* Keep confirmation & correction reachable after transient feedback is dismissed */}
            {!receipt && lastReceipt && (
              <button
                type="button"
                onClick={() => setShowLastReceipt((v) => !v)}
                className="ml-1 min-h-[36px] rounded-xl px-2.5 text-[11.5px] text-muted hover:text-accent transition-colors cursor-pointer"
              >
                {showLastReceipt ? "Hide last saved" : "Last saved"}
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={savingPhase !== "idle" || !text.trim()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-accent px-4.5 py-2 text-sm font-semibold text-white dark:text-background transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
          >
            {savingPhase !== "idle" && <Loader2 size={14} className="animate-spin" />}
            <span>
              {savingPhase === "saving"
                ? "Saving…"
                : savingPhase === "organizing"
                  ? "Organizing…"
                  : "Save"}
            </span>
          </button>
        </div>

        {/* Collapsible privacy controls */}
        {privacyOpen && (
          <div className="px-4 py-3 border-t border-border/50 bg-[var(--surface-subtle)]/35 rounded-b-[24px] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-foreground">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipAi}
                onChange={(e) => setSkipAi(e.target.checked)}
              />
              <span className="inline-flex items-center gap-1">
                <Lock size={12} className="text-accent" /> Save without AI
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
              <span>Exclude from resurfacing</span>
            </label>
          </div>
        )}
      </form>

      {/* Honest Failure + Retry (draft stays intact!) */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" /> {error}
          </span>
          <button
            type="button"
            onClick={() => void submitNote()}
            className="min-h-[36px] rounded-xl border border-rose-500/35 px-3 py-1 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Specific Post-Save Response near the input (with Undo, Correct, and Reminder actions when relevant) */}
      {shownReceipt && (
        <div
          role="status"
          data-testid="capture-response"
          className={`rounded-2xl px-4 py-3 text-sm space-y-2 ${
            shownReceipt.organizationStatus === "saved_pending_ai"
              ? "bg-amber-500/10 text-amber-800 dark:text-amber-200 border border-amber-500/25"
              : shownReceipt.organizationStatus === "saved_no_ai"
                ? "bg-[var(--surface-subtle)] text-foreground border border-border/75"
                : "bg-[var(--sage-soft)] text-[var(--sage-ink)] border border-[var(--sage-ink)]/15"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="font-medium flex items-center gap-1.5">
                {shownReceipt.organizationStatus === "saved_pending_ai" ? (
                  <>
                    <Clock size={14} className="shrink-0" />
                    <span>Saved — waiting to organize</span>
                  </>
                ) : shownReceipt.organizationStatus === "saved_no_ai" ? (
                  <>
                    <Lock size={14} className="shrink-0 text-accent" />
                    <span>Saved privately (not sent to AI)</span>
                  </>
                ) : primaryUpdate ? (
                  <>
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{primaryUpdate.summary}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>
                      {shownReceipt.taskTitles[0]
                        ? `Remembered · ${shownReceipt.taskTitles[0]}`
                        : "Saved safely in your journal"}
                    </span>
                  </>
                )}
              </p>

              {shownReceipt.organizedUpdates.length > 1 && (
                <ul className="pl-5 text-xs opacity-90 space-y-0.5">
                  {shownReceipt.organizedUpdates.slice(1).map((u, idx) => (
                    <li key={`${u.activityId || "upd"}-${idx}`}>
                      <span className="font-semibold">{u.activityName}:</span> {u.summary}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium shrink-0">
              {shownReceipt.organizationStatus === "saved_pending_ai" && (
                <button
                  type="button"
                  disabled={retryingAi}
                  onClick={() => void handleRetryOrganize()}
                  className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                >
                  <RefreshCw size={12} className={retryingAi ? "animate-spin" : ""} />
                  {retryingAi ? "Retrying…" : "Retry"}
                </button>
              )}
              {shownReceipt.noteId && (
                <button
                  type="button"
                  disabled={undoing}
                  onClick={() => void handleUndo(shownReceipt)}
                  className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                >
                  <Undo2 size={12} /> {undoing ? "Undoing…" : "Undo"}
                </button>
              )}
              <Link
                href={
                  primaryUpdate?.activityId
                    ? `/activities/${encodeURIComponent(primaryUpdate.activityId)}`
                    : "/universe"
                }
                className="inline-flex items-center gap-1 opacity-90 hover:opacity-100"
              >
                <Pencil size={11} /> Correct
              </Link>
              <button
                type="button"
                aria-label="Dismiss save confirmation"
                onClick={() => {
                  setReceipt(null);
                  setShowLastReceipt(false);
                }}
                className="opacity-70 hover:opacity-100 cursor-pointer p-0.5"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Case B: Frequency stated without times -> compact Choose reminder times action in place */}
          {needsChooseTimes && primaryUpdate?.activityId && onOpenReminderPicker && (
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenReminderPicker(primaryUpdate.activityId!)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                <Bell size={12} /> Choose reminder times
              </button>
            </div>
          )}

          {/* Case A: Intention captured with no cadence -> gentle one-tap "Want a reminder?" */}
          {canOfferReminder && primaryUpdate?.activityId && onOpenReminderPicker && (
            <div className="pt-1.5 border-t border-current/15 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium">Want a reminder?</span>
              {onQuickLaterReminder && (
                <button
                  type="button"
                  disabled={quickReminderBusy}
                  onClick={async () => {
                    setQuickReminderBusy(true);
                    try {
                      await onQuickLaterReminder(primaryUpdate.activityId!, laterTodayIso);
                      setReminderOfferDismissed(true);
                    } finally {
                      setQuickReminderBusy(false);
                    }
                  }}
                  className="min-h-[34px] rounded-xl bg-surface/90 border border-border/70 px-2.5 py-1 font-medium text-foreground hover:border-accent cursor-pointer"
                >
                  Later today ({laterTodayLabel})
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenReminderPicker(primaryUpdate.activityId!)}
                className="min-h-[34px] rounded-xl bg-surface/90 border border-border/70 px-2.5 py-1 font-medium text-foreground hover:border-accent cursor-pointer"
              >
                Pick time
              </button>
              <button
                type="button"
                onClick={() => onOpenReminderPicker(primaryUpdate.activityId!)}
                className="min-h-[34px] rounded-xl bg-surface/90 border border-border/70 px-2.5 py-1 font-medium text-foreground hover:border-accent cursor-pointer"
              >
                Repeat
              </button>
              <button
                type="button"
                onClick={() => setReminderOfferDismissed(true)}
                className="min-h-[34px] px-2 py-1 text-current/75 hover:text-current cursor-pointer"
              >
                No thanks
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
