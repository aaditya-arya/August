"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  CloudOff,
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
import {
  drainOutbox,
  enqueueCapture,
  getOutboxEntry,
  markOutboxUndone,
  subscribeOutbox,
  type OutboxAttachment,
  type OutboxEntryStatus,
} from "@/lib/capture-outbox";
import { OutboxStatus } from "./OutboxStatus";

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
  clientId?: string;
  noteId?: string;
  originalText: string;
  savedAt: string;
  outboxStatus?: OutboxEntryStatus;
  organizationStatus: OrganizationStatus;
  organizedUpdates: OrganizedCaptureUpdate[];
  taskTitles: string[];
  eventTitles: string[];
  aiError?: string;
  commitMs?: number;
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

function looksLikeReminderRequest(text: string): boolean {
  return /\b(yaad\s+dila|remind(?:er)?|roz\s+\d|every\s+day\s+at|subah|dopahar|raat|morning|afternoon|night)\b/i.test(
    text,
  );
}

const DRAFT_KEY_PREFIX = "august-home-writing-draft:";
const COMPACT_DRAFT_KEY_PREFIX = "august-compact-writing-draft:";
const LAST_RECEIPT_KEY_PREFIX = "august-home-last-receipt:";

export function WritingSurface({
  prompt,
  onDismissPrompt,
  onSaved,
  onLocalCommitted,
  onServerAccepted,
  onDraftChange,
  onRequestHide,
  onOpenReminderPicker,
  onQuickLaterReminder,
  timezone = "UTC",
  variant = "standalone",
  autoFocus = false,
}: {
  prompt?: WritingPromptInvitation | null;
  onDismissPrompt?: (promptId: string) => void;
  onSaved?: (receipt: CaptureReceipt) => void;
  onLocalCommitted?: (info: { clientId: string; commitMs: number; content: string }) => void;
  onServerAccepted?: (info: { clientId: string; noteId: string }) => void;
  onDraftChange?: (hasText: boolean) => void;
  onRequestHide?: () => void;
  onOpenReminderPicker?: (activityId: string) => void;
  onQuickLaterReminder?: (activityId: string, laterIso: string) => Promise<void>;
  timezone?: string;
  variant?: "integrated" | "standalone" | "compact";
  autoFocus?: boolean;
}) {
  const account = useAccount();
  const isCompact = variant === "compact";
  const isIntegrated = variant === "integrated";
  const draftKey = `${isCompact ? COMPACT_DRAFT_KEY_PREFIX : DRAFT_KEY_PREFIX}${account.id}`;
  const privacyKey = `august-capture-privacy:${account.id}`;
  const lastReceiptKey = `${LAST_RECEIPT_KEY_PREFIX}${account.id}`;

  const [text, setText] = useState("");
  const [focused, setFocused] = useState(isCompact || autoFocus);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [committingLocal, setCommittingLocal] = useState(false);
  const [storageFallbackAvailable, setStorageFallbackAvailable] = useState(false);
  const [directSaving, setDirectSaving] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CaptureReceipt | null>(null);
  const [lastReceipt, setLastReceipt] = useState<CaptureReceipt | null>(null);
  const [showLastReceipt, setShowLastReceipt] = useState(false);
  const [reminderOfferDismissed, setReminderOfferDismissed] = useState(false);
  const [quickReminderBusy, setQuickReminderBusy] = useState(false);
  const [neutralMode, setNeutralMode] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<OutboxAttachment | null>(null);
  const [laterTodayIso, setLaterTodayIso] = useState<string>(() => {
    const d = new Date(Date.now() + 2 * 3_600_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    return d.toISOString();
  });

  // Suppress flashing "Saved on this device · Syncing" on fast connections (<120ms)
  const [showSyncingFlash, setShowSyncingFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const activeClientIdRef = useRef<string | null>(null);
  const acceptedNotifiedRef = useRef<Set<string>>(new Set());

  // Keep prompt completely stable while user is typing (never shifts mid-sentence!)
  const [lockedPrompt, setLockedPrompt] = useState<WritingPromptInvitation | null>(null);
  const [showPromptSource, setShowPromptSource] = useState(false);
  const activePrompt = neutralMode
    ? null
    : text.trim().length > 0
      ? lockedPrompt
      : (prompt ?? null);

  // Collapsible privacy & voice state
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [skipAi, setSkipAi] = useState(false);
  const [hideFromHome, setHideFromHome] = useState(false);
  const [excludeFromDiscovery, setExcludeFromDiscovery] = useState(false);
  const [listening, setListening] = useState(false);

  const speechSupported = useSyncExternalStore(noopSubscribe, getSpeechSupported, () => false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Restore saved draft, privacy preferences, and quiet last receipt on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedDraft = localStorage.getItem(draftKey);
        if (savedDraft) {
          setText(savedDraft);
          onDraftChange?.(Boolean(savedDraft.trim()));
        }
        const priv = JSON.parse(localStorage.getItem(privacyKey) || "{}");
        setSkipAi(priv.skipAi === true);
        setHideFromHome(priv.hideFromHome === true);
        setExcludeFromDiscovery(priv.excludeFromDiscovery === true);
        if (!isCompact) {
          const lastRaw = localStorage.getItem(lastReceiptKey);
          if (lastRaw) {
            const parsed = JSON.parse(lastRaw);
            if (parsed && typeof parsed.originalText === "string") setLastReceipt(parsed);
          }
        }
      } catch {}
      setDraftLoaded(true);
      if (autoFocus || isCompact) {
        textareaRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey, privacyKey, lastReceiptKey, autoFocus, isCompact, onDraftChange]);

  // Persist draft continuously across navigation & failed submissions
  useEffect(() => {
    if (!draftLoaded) return;
    onDraftChange?.(text.trim().length > 0);
    try {
      if (text) localStorage.setItem(draftKey, text);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [text, draftKey, draftLoaded, onDraftChange]);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      localStorage.setItem(privacyKey, JSON.stringify({ skipAi, hideFromHome, excludeFromDiscovery }));
    } catch {}
  }, [skipAi, hideFromHome, excludeFromDiscovery, privacyKey, draftLoaded]);

  // Keep current receipt synced with background IndexedDB outbox progression
  useEffect(() => {
    const syncReceiptFromOutbox = async () => {
      const cid = activeClientIdRef.current;
      if (!cid) return;
      const entry = await getOutboxEntry(cid);
      if (!entry) return;

      if (
        entry.noteId &&
        (entry.status === "organizing" || entry.status === "synced" || entry.status === "organize_failed") &&
        !acceptedNotifiedRef.current.has(cid)
      ) {
        acceptedNotifiedRef.current.add(cid);
        onServerAccepted?.({ clientId: cid, noteId: entry.noteId });
      }

      const nextReceipt: CaptureReceipt = {
        clientId: entry.clientId,
        noteId: entry.noteId || undefined,
        originalText: entry.content,
        savedAt: entry.capturedAt,
        outboxStatus: entry.status,
        organizationStatus:
          entry.organizationStatus ||
          (entry.skipAi ? "saved_no_ai" : entry.status === "synced" ? "organized" : "saved_pending_ai"),
        organizedUpdates: entry.organizedUpdates || [],
        taskTitles: entry.taskTitles || [],
        eventTitles: entry.eventTitles || [],
        aiError: entry.error || undefined,
      };
      setReceipt((prev) => ({
        ...nextReceipt,
        commitMs: prev?.clientId === cid ? prev.commitMs : undefined,
      }));
      if (entry.status === "synced") {
        setLastReceipt(nextReceipt);
        try {
          localStorage.setItem(lastReceiptKey, JSON.stringify(nextReceipt));
        } catch {}
        onSaved?.(nextReceipt);
      }
    };

    const unsub = subscribeOutbox(() => {
      void syncReceiptFromOutbox();
    });
    return () => {
      unsub();
    };
  }, [lastReceiptKey, onSaved, onServerAccepted]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  function resizeTextarea(el: HTMLTextAreaElement | null) {
    if (!el) return;
    const minH = isCompact ? 76 : 56;
    const maxH = isCompact ? 200 : 220;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, minH), maxH)}px`;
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

  async function submitDirectToServerFallback() {
    const raw = text.trim();
    if (!raw || directSaving) return;
    setDirectSaving(true);
    setError(null);
    try {
      const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const clientId = `direct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const capturedAt = new Date().toISOString();
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": clientId },
        body: JSON.stringify({
          content: raw,
          clientId,
          currentTime: capturedAt,
          capturedAt,
          timezone: tz,
          skipAi,
          hideFromHome,
          excludeFromDiscovery,
          preserveOnAiFailure: true,
          fastAck: true,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Couldn’t save · Your text is still here");
      }
      const json = await res.json();
      setText("");
      setPendingAttachment(null);
      setStorageFallbackAvailable(false);
      try {
        localStorage.removeItem(draftKey);
      } catch {}
      const directReceipt: CaptureReceipt = {
        clientId,
        noteId: typeof json.noteId === "string" ? json.noteId : undefined,
        originalText: raw,
        savedAt: capturedAt,
        outboxStatus: json.organizationStatus === "organized" || skipAi ? "synced" : "organizing",
        organizationStatus: json.organizationStatus || (skipAi ? "saved_no_ai" : "saved_pending_ai"),
        organizedUpdates: Array.isArray(json.organizedUpdates) ? json.organizedUpdates : [],
        taskTitles: [],
        eventTitles: [],
      };
      setReceipt(directReceipt);
      setLastReceipt(directReceipt);
      notifyUniverseUpdated();
      onSaved?.(directReceipt);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Couldn’t save · Your text is still here",
      );
    } finally {
      setDirectSaving(false);
    }
  }

  async function submitNote() {
    const raw = text.trim();
    if (!raw || committingLocal || directSaving) return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setListening(false);
    }

    setCommittingLocal(true);
    setError(null);
    setStorageFallbackAvailable(false);
    setReminderOfferDismissed(false);

    const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const capturedAt = new Date().toISOString();

    const enqueued = await enqueueCapture({
      accountId: account.id,
      content: raw,
      capturedAt,
      timezone: tz,
      skipAi,
      hideFromHome,
      excludeFromDiscovery,
      sourceSurface: isCompact ? "compact" : isIntegrated ? "home" : "floating",
      contextPromptId: activePrompt?.id ?? null,
      attachment: pendingAttachment,
    });

    setCommittingLocal(false);

    if (!enqueued.ok) {
      // Failed local write: keep user text and window visible; offer Retry or Direct server save!
      setError("Couldn’t save · Your text is still here");
      setStorageFallbackAvailable(true);
      return;
    }

    // Atomic IndexedDB commit succeeded! Clear ONLY this submitted draft immediately.
    const { entry, commitMs } = enqueued;
    activeClientIdRef.current = entry.clientId;
    setText("");
    setPendingAttachment(null);
    setLockedPrompt(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = isCompact ? "76px" : "56px";
    }
    try {
      localStorage.removeItem(draftKey);
    } catch {}

    const initialReceipt: CaptureReceipt = {
      clientId: entry.clientId,
      originalText: entry.content,
      savedAt: entry.capturedAt,
      outboxStatus: entry.status,
      organizationStatus: entry.skipAi ? "saved_no_ai" : "saved_pending_ai",
      organizedUpdates: [],
      taskTitles: [],
      eventTitles: [],
      commitMs,
    };

    // Suppress flash on fast connections (<120ms); compact mode shows immediate confirmation before minimizing.
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    if (isCompact) {
      setShowSyncingFlash(true);
    } else {
      setShowSyncingFlash(false);
      flashTimerRef.current = window.setTimeout(() => {
        setShowSyncingFlash(true);
      }, 120);
    }

    setReceipt(initialReceipt);
    setShowLastReceipt(false);
    const nextLater = new Date(Date.now() + 2 * 3_600_000);
    nextLater.setMinutes(Math.ceil(nextLater.getMinutes() / 15) * 15, 0, 0);
    setLaterTodayIso(nextLater.toISOString());

    onLocalCommitted?.({ clientId: entry.clientId, commitMs, content: entry.content });

    // Start background upload immediately without blocking the composer!
    void drainOutbox(account.id);
  }

  async function handleUndo(targetReceipt: CaptureReceipt | null) {
    if (!targetReceipt || undoing) return;
    setUndoing(true);
    setError(null);
    try {
      if (targetReceipt.clientId) {
        await markOutboxUndone(targetReceipt.clientId);
      }
      if (targetReceipt.noteId) {
        const res = await fetch(`/api/notes?id=${encodeURIComponent(targetReceipt.noteId)}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Could not undo that save.");
      }
      if (activeClientIdRef.current === targetReceipt.clientId) {
        activeClientIdRef.current = null;
      }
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
      if (receipt?.outboxStatus === "waiting_connection" || receipt?.outboxStatus === "auth_expired") {
        await drainOutbox(account.id, { forceRetry: true });
      } else {
        const res = await runUniverseAction("retry_pending", "", "retry");
        if (res?.organized) {
          setReceipt((prev) =>
            prev
              ? {
                  ...prev,
                  outboxStatus: "synced",
                  organizationStatus: "organized",
                  aiError: undefined,
                }
              : prev,
          );
          notifyUniverseUpdated();
        }
      }
    } finally {
      setRetryingAi(false);
    }
  }

  const activePrivacyCount = Number(skipAi) + Number(hideFromHome) + Number(excludeFromDiscovery);
  const shownReceipt = receipt || (showLastReceipt ? lastReceipt : null);
  const primaryUpdate =
    shownReceipt?.organizedUpdates.find((u) => u.activityId) || shownReceipt?.organizedUpdates[0];

  const needsChooseTimes = Boolean(
    primaryUpdate?.activityId && /choose reminder times/i.test(primaryUpdate.summary),
  );
  const canOfferReminder = Boolean(
    !isCompact &&
      primaryUpdate?.activityId &&
      !needsChooseTimes &&
      !reminderOfferDismissed &&
      shownReceipt?.outboxStatus === "synced" &&
      /\b(need to do|want to do|start doing|karni hai|karna hai)\b/i.test(shownReceipt?.originalText || "") &&
      !/\b(yaad mat|stop remind|don'?t remind|sick|fever|doctor|pain|dizziness|free time|gameplay|watch)\b/i.test(
        shownReceipt?.originalText || "",
      ),
  );

  const laterTodayLabel = formatTimeInTimezone(laterTodayIso, timezone) || "Later";
  const expanded =
    isCompact || !isIntegrated || focused || text.trim().length > 0 || privacyOpen || listening;
  const hasContextualPrompt = !isCompact && Boolean(activePrompt && activePrompt.kind === "open_question");

  // Compute truthful, non-flashing feedback line
  function receiptMessage(r: CaptureReceipt): { icon: "check" | "clock" | "offline" | "lock" | "alert"; text: string; sub?: string } | null {
    if (r.outboxStatus === "pending_upload") {
      if (!showSyncingFlash && !isCompact) return null;
      return {
        icon: "clock",
        text: isCompact ? "Saved on this device" : "Saved on this device · Syncing",
      };
    }
    if (r.outboxStatus === "waiting_connection") {
      return {
        icon: "offline",
        text: "Saved on this device · Waiting for connection",
        sub: looksLikeReminderRequest(r.originalText)
          ? "Reminder alerts are pending sync."
          : undefined,
      };
    }
    if (r.outboxStatus === "auth_expired") {
      return {
        icon: "alert",
        text: "Saved on this device · Sign in to sync",
      };
    }
    if (r.outboxStatus === "organize_failed") {
      return {
        icon: "alert",
        text: "Saved to August · Retry organizing",
      };
    }
    if (r.organizationStatus === "saved_no_ai") {
      return { icon: "lock", text: "Saved privately (not sent to AI)" };
    }
    if (r.outboxStatus === "organizing" || r.organizationStatus === "saved_pending_ai") {
      return { icon: "clock", text: "Saved to August · Organizing" };
    }
    if (primaryUpdate) {
      return { icon: "check", text: primaryUpdate.summary };
    }
    return {
      icon: "check",
      text: r.taskTitles[0] ? `Remembered · ${r.taskTitles[0]}` : "Saved to August",
    };
  }

  const shownFeedback = shownReceipt ? receiptMessage(shownReceipt) : null;

  return (
    <section
      aria-label="Write in August"
      data-testid={isCompact ? "compact-writing-surface" : "home-writing-surface"}
      className={
        isCompact
          ? "w-full space-y-2"
          : isIntegrated
            ? "relative z-20 -mt-5 sm:-mt-7 mx-3 sm:mx-6 space-y-2"
            : "space-y-2.5"
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitNote();
        }}
        className={`border border-border/75 bg-surface transition-colors focus-within:border-accent/65 ${
          isCompact
            ? "rounded-2xl p-3.5 shadow-sm"
            : isIntegrated
              ? "rounded-[24px] px-4 sm:px-5 pt-3.5 pb-3 shadow-[0_14px_38px_-16px_rgba(48,32,45,0.22)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.6)]"
              : "rounded-[24px] p-4 shadow-[var(--paper-shadow)]"
        }`}
      >
        {/* Header: compact wordmark + device status OR Home editorial heading */}
        {isCompact ? (
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-serif italic font-semibold text-lg text-foreground leading-none">
                August
              </span>
              <span className="text-[11px] text-muted truncate">Quick capture</span>
            </div>
            <OutboxStatus accountId={account.id} compact />
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2 pb-2">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  data-testid="writing-prompt-bar"
                  className="font-serif font-semibold text-[19px] sm:text-[22px] leading-snug text-foreground tracking-tight"
                >
                  {hasContextualPrompt && activePrompt
                    ? activePrompt.text
                    : "What’s on your mind?"}
                </h2>
                <OutboxStatus accountId={account.id} compact />
              </div>
              {hasContextualPrompt && activePrompt?.sourceQuote && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
                  <button
                    type="button"
                    onClick={() => setShowPromptSource((v) => !v)}
                    className="inline-flex items-center gap-1 text-accent/90 hover:text-accent cursor-pointer"
                  >
                    <Quote size={11} />
                    {showPromptSource ? "Hide source" : activePrompt.sourceLabel || "Source"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNeutralMode(true);
                      setLockedPrompt(null);
                      textareaRef.current?.focus();
                    }}
                    className="text-muted hover:text-foreground underline underline-offset-2 cursor-pointer"
                  >
                    Write anything instead
                  </button>
                  {showPromptSource && (
                    <span className="italic w-full">
                      “{activePrompt.sourceQuote}”
                      {activePrompt.sourceHref && (
                        <>
                          {" "}
                          <Link href={activePrompt.sourceHref} className="text-accent not-italic hover:underline">
                            Open →
                          </Link>
                        </>
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>
            {hasContextualPrompt && activePrompt && onDismissPrompt && (
              <button
                type="button"
                aria-label="Dismiss writing prompt"
                onClick={() => {
                  setLockedPrompt(null);
                  onDismissPrompt(activePrompt.id);
                }}
                className="shrink-0 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-muted/75 hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer -mr-1 -mt-1"
              >
                <X size={15} />
              </button>
            )}
          </div>
        )}

        {/* Immediately editable warm pill composer */}
        <div
          className={`flex items-end gap-2 rounded-2xl border transition-colors cursor-text px-3.5 py-1.5 ${
            expanded
              ? "bg-background border-accent/45"
              : "bg-[var(--surface-subtle)]/90 border-border/55 hover:border-border"
          }`}
          onClick={() => textareaRef.current?.focus()}
        >
          <textarea
            ref={textareaRef}
            rows={isCompact ? 2 : 1}
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              if (!isCompact && !text.trim()) setFocused(false);
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (text.trim().length === 0 && nextVal.trim().length > 0) {
                setLockedPrompt(neutralMode ? null : (prompt ?? null));
              } else if (nextVal.trim().length === 0) {
                setLockedPrompt(null);
              }
              setText(nextVal);
              resizeTextarea(e.target);
            }}
            onKeyDown={(e) => {
              // Respect IME composition and key repeat
              if (e.nativeEvent.isComposing || e.keyCode === 229 || e.repeat) return;

              if (isCompact) {
                if (e.key === "Escape") {
                  e.preventDefault();
                  onRequestHide?.();
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitNote();
                  return;
                }
              }

              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void submitNote();
              }
            }}
            placeholder={
              listening
                ? "Listening…"
                : isCompact
                  ? "Write a thought, update, or reminder…"
                  : "A few words are enough…"
            }
            disabled={committingLocal || directSaving}
            aria-label="Write a note or update"
            className={`w-full resize-none bg-transparent text-[16px] leading-relaxed text-foreground placeholder:text-muted/80 outline-none py-1 ${
              isCompact ? "min-h-[76px]" : expanded ? "min-h-[44px]" : "min-h-[32px]"
            }`}
          />

          {!isCompact && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleVoice();
              }}
              disabled={committingLocal || directSaving}
              aria-label={listening ? "Stop voice input" : "Start voice dictation"}
              aria-pressed={listening}
              title={
                !speechSupported
                  ? "Voice dictation unavailable in this browser"
                  : listening
                    ? "Stop listening"
                    : "Dictate a note"
              }
              className={`shrink-0 h-11 w-11 inline-flex items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer ${
                listening
                  ? "bg-rose-600 text-white shadow-md"
                  : "bg-accent text-white dark:text-background shadow-sm hover:opacity-95"
              }`}
            >
              {listening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
          )}
        </div>

        {/* Pending attachment chip */}
        {pendingAttachment && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-foreground">
            <span className="truncate">
              Attached: <strong>{pendingAttachment.name}</strong> ({Math.max(1, Math.round(pendingAttachment.sizeBytes / 1024))} KB)
            </span>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              className="text-muted hover:text-foreground cursor-pointer"
              aria-label="Remove attachment"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Action row */}
        {expanded && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setPrivacyOpen((v) => !v)}
                disabled={committingLocal || directSaving}
                aria-expanded={privacyOpen}
                aria-label="Privacy options"
                title="Privacy options (save without AI, keep off Home)"
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium transition-colors cursor-pointer ${
                  activePrivacyCount > 0 || privacyOpen
                    ? "bg-[var(--accent-soft)] text-accent"
                    : "text-muted hover:text-foreground hover:bg-[var(--surface-subtle)]"
                }`}
              >
                {skipAi ? <Lock size={15} /> : <Shield size={15} />}
                {activePrivacyCount > 0 && <span>{activePrivacyCount}</span>}
              </button>

              {!isCompact && (
                <label
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
                  title="Attach a .txt or .md file"
                >
                  <Paperclip size={16} />
                  <input
                    type="file"
                    disabled={committingLocal || directSaving}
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
                        if (typeof content !== "string" || !content.trim()) {
                          setError("File appears empty — nothing attached.");
                          return;
                        }
                        setPendingAttachment({
                          name: file.name,
                          mimeType: file.type || "text/plain",
                          sizeBytes: file.size,
                          textContent: content.trim(),
                        });
                        setText((prev) => [prev.trim(), content.trim()].filter(Boolean).join("\n"));
                        setFocused(true);
                        requestAnimationFrame(() => resizeTextarea(textareaRef.current));
                      } catch {
                        setError("Could not read this file — not marked saved.");
                      }
                    }}
                  />
                </label>
              )}

              {isCompact ? (
                <span className="ml-1 text-[11px] text-muted hidden min-[420px]:inline">
                  Enter sends · Shift+Enter new line · Esc hides
                </span>
              ) : (
                !receipt &&
                lastReceipt && (
                  <button
                    type="button"
                    onClick={() => setShowLastReceipt((v) => !v)}
                    className="ml-1 min-h-[40px] rounded-xl px-2.5 text-xs text-muted hover:text-accent transition-colors cursor-pointer"
                  >
                    {showLastReceipt ? "Hide last saved" : "Last saved"}
                  </button>
                )
              )}
            </div>

            <button
              type="submit"
              disabled={committingLocal || directSaving || !text.trim()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white dark:text-background transition-opacity disabled:opacity-40 cursor-pointer shrink-0"
            >
              {committingLocal || directSaving ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Saving…
                </>
              ) : isCompact ? (
                "Send"
              ) : (
                "Save"
              )}
            </button>
          </div>
        )}

        {/* Quiet Last-saved recall link while composer is collapsed */}
        {!expanded && !receipt && lastReceipt && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setShowLastReceipt((v) => !v)}
              className="text-xs text-muted hover:text-accent transition-colors cursor-pointer"
            >
              {showLastReceipt ? "Hide last saved" : "Last saved"}
            </button>
          </div>
        )}

        {/* Collapsible privacy controls */}
        {privacyOpen && (
          <div className="mt-2 pt-2.5 border-t border-border/50 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-foreground">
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

        {/* Compact inline confirmation strip inside the composer card (prevents pushing page down!) */}
        {shownReceipt && shownFeedback && (
          <div
            role="status"
            data-testid="capture-response"
            className={`mt-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] space-y-1.5 ${
              shownFeedback.icon === "alert" || shownFeedback.icon === "offline"
                ? "bg-amber-500/10 text-amber-900 dark:text-amber-200 border border-amber-500/25"
                : shownFeedback.icon === "lock"
                  ? "bg-[var(--surface-subtle)] text-foreground border border-border/75"
                  : shownFeedback.icon === "clock"
                    ? "bg-[var(--surface-subtle)]/90 text-foreground border border-border/60"
                    : "bg-[var(--sage-soft)] text-[var(--sage-ink)] border border-[var(--sage-ink)]/15"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium flex items-center gap-1.5">
                  {shownFeedback.icon === "offline" ? (
                    <CloudOff size={13} className="shrink-0" />
                  ) : shownFeedback.icon === "alert" ? (
                    <AlertCircle size={13} className="shrink-0" />
                  ) : shownFeedback.icon === "lock" ? (
                    <Lock size={13} className="shrink-0 text-accent" />
                  ) : shownFeedback.icon === "clock" ? (
                    <Clock size={13} className="shrink-0 text-accent" />
                  ) : (
                    <CheckCircle2 size={13} className="shrink-0" />
                  )}
                  <span className="truncate">{shownFeedback.text}</span>
                </p>
                {shownFeedback.sub && (
                  <p className="text-[11px] opacity-85 pl-5 mt-0.5">{shownFeedback.sub}</p>
                )}
              </div>

              {!isCompact && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium shrink-0">
                  {(shownReceipt.outboxStatus === "waiting_connection" ||
                    shownReceipt.outboxStatus === "auth_expired" ||
                    shownReceipt.outboxStatus === "organize_failed") && (
                    <button
                      type="button"
                      disabled={retryingAi}
                      onClick={() => void handleRetryOrganize()}
                      className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                    >
                      <RefreshCw size={11} className={retryingAi ? "animate-spin" : ""} />
                      {retryingAi ? "Retrying…" : "Retry"}
                    </button>
                  )}
                  {(shownReceipt.noteId || shownReceipt.clientId) && (
                    <button
                      type="button"
                      disabled={undoing}
                      onClick={() => void handleUndo(shownReceipt)}
                      className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                    >
                      <Undo2 size={11} /> {undoing ? "Undoing…" : "Undo"}
                    </button>
                  )}
                  {shownReceipt.outboxStatus === "synced" && (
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
                  )}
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
              )}
            </div>

            {!isCompact && shownReceipt.organizedUpdates.length > 1 && (
              <ul className="pl-5 text-xs opacity-90 space-y-0.5">
                {shownReceipt.organizedUpdates.slice(1).map((u, idx) => (
                  <li key={`${u.activityId || "upd"}-${idx}`}>
                    <span className="font-semibold">{u.activityName}:</span> {u.summary}
                  </li>
                ))}
              </ul>
            )}

            {/* Case B: Frequency stated without times -> compact Choose reminder times action in place */}
            {!isCompact && needsChooseTimes && primaryUpdate?.activityId && onOpenReminderPicker && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenReminderPicker(primaryUpdate.activityId!)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1 text-xs font-semibold text-white dark:text-background cursor-pointer"
                >
                  <Bell size={12} /> Choose reminder timing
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
                  Pick timing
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
      </form>

      {/* Honest Failure + Retry / Direct Server Fallback (draft stays intact!) */}
      {error && (
        <div
          role="alert"
          data-testid="capture-error"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.06] px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" /> {error}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void submitNote()}
              className="min-h-[36px] rounded-xl border border-rose-500/35 px-3 py-1 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
            >
              Retry
            </button>
            {storageFallbackAvailable && (
              <button
                type="button"
                disabled={directSaving}
                onClick={() => void submitDirectToServerFallback()}
                className="min-h-[36px] rounded-xl bg-accent px-3 py-1 text-xs font-semibold text-white dark:text-background cursor-pointer"
              >
                {directSaving ? "Saving…" : "Save to server"}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
