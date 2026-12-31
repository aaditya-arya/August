"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { WritingSurface } from "@/components/WritingSurface";

export function openGlobalCapture() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("august-open-capture"));
  }
}

export function FloatingCapture() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isCaptureRoute = pathname === "/capture";

  useEffect(() => {
    if (isCaptureRoute) return;
    const onOpen = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable),
      );
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && !isEditable) {
        setOpen(false);
      }
    };
    window.addEventListener("august-open-capture", onOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("august-open-capture", onOpen);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isCaptureRoute]);

  if (isCaptureRoute) return null;

  const showFloatingButton = pathname !== "/" && pathname !== "/journal" && pathname !== "/memories";

  return (
    <>
      {showFloatingButton && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Quick capture"
          className="hidden md:inline-flex fixed bottom-6 right-5 z-40 items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white dark:text-background shadow-lg hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Plus size={16} /> Write
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick capture"
          className="fixed inset-0 z-50 flex items-end sm:items-start justify-center bg-black/45 backdrop-blur-[2px] px-3 sm:px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 sm:pt-[10vh]"
          onClick={() => setOpen(false)}
        >
          <div
            className="august-card w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl p-4 sm:p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-serif font-medium text-foreground">Write a note</h2>
                <p className="text-xs text-muted mt-0.5">
                  One line, a memory, or an update — August keeps your original safe.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close capture"
                onClick={() => setOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <WritingSurface onSaved={() => {}} />

            <div className="flex items-center justify-between text-xs text-muted pt-1">
              <span>Shortcut: Ctrl+J</span>
              <Link
                href="/journal"
                onClick={() => setOpen(false)}
                className="text-accent font-medium hover:underline"
              >
                Open full journal →
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
