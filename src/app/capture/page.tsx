"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WritingSurface } from "@/components/WritingSurface";
import { useAccount } from "@/components/AuthBoundary";
import { getUnsyncedCountForAccount } from "@/lib/capture-outbox";
import { registerAugustServiceWorker } from "@/lib/push-client";

const MINIMIZE_DELAY_MS = 180;

function postLauncherSignal(
  type: "AUGUST_CAPTURE_MINIMIZE" | "AUGUST_CAPTURE_CLOSE" | "AUGUST_CAPTURE_DRAFT_ACTIVE",
  detail: { seq: number; hasDraft?: boolean; preserveDraft?: boolean },
) {
  if (typeof window === "undefined") return;
  try {
    window.postMessage(
      {
        source: "august-capture-page",
        type,
        seq: detail.seq,
        hasDraft: Boolean(detail.hasDraft),
        preserveDraft: Boolean(detail.preserveDraft),
      },
      window.location.origin,
    );
  } catch {}
}

export default function CompactCapturePage() {
  const account = useAccount();
  const [timezone] = useState(
    () => (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC") || "UTC",
  );
  const hasDraftRef = useRef(false);
  const seqRef = useRef(0);
  const minimizeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void registerAugustServiceWorker();
    const onFocus = () => {
      // Cancel any pending auto-minimize when the user explicitly refocuses the window
      if (minimizeTimerRef.current) {
        window.clearTimeout(minimizeTimerRef.current);
        minimizeTimerRef.current = null;
      }
      seqRef.current += 1;
      const el = document.querySelector<HTMLTextAreaElement>('[data-testid="compact-writing-surface"] textarea');
      el?.focus();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      if (minimizeTimerRef.current) window.clearTimeout(minimizeTimerRef.current);
    };
  }, []);

  const handleDraftChange = useCallback((hasText: boolean) => {
    hasDraftRef.current = hasText;
    if (hasText && minimizeTimerRef.current) {
      window.clearTimeout(minimizeTimerRef.current);
      minimizeTimerRef.current = null;
    }
    postLauncherSignal("AUGUST_CAPTURE_DRAFT_ACTIVE", {
      seq: seqRef.current,
      hasDraft: hasText,
    });
  }, []);

  const handleLocalCommitted = useCallback(() => {
    const commitSeq = seqRef.current;
    if (minimizeTimerRef.current) window.clearTimeout(minimizeTimerRef.current);
    // Keep the popup alive (minimized, not killed) while background upload finishes,
    // returning focus to the user's previous Windows app as quickly as possible.
    minimizeTimerRef.current = window.setTimeout(() => {
      minimizeTimerRef.current = null;
      if (hasDraftRef.current || seqRef.current !== commitSeq) return;
      postLauncherSignal("AUGUST_CAPTURE_MINIMIZE", {
        seq: commitSeq,
        hasDraft: false,
      });
    }, MINIMIZE_DELAY_MS);
  }, []);

  const handleServerAccepted = useCallback(async () => {
    const acceptSeq = seqRef.current;
    if (hasDraftRef.current) return;
    const remaining = await getUnsyncedCountForAccount(account.id);
    if (remaining > 0 || hasDraftRef.current || seqRef.current !== acceptSeq) return;
    postLauncherSignal("AUGUST_CAPTURE_CLOSE", {
      seq: acceptSeq,
      hasDraft: false,
    });
  }, [account.id]);

  const handleRequestHide = useCallback(() => {
    postLauncherSignal("AUGUST_CAPTURE_MINIMIZE", {
      seq: seqRef.current,
      hasDraft: hasDraftRef.current,
      preserveDraft: true,
    });
  }, []);

  return (
    <div
      data-testid="compact-capture-shell"
      className="min-h-dvh w-full bg-background text-foreground flex flex-col justify-center px-3 py-2.5"
    >
      <div className="w-full max-w-[540px] mx-auto space-y-2">
        <WritingSurface
          variant="compact"
          autoFocus
          timezone={timezone}
          onDraftChange={handleDraftChange}
          onLocalCommitted={handleLocalCommitted}
          onServerAccepted={() => void handleServerAccepted()}
          onRequestHide={handleRequestHide}
        />
        <div className="flex items-center justify-between px-1 text-[11px] text-muted">
          <span>Saved locally first · Syncs in background</span>
          <Link href="/" className="text-accent hover:underline font-medium">
            Open August →
          </Link>
        </div>
      </div>
    </div>
  );
}
